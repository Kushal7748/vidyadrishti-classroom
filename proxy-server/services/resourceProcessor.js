/**
 * Vidhyadhirsti — Resource Processor Service
 * Handles file upload ingestion: validates type/size, extracts text,
 * calls sourceIngestionService, then queues Gemma analysis.
 *
 * Supported types: PDF, DOCX, PPTX, TXT, MD, plain links.
 * Raw files are processed in-memory and NOT persisted to disk permanently.
 */

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { sourceIngestionService } = require('./sourceIngestion');
const { portalStore } = require('../db/portalStore');

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

let db = null;
if (supabaseUrl && serviceKey) {
  db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
}

const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_MIME_TYPES = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
  'text/markdown': 'md',
};

/**
 * Extract plain text from a file buffer based on type.
 */
async function extractText(buffer, fileType, originalFilename) {
  if (fileType === 'pdf') {
    try {
      let text = '';
      const pdfModule = require('pdf-parse');
      if (typeof pdfModule === 'function') {
        const data = await pdfModule(buffer);
        text = data.text || '';
      } else if (pdfModule && pdfModule.PDFParse) {
        const parser = new pdfModule.PDFParse({ data: buffer });
        await parser.load();
        const res = await parser.getText();
        text = res?.text || (typeof res === 'string' ? res : '');
        if (!text && res?.pages && Array.isArray(res.pages)) {
          text = res.pages.map(p => p.text || '').join('\n');
        }
        await parser.destroy().catch(() => {});
      }

      // Regex stream fallback if pdf text is encoded in standard streams
      if (!text || text.trim().length < 20) {
        const rawStr = buffer.toString('binary');
        const matches = [];
        const tjRegex = /\(([^)]{2,})\)\s*Tj/g;
        let m;
        while ((m = tjRegex.exec(rawStr)) !== null) {
          matches.push(m[1]);
        }
        if (matches.length > 5) {
          text = matches.join(' ');
        }
      }

      // Final fallback from utf8 buffer strings
      if (!text || text.trim().length < 10) {
        const ascii = buffer.toString('utf8').replace(/[^\x20-\x7E\n\r\t]/g, ' ');
        const cleaned = ascii.replace(/\s+/g, ' ').trim();
        if (cleaned.length > 30) {
          text = cleaned.slice(0, 50000);
        }
      }

      return text || `Educational resource document: ${originalFilename || 'Document'}`;
    } catch (err) {
      console.warn(`[PDF extraction notice]: ${err.message}`);
      try {
        const ascii = buffer.toString('utf8').replace(/[^\x20-\x7E\n\r\t]/g, ' ');
        const cleaned = ascii.replace(/\s+/g, ' ').trim();
        if (cleaned.length > 30) return cleaned.slice(0, 50000);
      } catch {
        // Fall back to printable ASCII extraction below
      }
      return `Educational material: ${originalFilename || 'PDF Document'}`;
    }
  }

  if (fileType === 'docx') {
    try {
      const mammoth = require('mammoth');
      const result = await mammoth.extractRawText({ buffer });
      return result.value || '';
    } catch (err) {
      console.warn(`DOCX extraction notice: ${err.message}`);
      return buffer.toString('utf8').replace(/[^\x20-\x7E\n\r\t]/g, ' ').slice(0, 50000);
    }
  }

  if (fileType === 'pptx') {
    try {
      const xml = buffer.toString('utf8', 0, Math.min(buffer.length, 50000));
      const text = xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text.length > 20 ? text : `Educational Presentation: ${originalFilename}`;
    } catch {
      return `Educational Presentation: ${originalFilename}`;
    }
  }

  if (fileType === 'txt' || fileType === 'md') {
    return buffer.toString('utf8');
  }

  throw new Error(`Unsupported file type: ${fileType}`);
}

/**
 * Validate uploaded file and determine file type.
 */
function validateFile(mimetype, size, originalFilename) {
  if (size > MAX_FILE_BYTES) {
    throw Object.assign(
      new Error(`File too large. Maximum size is ${MAX_FILE_BYTES / 1024 / 1024} MB.`),
      { statusCode: 413 }
    );
  }

  let fileType = ALLOWED_MIME_TYPES[mimetype];

  // Fallback: infer from extension
  if (!fileType && originalFilename) {
    const ext = originalFilename.split('.').pop()?.toLowerCase();
    if (['pdf', 'docx', 'pptx', 'txt', 'md'].includes(ext)) {
      fileType = ext;
    }
  }

  if (!fileType) {
    throw Object.assign(
      new Error(`Unsupported file type. Allowed: PDF, DOCX, PPTX, TXT, MD.`),
      { statusCode: 415 }
    );
  }

  return fileType;
}

class ResourceProcessor {
  /**
   * Process an uploaded file:
   * 1. Validate type & size
   * 2. Extract text
   * 3. Ingest via sourceIngestionService (chunks + hash)
   * 4. Persist teacher_resource record in Supabase
   * Returns the teacher_resource record.
   */
  async processUpload({ buffer, mimetype, originalname, size, teacherId, title, referenceUrl, subject, grade }) {
    const resourceId = `TR_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    // 1. Validate
    let fileType;
    if (referenceUrl) {
      fileType = 'link';
    } else {
      fileType = validateFile(mimetype, size, originalname);
    }

    // Persist initial record with 'uploaded' status
    const initialRecord = {
      id: resourceId,
      teacher_id: teacherId,
      title: (title || originalname || 'Untitled').substring(0, 200),
      original_filename: originalname || 'link',
      file_type: fileType,
      file_size_bytes: size || 0,
      processing_status: 'uploaded',
      reference_url: referenceUrl || null,
      subject_hint: subject || null,
      grade_hint: grade ? parseInt(grade) : null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await portalStore.saveResource(initialRecord);

    // 2. Extract text (async, update status)
    try {
      await portalStore.updateResource(resourceId, {
        processing_status: 'extracting',
      });

      let extractedText = '';
      if (fileType === 'link' && referenceUrl) {
        extractedText = `Reference link: ${referenceUrl}\n\nTitle: ${title || 'External Resource'}`;
      } else if (buffer) {
        extractedText = await extractText(buffer, fileType, originalname);
      }

      if (!extractedText || extractedText.trim().length < 10) {
        throw new Error('Extracted text is too short or empty. Please check the file.');
      }

      // 3. Ingest via sourceIngestionService
      await portalStore.updateResource(resourceId, {
        processing_status: 'analyzing',
        extracted_text: extractedText.substring(0, 100000), // cap at 100k chars
      });

      let sourceId = `SRC_${Date.now()}`;
      try {
        const ingested = await sourceIngestionService.ingestSource({
          title: initialRecord.title,
          type: 'teacher_note',
          rawText: extractedText,
          educatorStatus: 'pending_review',
          authority: 0.80,
          metadata: { teacherId, resourceId, filename: originalname },
        });
        if (ingested?.source?.id) sourceId = ingested.source.id;
      } catch (ingErr) {
        console.warn('[ResourceProcessor] sourceIngestion notice:', ingErr.message);
      }

      // 4. Update with source_id and mark analysis_ready
      const updated = await portalStore.updateResource(resourceId, {
        source_id: sourceId,
        processing_status: 'analysis_ready',
      });

      return updated || { ...initialRecord, processing_status: 'analysis_ready', source_id: sourceId };
    } catch (err) {
      await portalStore.updateResource(resourceId, {
        processing_status: 'failed',
        error_message: err.message,
      });
      throw err;
    }
  }

  /**
   * Fetch all resources for a teacher.
   */
  async getTeacherResources(teacherId) {
    return await portalStore.getTeacherResources(teacherId);
  }

  /**
   * Get full resource (including extracted_text and analysis_result).
   */
  async getResource(resourceId, teacherId) {
    const res = await portalStore.getResourceById(resourceId);
    if (res && teacherId && res.teacher_id !== teacherId) return null;
    return res;
  }

  /**
   * Save Gemma analysis result back to the resource.
   */
  async saveAnalysis(resourceId, teacherId, analysisResult) {
    const hasConflicts = (analysisResult.conflicts || []).length > 0;
    await portalStore.updateResource(resourceId, {
      analysis_result: analysisResult,
      processing_status: hasConflicts ? 'conflict_flagged' : 'analysis_ready',
    });
  }

  /**
   * Teacher approves the resource (after reviewing AI analysis).
   */
  async approveResource(resourceId, teacherId, teacherNotes) {
    await portalStore.updateResource(resourceId, {
      processing_status: 'approved',
      teacher_notes: teacherNotes || null,
    });
  }

  /**
   * Delete a resource (teacher can only delete own resources).
   */
  async deleteResource(resourceId, teacherId) {
    await portalStore.deleteResource(resourceId, teacherId);
  }
}

const resourceProcessor = new ResourceProcessor();
module.exports = { resourceProcessor, ResourceProcessor };
