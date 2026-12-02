/**
 * E01 — Extension Contracts: Speech Synthesis & Recognition Schemas
 *
 * Defines typed request/result/event contracts for:
 *   SpeechSynthesisRequest, SpeechSynthesisResult
 *   RecognitionSession, RecognitionEvent
 *   VoiceIntent, VoiceToolRequest, VoiceToolResult
 *   CaptionEvent
 *   OfflinePackManifest, OfflineEvidenceEvent, SyncResult
 *
 * All schemas follow the project's existing validateSchema pattern.
 * No live Sarvam calls are made here — this is contracts only.
 */

"use strict";

const { validateSchema } = require("./validator");

// ─── SUPPORTED LANGUAGE CODES ─────────────────────────────────────────────────
// Based on the current Sarvam supported language list (Oct 2026).
// Values are configurable via VOICE_SUPPORTED_LANGUAGES env var override.
const SUPPORTED_LANGUAGE_CODES = (
  process.env.VOICE_SUPPORTED_LANGUAGES ||
  "en-IN,hi-IN,kn-IN,ta-IN,te-IN,ml-IN,mr-IN,bn-IN,gu-IN,pa-IN"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// ─── VOICE TOOL ALLOWLIST ─────────────────────────────────────────────────────
// Strict allowlist of tool names the voice agent may invoke.
// Any tool name outside this set must be rejected at validation time.
const VOICE_TOOL_ALLOWLIST = [
  // Setup tools
  "get_setup_options",
  "set_class",
  "set_subject",
  "set_topic",
  "set_language",
  "set_teacher_profile",
  "set_learning_mode",
  "set_voice_preferences",
  "get_current_setup",
  "confirm_and_start",
  // Lesson interaction tools
  "pause_lesson",
  "resume_lesson",
  "repeat_last_explanation",
  "set_speech_pace",
  "explain_more_simply",
  "describe_whiteboard",
  "read_quiz_question",
  "select_quiz_option",
  "get_current_lesson_status",
];

// Pace range supported by Sarvam Bulbul (configurable via .env).
const PACE_MIN = parseFloat(process.env.VOICE_PACE_MIN || "0.5");
const PACE_MAX = parseFloat(process.env.VOICE_PACE_MAX || "1.5");

// Maximum text length per synthesis request (provider-safe chunk size).
const TTS_MAX_TEXT_CHARS = parseInt(process.env.VOICE_TTS_MAX_CHARS || "500", 10);
// Maximum audio payload size in bytes returned by provider.
const TTS_MAX_AUDIO_BYTES = parseInt(process.env.VOICE_TTS_MAX_AUDIO_BYTES || "2097152", 10); // 2 MB


// ─── 1. SpeechSynthesisRequest ────────────────────────────────────────────────
const SpeechSynthesisRequestSchema = {
  type: "object",
  required: ["text", "language"],
  properties: {
    requestId: { type: "string" },
    text: { type: "string", maxLength: TTS_MAX_TEXT_CHARS },
    language: { type: "string" /* enum validated at runtime against SUPPORTED_LANGUAGE_CODES */ },
    voiceId: { type: "string" },       // provider-specific persona ID
    pace: { type: "number", minimum: PACE_MIN, maximum: PACE_MAX },
    provider: { type: "string", enum: ["sarvam", "orpheus", "browser", "auto"] },
    utteranceId: { type: "string" },   // ties to caption event
    chunkIndex: { type: "integer", minimum: 0 },
    totalChunks: { type: "integer", minimum: 1 },
  },
};

function validateSpeechSynthesisRequest(data) {
  const result = validateSchema(data, SpeechSynthesisRequestSchema, "SpeechSynthesisRequest");
  if (result.valid && data.language && !SUPPORTED_LANGUAGE_CODES.includes(data.language)) {
    result.valid = false;
    result.errors = result.errors || [];
    result.errors.push(
      `SpeechSynthesisRequest.language '${data.language}' is not in SUPPORTED_LANGUAGE_CODES: [${SUPPORTED_LANGUAGE_CODES.join(", ")}]`
    );
  }
  if (result.valid && data.text && data.text.length > TTS_MAX_TEXT_CHARS) {
    result.valid = false;
    result.errors = result.errors || [];
    result.errors.push(
      `SpeechSynthesisRequest.text exceeds max length of ${TTS_MAX_TEXT_CHARS} chars (got ${data.text.length})`
    );
  }
  return result;
}


// ─── 2. SpeechSynthesisResult ─────────────────────────────────────────────────
const SpeechSynthesisResultSchema = {
  type: "object",
  required: ["requestId", "status"],
  properties: {
    requestId: { type: "string" },
    utteranceId: { type: "string" },
    status: { type: "string", enum: ["ok", "failed", "fallback_used", "partial"] },
    provider: { type: "string", enum: ["sarvam", "orpheus", "browser"] },
    audioUrl: { type: "string" },      // temp server-side served URL
    audioDurationMs: { type: "number" },
    latencyMs: { type: "number" },
    error: { type: "string" },
    fallbackReason: { type: "string" },
  },
};

function validateSpeechSynthesisResult(data) {
  return validateSchema(data, SpeechSynthesisResultSchema, "SpeechSynthesisResult");
}


// ─── 3. RecognitionSession ────────────────────────────────────────────────────
const RecognitionSessionSchema = {
  type: "object",
  required: ["sessionId", "status"],
  properties: {
    sessionId: { type: "string" },
    requestId: { type: "string" },
    languageHint: { type: "string" },
    keyterms: { type: "array" },
    status: {
      type: "string",
      enum: ["open", "listening", "processing", "closed", "error", "timeout", "cancelled"],
    },
    openedAt: { type: "number" },   // epoch ms
    closedAt: { type: "number" },
    errorCode: { type: "string" },
    errorMessage: { type: "string" },
  },
};

function validateRecognitionSession(data) {
  return validateSchema(data, RecognitionSessionSchema, "RecognitionSession");
}


// ─── 4. RecognitionEvent ──────────────────────────────────────────────────────
const RecognitionEventSchema = {
  type: "object",
  required: ["sessionId", "eventType"],
  properties: {
    sessionId: { type: "string" },
    eventType: {
      type: "string",
      enum: ["partial", "final", "silence", "error", "cancelled"],
    },
    transcript: { type: "string" },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    isFinal: { type: "boolean" },
    language: { type: "string" },
    timestampMs: { type: "number" },
    errorCode: { type: "string" },
  },
};

function validateRecognitionEvent(data) {
  return validateSchema(data, RecognitionEventSchema, "RecognitionEvent");
}


// ─── 5. VoiceIntent ───────────────────────────────────────────────────────────
const VoiceIntentSchema = {
  type: "object",
  required: ["transcript", "resolvedTool"],
  properties: {
    transcript: { type: "string" },
    resolvedTool: { type: "string" },    // must be in VOICE_TOOL_ALLOWLIST
    confidence: { type: "number", minimum: 0, maximum: 1 },
    agentState: {
      type: "string",
      enum: [
        "IDLE",
        "LISTENING",
        "RECOGNIZING",
        "RESOLVING_INTENT",
        "NEEDS_CLARIFICATION",
        "CONFIRMING",
        "EXECUTING_TOOL",
        "SPEAKING_CONFIRMATION",
        "ACTION_FAILED",
        "OFFLINE",
        "CANCELLED",
      ],
    },
    missingSlots: { type: "array" },
    clarificationPrompt: { type: "string" },
    requestId: { type: "string" },
  },
};

function validateVoiceIntent(data) {
  const result = validateSchema(data, VoiceIntentSchema, "VoiceIntent");
  if (result.valid && data.resolvedTool && !VOICE_TOOL_ALLOWLIST.includes(data.resolvedTool)) {
    result.valid = false;
    result.errors = result.errors || [];
    result.errors.push(
      `VoiceIntent.resolvedTool '${data.resolvedTool}' is not in the voice tool allowlist`
    );
  }
  return result;
}


// ─── 6. VoiceToolRequest ──────────────────────────────────────────────────────
const VoiceToolRequestSchema = {
  type: "object",
  required: ["requestId", "tool", "arguments"],
  properties: {
    requestId: { type: "string" },         // idempotency key
    sessionId: { type: "string" },
    learnerId: { type: "string" },
    actor: { type: "string", enum: ["learner", "educator", "parent"] },
    tool: { type: "string" },              // validated against allowlist below
    arguments: { type: "object" },
    requiresConfirmation: { type: "boolean" },
    confirmed: { type: "boolean" },
    language: { type: "string" },
    timestampMs: { type: "number" },
  },
};

function validateVoiceToolRequest(data) {
  const result = validateSchema(data, VoiceToolRequestSchema, "VoiceToolRequest");
  if (result.valid && data.tool && !VOICE_TOOL_ALLOWLIST.includes(data.tool)) {
    result.valid = false;
    result.errors = result.errors || [];
    result.errors.push(
      `VoiceToolRequest.tool '${data.tool}' is not in the voice tool allowlist. ` +
      `Allowed: [${VOICE_TOOL_ALLOWLIST.join(", ")}]`
    );
  }
  return result;
}


// ─── 7. VoiceToolResult ───────────────────────────────────────────────────────
const VoiceToolResultSchema = {
  type: "object",
  required: ["requestId", "tool", "status"],
  properties: {
    requestId: { type: "string" },
    tool: { type: "string" },
    status: {
      type: "string",
      enum: ["success", "failed", "needs_confirmation", "rejected", "unauthorized"],
    },
    confirmationPrompt: { type: "string" },
    spokenResponse: { type: "string" },     // text sent to TTS for feedback
    stateChanges: { type: "object" },
    errorCode: { type: "string" },
    errorMessage: { type: "string" },
  },
};

function validateVoiceToolResult(data) {
  return validateSchema(data, VoiceToolResultSchema, "VoiceToolResult");
}


// ─── 8. CaptionEvent ──────────────────────────────────────────────────────────
// Caption events are derived from lesson source text events — never from
// re-transcribing generated audio.
const CaptionEventSchema = {
  type: "object",
  required: ["utteranceId", "text", "speaker"],
  properties: {
    utteranceId: { type: "string" },        // stable ID from lesson plan / TTS request
    text: { type: "string" },               // exact source text being spoken
    speaker: { type: "string" },            // e.g. "Teacher", "Meera", "Assistant", "Quiz"
    language: { type: "string" },
    chunkIndex: { type: "integer", minimum: 0 },
    totalChunks: { type: "integer", minimum: 1 },
    phase: { type: "string" },              // lesson phase: intro, teaching, peer_question, etc.
    startMs: { type: "number" },            // estimated relative playback start time
    durationMs: { type: "number" },
    isCue: { type: "boolean" },             // true for non-speech event descriptions e.g. "[bell]"
    cueDescription: { type: "string" },
  },
};

function validateCaptionEvent(data) {
  return validateSchema(data, CaptionEventSchema, "CaptionEvent");
}


// ─── 9. OfflinePackManifest ───────────────────────────────────────────────────
const OfflinePackManifestSchema = {
  type: "object",
  required: ["packId", "version", "language", "contentVersion", "assets", "compatibilityVersion"],
  properties: {
    packId: { type: "string" },
    version: { type: "string" },
    language: { type: "string" },
    classLevel: { type: "string" },
    subject: { type: "string" },
    topics: { type: "array" },
    contentVersion: { type: "string" },       // educator-approved content version
    compatibilityVersion: { type: "string" }, // minimum app version required
    packSizeBytes: { type: "number" },
    createdAt: { type: "string" },
    sourceSnapshotId: { type: "string" },     // KnowledgeSnapshot provenance
    approvalTimestamp: { type: "string" },
    assets: { type: "array" },                // list of { path, sha256, sizeBytes, type }
    includes: {
      type: "object",
      // e.g. { lessonJson: true, conceptGraph: true, quizContent: true, captions: true, audio: false }
    },
  },
};

function validateOfflinePackManifest(data) {
  return validateSchema(data, OfflinePackManifestSchema, "OfflinePackManifest");
}


// ─── 10. OfflineEvidenceEvent ─────────────────────────────────────────────────
const OfflineEvidenceEventSchema = {
  type: "object",
  required: ["eventId", "learnerId", "conceptId", "eventType", "createdAt", "syncStatus"],
  properties: {
    eventId: { type: "string" },            // client-generated stable UUID for deduplication
    learnerId: { type: "string" },
    conceptId: { type: "string" },
    eventType: {
      type: "string",
      enum: ["quiz_response", "lesson_completed", "remediation_started", "path_replan"],
    },
    score: { type: "number" },
    isCorrect: { type: "boolean" },
    sessionId: { type: "string" },
    packId: { type: "string" },             // offline pack used
    createdAt: { type: "string" },          // ISO8601
    syncStatus: {
      type: "string",
      enum: ["local_only", "sync_pending", "synced", "sync_conflict"],
    },
    syncedAt: { type: "string" },
    conflictReason: { type: "string" },
  },
};

function validateOfflineEvidenceEvent(data) {
  return validateSchema(data, OfflineEvidenceEventSchema, "OfflineEvidenceEvent");
}


// ─── 11. SyncResult ───────────────────────────────────────────────────────────
const SyncResultSchema = {
  type: "object",
  required: ["learnerId", "status", "syncedAt"],
  properties: {
    learnerId: { type: "string" },
    status: {
      type: "string",
      enum: ["success", "partial", "failed", "conflict_detected"],
    },
    syncedAt: { type: "string" },
    eventsSynced: { type: "integer" },
    eventsSkipped: { type: "integer" },
    conflictsDetected: { type: "integer" },
    conflictDetails: { type: "array" },    // array of { eventId, reason }
    errorMessage: { type: "string" },
  },
};

function validateSyncResult(data) {
  return validateSchema(data, SyncResultSchema, "SyncResult");
}


// ─── EXPORTS ──────────────────────────────────────────────────────────────────
module.exports = {
  // Constants
  SUPPORTED_LANGUAGE_CODES,
  VOICE_TOOL_ALLOWLIST,
  PACE_MIN,
  PACE_MAX,
  TTS_MAX_TEXT_CHARS,
  TTS_MAX_AUDIO_BYTES,

  // Schemas
  SpeechSynthesisRequestSchema,
  SpeechSynthesisResultSchema,
  RecognitionSessionSchema,
  RecognitionEventSchema,
  VoiceIntentSchema,
  VoiceToolRequestSchema,
  VoiceToolResultSchema,
  CaptionEventSchema,
  OfflinePackManifestSchema,
  OfflineEvidenceEventSchema,
  SyncResultSchema,

  // Validators
  validateSpeechSynthesisRequest,
  validateSpeechSynthesisResult,
  validateRecognitionSession,
  validateRecognitionEvent,
  validateVoiceIntent,
  validateVoiceToolRequest,
  validateVoiceToolResult,
  validateCaptionEvent,
  validateOfflinePackManifest,
  validateOfflineEvidenceEvent,
  validateSyncResult,
};
