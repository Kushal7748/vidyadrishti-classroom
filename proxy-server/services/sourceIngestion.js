/**
 * Source Ingestion Service (HR26-AI-01 Phase 11)
 * Aligned with Master Spec Section 14, 15 & 27, and PS-1 Objective 3.
 *
 * Ingests knowledge sources:
 * - Teacher notes & textbooks
 * - Plain text / markdown curriculum docs
 * - PDF / formatted text excerpts
 * - Computes cryptographic SHA-256 content hashes
 * - Creates bounded chunks for Gemma claim extraction
 * - Tracks ingestion lifecycle: UPLOADING -> EXTRACTING -> ANALYZING -> READY / FAILED
 * - Handles malformed input gracefully
 */

const crypto = require("crypto");
const { sourceRepo } = require("../db");
const { validateSource } = require("../schemas");

class SourceIngestionService {
  constructor() {
    this.sourceChunks = new Map(); // sourceId -> [{ index, text, wordCount, charCount }]
    this.sourceStatus = new Map(); // sourceId -> { status: 'READY'|'FAILED'|..., error?: string }
  }

  /**
   * Split raw text into clean, bounded chunks for LLM / Gemma claim extraction
   */
  chunkText(text, maxChars = 600, overlap = 80) {
    if (!text || typeof text !== "string") return [];

    const cleaned = text.replace(/\r\n/g, "\n").trim();
    if (cleaned.length === 0) return [];

    const paragraphs = cleaned.split(/\n\s*\n/);
    const chunks = [];
    let currentChunk = "";
    let chunkIndex = 0;

    for (const para of paragraphs) {
      const trimmedPara = para.trim();
      if (!trimmedPara) continue;

      if ((currentChunk + "\n\n" + trimmedPara).length > maxChars && currentChunk.length > 0) {
        chunks.push({
          index: chunkIndex++,
          text: currentChunk.trim(),
          wordCount: currentChunk.trim().split(/\s+/).length,
          charCount: currentChunk.trim().length,
        });

        // Retain overlap if feasible
        const words = currentChunk.split(/\s+/);
        const overlapText = words.slice(-Math.min(words.length, 12)).join(" ");
        currentChunk = overlapText + "\n\n" + trimmedPara;
      } else {
        currentChunk = currentChunk ? `${currentChunk}\n\n${trimmedPara}` : trimmedPara;
      }
    }

    if (currentChunk.trim().length > 0) {
      chunks.push({
        index: chunkIndex++,
        text: currentChunk.trim(),
        wordCount: currentChunk.trim().split(/\s+/).length,
        charCount: currentChunk.trim().length,
      });
    }

    return chunks;
  }

  /**
   * Ingest a knowledge source
   */
  async ingestSource(input = {}) {
    const {
      id = null,
      title,
      type = "teacher_note",
      rawText = "",
      fileBase64 = null,
      versionDate = new Date().toISOString().split("T")[0],
      authority = 0.85,
      educatorStatus = "approved",
      metadata = {},
    } = input;

    // Validate essential fields
    if (!title || typeof title !== "string" || title.trim().length === 0) {
      throw new Error("Source title is required and must be a non-empty string.");
    }

    const sourceId = id || `SRC_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    this.sourceStatus.set(sourceId, { status: "UPLOADING", updatedAt: new Date().toISOString() });

    try {
      this.sourceStatus.set(sourceId, { status: "EXTRACTING", updatedAt: new Date().toISOString() });

      let extractedContent = rawText;
      if (!extractedContent && fileBase64) {
        // Safe base64 decode for text/pdf payload
        try {
          const buffer = Buffer.from(fileBase64, "base64");
          // Extract utf8 text representation
          extractedContent = buffer.toString("utf8").replace(/[^\x20-\x7E\n\t]/g, " ").trim();
        } catch (e) {
          throw new Error(`Failed to decode file payload: ${e.message}`);
        }
      }

      if (!extractedContent || extractedContent.trim().length === 0) {
        throw new Error("Source content cannot be empty.");
      }

      // Compute cryptographic hash
      const contentHash = crypto.createHash("sha256").update(extractedContent).digest("hex");

      this.sourceStatus.set(sourceId, { status: "ANALYZING", updatedAt: new Date().toISOString() });

      // Generate chunks for downstream claim extraction
      const chunks = this.chunkText(extractedContent);
      this.sourceChunks.set(sourceId, chunks);

      const sourceRecord = {
        id: sourceId,
        title: title.trim(),
        type,
        version_date: versionDate,
        authority: Math.max(0, Math.min(1.0, parseFloat(authority) || 0.5)),
        educator_status: educatorStatus,
        content_hash: contentHash,
        created_at: new Date().toISOString(),
        metadata: {
          ...metadata,
          chunkCount: chunks.length,
          totalWords: chunks.reduce((acc, c) => acc + c.wordCount, 0),
          totalChars: extractedContent.length,
          rawExcerpt: extractedContent.substring(0, 300),
        },
      };

      // Validate schema
      const validation = validateSource(sourceRecord);
      if (!validation.valid) {
        throw new Error(`Source record schema violation: ${validation.errors.join(", ")}`);
      }

      // Persist source record
      const saved = await sourceRepo.saveSource(sourceRecord);
      this.sourceStatus.set(sourceId, { status: "READY", updatedAt: new Date().toISOString() });

      return {
        source: saved,
        chunks,
        status: "READY",
      };
    } catch (err) {
      this.sourceStatus.set(sourceId, {
        status: "FAILED",
        error: err.message,
        updatedAt: new Date().toISOString(),
      });
      throw err;
    }
  }

  /**
   * Retrieve chunks prepared for Gemma claim extraction
   */
  getChunks(sourceId) {
    return this.sourceChunks.get(sourceId) || [];
  }

  /**
   * Get lifecycle ingestion status
   */
  getStatus(sourceId) {
    return this.sourceStatus.get(sourceId) || { status: "UNKNOWN" };
  }
}

const sourceIngestionService = new SourceIngestionService();

module.exports = {
  SourceIngestionService,
  sourceIngestionService,
};
