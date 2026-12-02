/**
 * AgentRun and TeacherOverride Schemas
 * Aligned with Master Spec Section 27 and Agentic AI Architecture (Rule 6 & Rule 8).
 */
const { validateSchema } = require("./validator");

const AgentRunSchema = {
  type: "object",
  required: ["id", "agent_type", "session_id", "decision", "validation_result"],
  properties: {
    id: { type: "string" },
    agent_type: {
      type: "string",
      enum: ["knowledge_trust_agent", "learner_adaptation_agent", "voice_action_agent"],
    },
    session_id: { type: "string" },
    input_hash: { type: "string" },
    tool_calls: { type: "array" }, // structured tool executions: [{ tool, arguments, result }]
    decision: { type: "object" },
    validation_result: {
      type: "string",
      enum: ["valid", "rejected", "override_required"],
    },
    created_at: { type: "string" },
  },
};

const TeacherOverrideSchema = {
  type: "object",
  required: ["id", "teacher_id", "learner_id", "action", "reason"],
  properties: {
    id: { type: "string" },
    teacher_id: { type: "string" },
    learner_id: { type: "string" },
    path_version: { type: "integer" },
    action: {
      type: "string",
      enum: [
        "lock_topic",
        "unlock_topic",
        "force_concept",
        "lock_source_claim",
        "revert_path",
        "adjust_difficulty",
      ],
    },
    target_id: { type: "string" },
    reason: { type: "string" },
    created_at: { type: "string" },
  },
};

function validateAgentRun(data) {
  return validateSchema(data, AgentRunSchema, "AgentRun");
}

function validateTeacherOverride(data) {
  return validateSchema(data, TeacherOverrideSchema, "TeacherOverride");
}

module.exports = {
  AgentRunSchema,
  TeacherOverrideSchema,
  validateAgentRun,
  validateTeacherOverride,
};
