/**
 * LearningPath and PathChange Schemas (Adaptive Path Planner)
 * Aligned with Master Spec Section 27 and PS-1 Objectives 1 & 2.
 */
const { validateSchema } = require("./validator");

const LearningPathSchema = {
  type: "object",
  required: ["id", "learner_id", "version", "nodes", "status"],
  properties: {
    id: { type: "string" },
    learner_id: { type: "string" },
    version: { type: "integer", minimum: 1 },
    nodes: { type: "array" }, // array of concept nodes: [{ concept_id, status: 'completed'|'current'|'upcoming'|'intervened' }]
    status: {
      type: "string",
      enum: ["draft", "active", "superseded", "locked_by_teacher"],
    },
    reason: { type: "string" },
    created_at: { type: "string" },
  },
};

const PathChangeSchema = {
  type: "object",
  required: [
    "id",
    "learner_id",
    "from_version",
    "to_version",
    "trigger_type",
    "validation_status",
    "reason",
  ],
  properties: {
    id: { type: "string" },
    learner_id: { type: "string" },
    from_version: { type: "integer", minimum: 1 },
    to_version: { type: "integer", minimum: 1 },
    trigger_type: {
      type: "string",
      enum: [
        "gap_predicted",
        "quiz_failure",
        "doubt_streak",
        "teacher_override",
        "source_updated",
      ],
    },
    trigger_ids: { type: "array" },
    proposal_id: { type: "string" },
    validation_status: {
      type: "string",
      enum: ["proposed", "valid", "rejected_prereq_violation", "applied"],
    },
    reason: { type: "string" },
    created_at: { type: "string" },
  },
};

function validateLearningPath(data) {
  return validateSchema(data, LearningPathSchema, "LearningPath");
}

function validatePathChange(data) {
  return validateSchema(data, PathChangeSchema, "PathChange");
}

module.exports = {
  LearningPathSchema,
  PathChangeSchema,
  validateLearningPath,
  validatePathChange,
};
