/**
 * Source, SourceClaim, ConflictGroup, and KnowledgeSnapshot Schemas
 * Aligned with Master Spec Section 27 and PS-1 Objective 3 (Source Trust & Conflict Resolution).
 */
const { validateSchema } = require("./validator");

const SourceSchema = {
  type: "object",
  required: ["id", "title", "type", "authority", "educator_status"],
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    type: {
      type: "string",
      enum: ["textbook", "curriculum_doc", "web_article", "teacher_note", "wiki"],
    },
    version_date: { type: "string" },
    authority: { type: "number", minimum: 0, maximum: 1 }, // 0..1 trust rank
    educator_status: {
      type: "string",
      enum: ["approved", "pending_review", "rejected", "provisional"],
    },
    content_hash: { type: "string" },
    created_at: { type: "string" },
  },
};

const SourceClaimSchema = {
  type: "object",
  required: ["id", "source_id", "concept_id", "claim_key", "claim_text"],
  properties: {
    id: { type: "string" },
    source_id: { type: "string" },
    concept_id: { type: "string" },
    claim_key: { type: "string" }, // e.g. "solar_system.planet_count"
    claim_text: { type: "string" }, // e.g. "There are 8 planets in the solar system."
    page_or_location: { type: "string" },
    model_confidence: { type: "number", minimum: 0, maximum: 1 },
  },
};

const ConflictGroupSchema = {
  type: "object",
  required: ["id", "claim_key", "status"],
  properties: {
    id: { type: "string" },
    claim_key: { type: "string" },
    status: {
      type: "string",
      enum: ["unresolved", "resolved_by_authority", "resolved_by_recency", "locked_by_teacher"],
    },
    decision_source_id: { type: "string" },
    reason: { type: "string" },
    review_required: { type: "boolean" },
  },
};

const KnowledgeSnapshotSchema = {
  type: "object",
  required: ["id", "source_ids", "resolved_conflict_ids"],
  properties: {
    id: { type: "string" },
    source_ids: { type: "array" }, // array of source IDs included
    resolved_conflict_ids: { type: "array" },
    locked_claim_ids: { type: "array" },
    created_at: { type: "string" },
  },
};

function validateSource(data) {
  return validateSchema(data, SourceSchema, "Source");
}

function validateSourceClaim(data) {
  return validateSchema(data, SourceClaimSchema, "SourceClaim");
}

function validateConflictGroup(data) {
  return validateSchema(data, ConflictGroupSchema, "ConflictGroup");
}

function validateKnowledgeSnapshot(data) {
  return validateSchema(data, KnowledgeSnapshotSchema, "KnowledgeSnapshot");
}

module.exports = {
  SourceSchema,
  SourceClaimSchema,
  ConflictGroupSchema,
  KnowledgeSnapshotSchema,
  validateSource,
  validateSourceClaim,
  validateConflictGroup,
  validateKnowledgeSnapshot,
};
