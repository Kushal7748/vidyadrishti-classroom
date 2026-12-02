/**
 * Test script to verify all 17 domain contracts for Phase 01.
 * Run with: node tools/test_domain_contracts.cjs
 */

const assert = require("assert");
const schemas = require("../proxy-server/schemas");

console.log("=== Testing 17 Domain Contracts for Phase 01 ===\n");

let passed = 0;
let total = 0;

function testContract(name, validator, validPayload, invalidPayload) {
  total += 2;
  // Test valid
  const validRes = validator(validPayload);
  assert.strictEqual(validRes.valid, true, `${name} valid payload should pass: ${validRes.errors?.join(", ")}`);
  passed++;

  // Test invalid
  const invalidRes = validator(invalidPayload);
  assert.strictEqual(invalidRes.valid, false, `${name} invalid payload should fail`);
  passed++;
  console.log(`✓ ${name}: Valid passed, Invalid rejected properly`);
}

// 1. Learner
testContract(
  "Learner",
  schemas.validateLearner,
  { id: "L001", name: "Aarav Sharma", grade: 4, language: "en-IN" },
  { id: "L001", grade: "invalid_grade" }
);

// 2. LearnerPreference
testContract(
  "LearnerPreference",
  schemas.validateLearnerPreference,
  { learner_id: "L001", preferred_modes: ["visual", "step_by_step"], pace: "standard", voice_enabled: true },
  { learner_id: "L001", pace: "hyper_speed" }
);

// 3. Concept
testContract(
  "Concept",
  schemas.validateConcept,
  { id: "C_SOLAR_01", title: "Planets of the Solar System", subject: "Science", grade: 4, difficulty: "introductory" },
  { id: "C_SOLAR_01", difficulty: "expert" }
);

// 4. ConceptEdge
testContract(
  "ConceptEdge",
  schemas.validateConceptEdge,
  { from_concept_id: "C_SOLAR_01", to_concept_id: "C_SOLAR_02", relationship_type: "prerequisite", weight: 0.9 },
  { from_concept_id: "C_SOLAR_01", relationship_type: "unknown_type" }
);

// 5. EvidenceEvent
testContract(
  "EvidenceEvent",
  schemas.validateEvidenceEvent,
  { id: "E001", learner_id: "L001", concept_id: "C_SOLAR_01", type: "quiz_answer", value: { correct: true, latency_ms: 2100 } },
  { id: "E001", type: "sleeping" }
);

// 6. LearnerConceptState
testContract(
  "LearnerConceptState",
  schemas.validateLearnerConceptState,
  { learner_id: "L001", concept_id: "C_SOLAR_01", mastery: 0.85, confidence: 0.9, attempts: 3, correct: 3, errors: 0, wrong_streak: 0 },
  { learner_id: "L001", mastery: 1.5 } // out of range
);

// 7. Prediction
testContract(
  "Prediction",
  schemas.validatePrediction,
  { id: "P001", learner_id: "L001", concept_id: "C_SOLAR_03", predicted_risk: "high", failure_probability: 0.78, rationale: "Prerequisite orbital mechanics unmastered" },
  { id: "P001", predicted_risk: "extreme" }
);

// 8. LearningPath
testContract(
  "LearningPath",
  schemas.validateLearningPath,
  { id: "PATH_01", learner_id: "L001", version: 1, nodes: [{ concept_id: "C_SOLAR_01", status: "completed" }], status: "active" },
  { id: "PATH_01", version: 0, status: "unknown" }
);

// 9. PathChange
testContract(
  "PathChange",
  schemas.validatePathChange,
  { id: "PC_01", learner_id: "L001", from_version: 1, to_version: 2, trigger_type: "gap_predicted", validation_status: "applied", reason: "Proactive prerequisite injection" },
  { id: "PC_01", trigger_type: "random_dice" }
);

// 10. Source
testContract(
  "Source",
  schemas.validateSource,
  { id: "S_NCERT_01", title: "NCERT Class 4 Science", type: "textbook", authority: 0.98, educator_status: "approved" },
  { id: "S_NCERT_01", authority: 2.5 }
);

// 11. SourceClaim
testContract(
  "SourceClaim",
  schemas.validateSourceClaim,
  { id: "SC_01", source_id: "S_NCERT_01", concept_id: "C_SOLAR_01", claim_key: "solar_system.planet_count", claim_text: "There are 8 planets in our solar system." },
  { id: "SC_01", claim_key: "" }
);

// 12. ConflictGroup
testContract(
  "ConflictGroup",
  schemas.validateConflictGroup,
  { id: "CG_01", claim_key: "solar_system.planet_count", status: "resolved_by_authority", decision_source_id: "S_NCERT_01" },
  { id: "CG_01", status: "fighting" }
);

// 13. KnowledgeSnapshot
testContract(
  "KnowledgeSnapshot",
  schemas.validateKnowledgeSnapshot,
  { id: "KS_01", source_ids: ["S_NCERT_01"], resolved_conflict_ids: ["CG_01"], locked_claim_ids: ["SC_01"] },
  { id: "KS_01", source_ids: "not_an_array" }
);

// 14. AgentRun
testContract(
  "AgentRun",
  schemas.validateAgentRun,
  { id: "AR_01", agent_type: "learner_adaptation_agent", session_id: "SES_01", decision: { action: "replan" }, validation_result: "valid" },
  { id: "AR_01", agent_type: "rogue_ai" }
);

// 15. TeacherOverride
testContract(
  "TeacherOverride",
  schemas.validateTeacherOverride,
  { id: "TO_01", teacher_id: "T_ANAYA", learner_id: "L001", path_version: 2, action: "lock_topic", reason: "Curriculum requirement" },
  { id: "TO_01", action: "destroy" }
);

// 16. LessonRun
testContract(
  "LessonRun",
  schemas.validateLessonRun,
  { id: "LR_01", learner_id: "L001", lesson_id: "LESSON_01", started_at: "2026-10-09T01:00:00Z" },
  { id: "LR_01", started_at: "" }
);

// 17. VoiceCommand
testContract(
  "VoiceCommand",
  schemas.validateVoiceCommand,
  { learnerId: "L001", actor: "educator", transcript: "Make the next lesson easier", intent: "CHANGE_DIFFICULTY", tool: "changeDifficulty", arguments: { level: "easier" }, status: "executed", summary: "Changed difficulty to easier" },
  { transcript: "Do something", intent: "DO_MAGIC", status: "magic" }
);

console.log(`\nAll tests passed: ${passed}/${total}`);
