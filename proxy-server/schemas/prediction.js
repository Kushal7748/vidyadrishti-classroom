/**
 * Prediction Schema (Future Learning Gap Predictor)
 * Aligned with Master Spec Section 27 and PS-1 Objective 2.
 */
const { validateSchema } = require("./validator");

const PredictionSchema = {
  type: "object",
  required: [
    "id",
    "learner_id",
    "concept_id",
    "predicted_risk",
    "failure_probability",
    "rationale",
  ],
  properties: {
    id: { type: "string" },
    learner_id: { type: "string" },
    concept_id: { type: "string" },
    predicted_risk: {
      type: "string",
      enum: ["low", "moderate", "high", "critical"],
    },
    failure_probability: { type: "number", minimum: 0, maximum: 1 },
    prerequisite_gap_concept_ids: { type: "array" },
    rationale: { type: "string" },
    recommended_action: {
      type: "string",
      enum: ["insert_prerequisite", "slow_pace", "visual_scaffold", "peer_modeling", "none"],
    },
    created_at: { type: "string" },
  },
};

function validatePrediction(data) {
  return validateSchema(data, PredictionSchema, "Prediction");
}

module.exports = {
  PredictionSchema,
  validatePrediction,
};
