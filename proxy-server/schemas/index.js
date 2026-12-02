/**
 * Vidhyadhirsti HR26-AI-01 — Unified Schemas & Domain Contracts Index
 * Exports all 17 validated domain models + E01 extension contracts.
 */

const { validateSchema } = require("./validator");
const {
  LearnerSchema,
  LearnerPreferenceSchema,
  LearnerConceptStateSchema,
  validateLearner,
  validateLearnerPreference,
  validateLearnerConceptState,
} = require("./learner");

const {
  ConceptSchema,
  ConceptEdgeSchema,
  validateConcept,
  validateConceptEdge,
} = require("./concept");

const {
  EvidenceEventSchema,
  validateEvidenceEvent,
} = require("./evidence");

const {
  PredictionSchema,
  validatePrediction,
} = require("./prediction");

const {
  LearningPathSchema,
  PathChangeSchema,
  validateLearningPath,
  validatePathChange,
} = require("./path");

const {
  SourceSchema,
  SourceClaimSchema,
  ConflictGroupSchema,
  KnowledgeSnapshotSchema,
  validateSource,
  validateSourceClaim,
  validateConflictGroup,
  validateKnowledgeSnapshot,
} = require("./source");

const {
  AgentRunSchema,
  TeacherOverrideSchema,
  validateAgentRun,
  validateTeacherOverride,
} = require("./agent");

const {
  LessonRunSchema,
  validateLessonRun,
} = require("./lesson");

const {
  VoiceCommandSchema,
  validateVoiceCommand,
} = require("./voice");

// ── E01: Extension Contracts ───────────────────────────────────────────────────
const {
  SUPPORTED_LANGUAGE_CODES,
  VOICE_TOOL_ALLOWLIST,
  PACE_MIN,
  PACE_MAX,
  TTS_MAX_TEXT_CHARS,
  TTS_MAX_AUDIO_BYTES,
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
} = require("./extension");

module.exports = {
  validateSchema,

  // ── Core Schemas (PS-1) ────────────────────────────────────────────────────
  LearnerSchema,
  LearnerPreferenceSchema,
  ConceptSchema,
  ConceptEdgeSchema,
  EvidenceEventSchema,
  LearnerConceptStateSchema,
  PredictionSchema,
  LearningPathSchema,
  PathChangeSchema,
  SourceSchema,
  SourceClaimSchema,
  ConflictGroupSchema,
  KnowledgeSnapshotSchema,
  AgentRunSchema,
  TeacherOverrideSchema,
  LessonRunSchema,
  VoiceCommandSchema,

  // ── E01: Extension Schemas ─────────────────────────────────────────────────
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

  // ── E01: Constants ─────────────────────────────────────────────────────────
  SUPPORTED_LANGUAGE_CODES,
  VOICE_TOOL_ALLOWLIST,
  PACE_MIN,
  PACE_MAX,
  TTS_MAX_TEXT_CHARS,
  TTS_MAX_AUDIO_BYTES,

  // ── Core Validators (PS-1) ─────────────────────────────────────────────────
  validateLearner,
  validateLearnerPreference,
  validateConcept,
  validateConceptEdge,
  validateEvidenceEvent,
  validateLearnerConceptState,
  validatePrediction,
  validateLearningPath,
  validatePathChange,
  validateSource,
  validateSourceClaim,
  validateConflictGroup,
  validateKnowledgeSnapshot,
  validateAgentRun,
  validateTeacherOverride,
  validateLessonRun,
  validateVoiceCommand,

  // ── E01: Extension Validators ──────────────────────────────────────────────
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
