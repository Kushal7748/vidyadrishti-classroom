/**
 * EvidenceEvent Schema
 * Aligned with Master Spec Section 27 (Database Schema).
 */
const { validateSchema } = require("./validator");

const EvidenceEventSchema = {
  type: "object",
  required: ["id", "learner_id", "concept_id", "type", "value"],
  properties: {
    id: { type: "string" },
    learner_id: { type: "string" },
    concept_id: { type: "string" },
    type: {
      type: "string",
      enum: [
        // Core interaction events
        "quiz_answer",
        "doubt_asked",
        "reexplanation_requested",
        "gaze_attention_loss",
        "break_compliance",
        "gesture_raised_hand",
        "verbal_response",
        // Phase 16 lifecycle hooks (non-blocking)
        "lesson_run_started",
        "segment_started",
        "quiz_completed",
        "lesson_completed",
        "doubt_raised",
      ],
    },
    value: { type: "object" }, // e.g. { correct: true, latency_ms: 3200, attempt: 1 }
    metadata: { type: "object" },
    created_at: { type: "string" },
  },
};

function validateEvidenceEvent(data) {
  return validateSchema(data, EvidenceEventSchema, "EvidenceEvent");
}

module.exports = {
  EvidenceEventSchema,
  validateEvidenceEvent,
};
