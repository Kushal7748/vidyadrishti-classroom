/**
 * Concept and ConceptEdge Schemas
 * Aligned with Master Spec Section 27 (Database Schema).
 */
const { validateSchema } = require("./validator");

const ConceptSchema = {
  type: "object",
  required: ["id", "title", "subject", "grade"],
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    subject: { type: "string" },
    grade: { type: "integer", minimum: 1, maximum: 12 },
    difficulty: { type: "string", enum: ["introductory", "easy", "medium", "advanced"] },
    metadata: { type: "object" },
  },
};

const ConceptEdgeSchema = {
  type: "object",
  required: ["from_concept_id", "to_concept_id", "relationship_type"],
  properties: {
    from_concept_id: { type: "string" },
    to_concept_id: { type: "string" },
    relationship_type: {
      type: "string",
      enum: ["prerequisite", "reinforces", "extends", "analogous_to"],
    },
    weight: { type: "number", minimum: 0, maximum: 1 },
  },
};

function validateConcept(data) {
  return validateSchema(data, ConceptSchema, "Concept");
}

function validateConceptEdge(data) {
  return validateSchema(data, ConceptEdgeSchema, "ConceptEdge");
}

module.exports = {
  ConceptSchema,
  ConceptEdgeSchema,
  validateConcept,
  validateConceptEdge,
};
