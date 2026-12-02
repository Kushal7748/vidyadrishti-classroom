/**
 * Frontend ES Module Domain Contracts for Vidhyadhirsti HR26-AI-01.
 * Mirrors proxy-server/schemas for client-side type-safety and contract validation.
 */

export function validateContract(data, requiredFields = [], modelName = "Object") {
  if (!data || typeof data !== "object") {
    return { valid: false, errors: [`${modelName} must be an object`] };
  }
  const errors = [];
  for (const field of requiredFields) {
    if (data[field] === undefined || data[field] === null || data[field] === "") {
      errors.push(`${modelName}.${field} is required`);
    }
  }
  return { valid: errors.length === 0, errors };
}

// 1. Learner
export function validateLearner(data) {
  return validateContract(data, ["id", "name", "grade"], "Learner");
}

// 2. LearnerPreference
export function validateLearnerPreference(data) {
  return validateContract(data, ["learner_id", "preferred_modes", "pace"], "LearnerPreference");
}

// 3. Concept
export function validateConcept(data) {
  return validateContract(data, ["id", "title", "subject", "grade"], "Concept");
}

// 4. ConceptEdge
export function validateConceptEdge(data) {
  return validateContract(data, ["from_concept_id", "to_concept_id", "relationship_type"], "ConceptEdge");
}

// 5. EvidenceEvent
export function validateEvidenceEvent(data) {
  return validateContract(data, ["id", "learner_id", "concept_id", "type", "value"], "EvidenceEvent");
}

// 6. LearnerConceptState
export function validateLearnerConceptState(data) {
  return validateContract(data, ["learner_id", "concept_id", "mastery", "confidence"], "LearnerConceptState");
}

// 7. Prediction
export function validatePrediction(data) {
  return validateContract(data, ["id", "learner_id", "concept_id", "predicted_risk", "failure_probability", "rationale"], "Prediction");
}

// 8. LearningPath
export function validateLearningPath(data) {
  return validateContract(data, ["id", "learner_id", "version", "nodes", "status"], "LearningPath");
}

// 9. PathChange
export function validatePathChange(data) {
  return validateContract(data, ["id", "learner_id", "from_version", "to_version", "trigger_type", "validation_status", "reason"], "PathChange");
}

// 10. Source
export function validateSource(data) {
  return validateContract(data, ["id", "title", "type", "authority", "educator_status"], "Source");
}

// 11. SourceClaim
export function validateSourceClaim(data) {
  return validateContract(data, ["id", "source_id", "concept_id", "claim_key", "claim_text"], "SourceClaim");
}

// 12. ConflictGroup
export function validateConflictGroup(data) {
  return validateContract(data, ["id", "claim_key", "status"], "ConflictGroup");
}

// 13. KnowledgeSnapshot
export function validateKnowledgeSnapshot(data) {
  return validateContract(data, ["id", "source_ids", "resolved_conflict_ids"], "KnowledgeSnapshot");
}

// 14. AgentRun
export function validateAgentRun(data) {
  return validateContract(data, ["id", "agent_type", "session_id", "decision", "validation_result"], "AgentRun");
}

// 15. TeacherOverride
export function validateTeacherOverride(data) {
  return validateContract(data, ["id", "teacher_id", "learner_id", "action", "reason"], "TeacherOverride");
}

// 16. LessonRun
export function validateLessonRun(data) {
  return validateContract(data, ["id", "learner_id", "lesson_id", "started_at"], "LessonRun");
}

// 17. VoiceCommand
export function validateVoiceCommand(data) {
  return validateContract(data, ["transcript", "intent", "tool", "status"], "VoiceCommand");
}
