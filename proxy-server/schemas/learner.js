/**
 * Learner, LearnerPreference, and LearnerConceptState Schemas
 * Aligned with Master Spec Section 27 (Database Schema).
 */
const { validateSchema } = require("./validator");

const LearnerSchema = {
  type: "object",
  required: ["id", "name", "grade"],
  properties: {
    id: { type: "string" },
    name: { type: "string" },
    grade: { type: "integer", minimum: 1, maximum: 12 },
    language: { type: "string" },
    created_at: { type: "string" },
    updated_at: { type: "string" },
  },
};

const LearnerPreferenceSchema = {
  type: "object",
  required: ["learner_id", "preferred_modes", "pace"],
  properties: {
    learner_id: { type: "string" },
    preferred_modes: { type: "array" }, // e.g., ["visual", "step_by_step", "voice"]
    pace: { type: "string", enum: ["slow", "standard", "accelerated"] },
    voice_enabled: { type: "boolean" },
    updated_at: { type: "string" },
  },
};

const LearnerConceptStateSchema = {
  type: "object",
  required: ["learner_id", "concept_id", "mastery", "confidence"],
  properties: {
    learner_id: { type: "string" },
    concept_id: { type: "string" },
    mastery: { type: "number", minimum: 0, maximum: 1 },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    attempts: { type: "integer", minimum: 0 },
    correct: { type: "integer", minimum: 0 },
    errors: { type: "integer", minimum: 0 },
    wrong_streak: { type: "integer", minimum: 0 },
    last_seen: { type: "string" },
  },
};

function validateLearner(data) {
  return validateSchema(data, LearnerSchema, "Learner");
}

function validateLearnerPreference(data) {
  return validateSchema(data, LearnerPreferenceSchema, "LearnerPreference");
}

function validateLearnerConceptState(data) {
  return validateSchema(data, LearnerConceptStateSchema, "LearnerConceptState");
}

module.exports = {
  LearnerSchema,
  LearnerPreferenceSchema,
  LearnerConceptStateSchema,
  validateLearner,
  validateLearnerPreference,
  validateLearnerConceptState,
};
