/**
 * LessonRun Schema
 * Aligned with Master Spec Section 27 and Classroom Execution Layer.
 */
const { validateSchema } = require("./validator");

const LessonRunSchema = {
  type: "object",
  required: ["id", "learner_id", "lesson_id", "started_at"],
  properties: {
    id: { type: "string" },
    learner_id: { type: "string" },
    path_version: { type: "integer", minimum: 1 },
    knowledge_snapshot_id: { type: "string" },
    lesson_id: { type: "string" },
    started_at: { type: "string" },
    completed_at: { type: "string" },
    completion_rate: { type: "number", minimum: 0, maximum: 1 },
  },
};

function validateLessonRun(data) {
  return validateSchema(data, LessonRunSchema, "LessonRun");
}

module.exports = {
  LessonRunSchema,
  validateLessonRun,
};
