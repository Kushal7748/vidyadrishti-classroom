/**
 * Unit & Integration Test for Phase 03: Supabase Persistence Foundation
 * Run with: node tools/test_supabase_persistence.cjs
 */

const assert = require("assert");
const {
  learnerRepo,
  conceptRepo,
  evidenceRepo,
  predictionRepo,
  pathRepo,
  sourceRepo,
  agentRepo,
} = require("../proxy-server/db");

console.log("=== Testing Supabase Persistence Foundation (Phase 03) ===\n");

let passed = 0;
let total = 0;

async function runTests() {
  // Test 1: Create and retrieve a learner
  total++;
  const learner = await learnerRepo.createLearner({
    id: "L_TEST_01",
    name: "Isha Roy",
    grade: 3,
    language: "en-IN",
  });
  assert.strictEqual(learner.id, "L_TEST_01");
  const retrieved = await learnerRepo.getLearner("L_TEST_01");
  assert.strictEqual(retrieved.name, "Isha Roy");
  console.log("✓ Test 1: Learner created and retrieved successfully");
  passed++;

  // Test 2: Upsert and retrieve learner preferences
  total++;
  await learnerRepo.upsertPreference({
    learner_id: "L_TEST_01",
    preferred_modes: ["visual", "step_by_step"],
    pace: "slow",
    voice_enabled: true,
  });
  const prefs = await learnerRepo.getPreference("L_TEST_01");
  assert.strictEqual(prefs.pace, "slow");
  assert.deepStrictEqual(prefs.preferred_modes, ["visual", "step_by_step"]);
  console.log("✓ Test 2: Learner preferences persisted");
  passed++;

  // Test 3: Concept & prerequisite edge management
  total++;
  await conceptRepo.upsertConcept({
    id: "C_FRACTIONS_01",
    title: "Understanding Halves and Quarters",
    subject: "Mathematics",
    grade: 3,
    difficulty: "introductory",
  });
  await conceptRepo.upsertConcept({
    id: "C_FRACTIONS_02",
    title: "Adding Like Fractions",
    subject: "Mathematics",
    grade: 3,
    difficulty: "medium",
  });
  await conceptRepo.addEdge({
    from_concept_id: "C_FRACTIONS_01",
    to_concept_id: "C_FRACTIONS_02",
    relationship_type: "prerequisite",
    weight: 1.0,
  });
  const prereqs = await conceptRepo.getPrerequisites("C_FRACTIONS_02");
  assert.strictEqual(prereqs.length, 1);
  assert.strictEqual(prereqs[0].from_concept_id, "C_FRACTIONS_01");
  console.log("✓ Test 3: Concepts and prerequisites indexed");
  passed++;

  // Test 4: Learner concept state tracking
  total++;
  await learnerRepo.upsertConceptState({
    learner_id: "L_TEST_01",
    concept_id: "C_FRACTIONS_01",
    mastery: 0.9,
    confidence: 0.85,
    attempts: 4,
    correct: 4,
    errors: 0,
    wrong_streak: 0,
  });
  const state = await learnerRepo.getConceptState("L_TEST_01", "C_FRACTIONS_01");
  assert.strictEqual(state.mastery, 0.9);
  console.log("✓ Test 4: Learner concept mastery state tracked");
  passed++;

  // Test 5: Record evidence events
  total++;
  await evidenceRepo.record({
    id: "EV_01",
    learner_id: "L_TEST_01",
    concept_id: "C_FRACTIONS_01",
    type: "quiz_answer",
    value: { correct: true, latency_ms: 1800 },
  });
  const evidenceList = await evidenceRepo.getByLearner("L_TEST_01");
  assert.strictEqual(evidenceList.length, 1);
  assert.strictEqual(evidenceList[0].type, "quiz_answer");
  console.log("✓ Test 5: Evidence events recorded and queryable");
  passed++;

  // Test 6: Predict future gap
  total++;
  await predictionRepo.save({
    id: "PRED_01",
    learner_id: "L_TEST_01",
    concept_id: "C_FRACTIONS_02",
    predicted_risk: "moderate",
    failure_probability: 0.45,
    rationale: "Prerequisite solid, but rapid pace may induce latency",
    recommended_action: "visual_scaffold",
  });
  const preds = await predictionRepo.getByLearner("L_TEST_01");
  assert.strictEqual(preds.length, 1);
  assert.strictEqual(preds[0].predicted_risk, "moderate");
  console.log("✓ Test 6: Predictions persisted");
  passed++;

  // Test 7: Learning path and path changes
  total++;
  await pathRepo.savePath({
    id: "LP_01",
    learner_id: "L_TEST_01",
    version: 1,
    nodes: [{ concept_id: "C_FRACTIONS_01", status: "completed" }],
    status: "active",
    reason: "Initial curriculum path",
  });
  const activePath = await pathRepo.getActivePath("L_TEST_01");
  assert.strictEqual(activePath.version, 1);

  await pathRepo.recordChange({
    id: "PC_01",
    learner_id: "L_TEST_01",
    from_version: 1,
    to_version: 2,
    trigger_type: "gap_predicted",
    trigger_ids: ["PRED_01"],
    validation_status: "applied",
    reason: "Proactive visual scaffold insertion",
  });
  const history = await pathRepo.getHistory("L_TEST_01");
  assert.strictEqual(history.length, 1);
  assert.strictEqual(history[0].trigger_type, "gap_predicted");
  console.log("✓ Test 7: Learning path and path audit trail verified");
  passed++;

  // Test 8: Sources, claims, conflicts, and snapshots
  total++;
  await sourceRepo.saveSource({
    id: "SRC_01",
    title: "CBSE NCERT Math 3",
    type: "textbook",
    authority: 0.95,
    educator_status: "approved",
  });
  await sourceRepo.saveClaim({
    id: "CLM_01",
    source_id: "SRC_01",
    concept_id: "C_FRACTIONS_01",
    claim_key: "fractions.definition",
    claim_text: "A fraction represents equal parts of a whole.",
  });
  await sourceRepo.saveSnapshot({
    id: "SNAP_01",
    source_ids: ["SRC_01"],
    resolved_conflict_ids: [],
    locked_claim_ids: ["CLM_01"],
  });
  const snap = await sourceRepo.getSnapshot("SNAP_01");
  assert.deepStrictEqual(snap.source_ids, ["SRC_01"]);
  console.log("✓ Test 8: Source intelligence and knowledge snapshot stored");
  passed++;

  // Test 9: Agent run auditing
  total++;
  await agentRepo.recordRun({
    id: "RUN_01",
    agent_type: "learner_adaptation_agent",
    session_id: "SES_01",
    tool_calls: [{ tool: "replanPath", arguments: { version: 2 } }],
    decision: { status: "replanned" },
    validation_result: "valid",
  });
  const agentRun = await agentRepo.getRun("RUN_01");
  assert.strictEqual(agentRun.validation_result, "valid");
  console.log("✓ Test 9: Agent execution audit logged");
  passed++;

  console.log(`\nAll persistence tests passed: ${passed}/${total}`);
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
