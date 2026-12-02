/**
 * Unit & Integration Test for Phase 06: Performance Evidence Engine
 * Run with: node tools/test_evidence_engine.cjs
 */

const assert = require("assert");
const { evidenceEngine } = require("../proxy-server/services/evidenceEngine");
const { learnerRepo } = require("../proxy-server/db");

console.log("=== Testing Performance Evidence Engine (Phase 06) ===\n");

let passed = 0;
let total = 0;

async function runTests() {
  const learnerId = "L_EVIDENCE_TEST_01";
  await learnerRepo.createLearner({
    id: learnerId,
    name: "Meera",
    grade: 4,
    language: "en-IN",
  });

  // Test 1: Record correct quiz answer
  total++;
  const ev1 = await evidenceEngine.recordEvent({
    learnerId,
    conceptId: "C_SOLAR_01",
    type: "quiz_answer",
    value: { correct: true, latencyMs: 1900 },
  });
  assert.ok(ev1.id);
  assert.strictEqual(ev1.learner_id, learnerId);
  console.log("✓ Test 1: Correct quiz answer recorded as structured evidence");
  passed++;

  // Test 2: Record wrong quiz answer
  total++;
  const ev2 = await evidenceEngine.recordEvent({
    learnerId,
    conceptId: "C_SOLAR_01",
    type: "quiz_answer",
    value: { correct: false, latencyMs: 4200 },
    metadata: { misconception: "Believes Sun is a planet" },
  });
  assert.ok(ev2.id);
  assert.strictEqual(ev2.value.correct, false);
  console.log("✓ Test 2: Wrong answer recorded with misconception tag");
  passed++;

  // Test 3: Repeated wrong answer
  total++;
  await evidenceEngine.recordEvent({
    learnerId,
    conceptId: "C_SOLAR_01",
    type: "quiz_answer",
    value: { correct: false, latencyMs: 5100 },
  });
  let summary = await evidenceEngine.aggregateMetrics(learnerId, "C_SOLAR_01");
  assert.strictEqual(summary.errorStreak, 2);
  console.log(`✓ Test 3: Repeated wrong answers detected (error streak: ${summary.errorStreak})`);
  passed++;

  // Test 4: Record doubt asked
  total++;
  await evidenceEngine.recordEvent({
    learnerId,
    conceptId: "C_SOLAR_01",
    type: "doubt_asked",
    value: { attempt: 1 },
    metadata: { doubtText: "Why is Pluto not a normal planet anymore?" },
  });
  summary = await evidenceEngine.aggregateMetrics(learnerId, "C_SOLAR_01");
  assert.strictEqual(summary.doubtsCount, 1);
  console.log(`✓ Test 4: Doubt event recorded (doubts count: ${summary.doubtsCount})`);
  passed++;

  // Test 5: Record re-explanation request
  total++;
  await evidenceEngine.recordEvent({
    learnerId,
    conceptId: "C_SOLAR_01",
    type: "reexplanation_requested",
    value: { attempt: 2 },
    metadata: { doubtText: "Why is Pluto not a normal planet anymore?", reexplain: true },
  });
  summary = await evidenceEngine.aggregateMetrics(learnerId, "C_SOLAR_01");
  assert.strictEqual(summary.reexplanationsCount, 1);
  console.log(`✓ Test 5: Re-explanation event recorded`);
  passed++;

  // Test 6: Verify evidence aggregation metrics calculation
  total++;
  assert.ok(summary.accuracy !== undefined);
  assert.ok(summary.doubtDensity > 0);
  assert.ok(summary.conceptMasteryEvidence !== undefined);
  assert.ok(summary.confidenceEvidence !== undefined);
  console.log(`✓ Test 6: Aggregated metrics computed: accuracy=${summary.accuracy}, doubtDensity=${summary.doubtDensity}, trend=${summary.recentTrend}, confidence=${summary.confidenceEvidence}`);
  passed++;

  // Test 7: Verify events persist across retrieval
  total++;
  const retrievedSummary = await evidenceEngine.aggregateMetrics(learnerId, "C_SOLAR_01");
  assert.strictEqual(retrievedSummary.totalEvents, 5);
  console.log(`✓ Test 7: Persistence verified (${retrievedSummary.totalEvents} events retrieved)`);
  passed++;

  console.log(`\nAll evidence engine tests passed: ${passed}/${total}`);
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
