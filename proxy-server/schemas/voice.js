/**
 * VoiceCommand Schema
 * Aligned with Master Spec Section 29 and Voice AI Agent (Rule 7).
 */
const { validateSchema } = require("./validator");

const VoiceCommandSchema = {
  type: "object",
  required: ["transcript", "intent", "tool", "status"],
  properties: {
    learnerId: { type: "string" },
    actor: {
      type: "string",
      enum: ["learner", "educator", "parent"],
    },
    transcript: { type: "string" },
    intent: {
      type: "string",
      enum: [
        "SHOW_LEARNER_STRUGGLE",
        "EXPLAIN_WHY_PATH_CHANGED",
        "EXPLAIN_WHY_CHANGED",
        "APPROVE_SOURCE",
        "LOCK_CONCEPT",
        "CHANGE_DIFFICULTY",
        "SWITCH_LEARNING_STYLE",
        "FLAG_CONFUSION",
        "REEXPLAIN_POINT",
        "REQUEST_EXAMPLE",
        "REQUEST_EASIER_PACE",
        "SLOW_DOWN",
        "SPEED_UP",
        "PAUSE_LESSON",
        "RESUME_LESSON",
        "REPLACE_TRUST_SOURCE",
        "OVERRIDE_PATH",
      ],
    },
    tool: { type: "string" }, // mapped executable tool call e.g. "changeDifficulty"
    arguments: { type: "object" },
    confidence: { type: "number" },
    requiresConfirmation: { type: "boolean" },
    status: {
      type: "string",
      enum: ["executed", "needs_confirmation", "rejected", "failed", "low_confidence", "unauthorized"],
    },
    ttsResponse: { type: "string" },
    summary: { type: "string" },
  },
};

function validateVoiceCommand(data) {
  return validateSchema(data, VoiceCommandSchema, "VoiceCommand");
}

module.exports = {
  VoiceCommandSchema,
  validateVoiceCommand,
};
