/**
 * Unit & Integration Test for Phase 07: Deterministic Learner Model Aggregator
 * Run with: node tools/test_mastery_aggregator.cjs
 */

const assert = require("assert");
const {
  MasteryAggregator,
  masteryAggregator,
} = require("../proxy-server/services/masteryAggregator");

console.log("=== Testing Deterministic Learner Model Aggregator (Phase 07) ===\n");

let passed = 0;
let total = 0;

function runTests() {
  const aggregator = new MasteryAggregator();

  // Test 1: No evidence (baseline cold start)
  total++;
  const emptyResult = aggregator.computeConceptState([]);
  assert.strictEqual(emptyResult.mastery, 0.5);
  assert.strictEqual(emptyResult.attempts, 0);
  assert.strictEqual(emptyResult.evidence_count, 0);
  assert.strictEqual(emptyResult.confidence, 0.1);
  console.log("✓ Test 1: Cold start without evidence returns safe baseline (mastery: 0.5, confidence: 0.1)");
  passed++;

  // Test 2: One attempt (single correct answer)
  total++;
  const oneCorrect = [
    { type: "quiz_answer", value: { correct: true }, created_at: "2026-10-09T01:00:00Z" },
  ];
  const resOne = aggregator.computeConceptState(oneCorrect, { asOfDate: new Date("2026-10-09T01:01:00Z") });
  assert.strictEqual(resOne.attempts, 1);
  assert.strictEqual(resOne.correct, 1);
  assert.ok(resOne.mastery > 0.5, `Mastery should be > 0.5, got ${resOne.mastery}`);
  assert.ok(resOne.confidence > 0.25, `Confidence should increase, got ${resOne.confidence}`);
  console.log(`✓ Test 2: Single correct attempt computes mastery=${resOne.mastery}, confidence=${resOne.confidence}`);
  passed++;

  // Test 3: Alternating results (correct -> wrong -> correct -> wrong)
  total++;
  const alternating = [
    { type: "quiz_answer", value: { correct: true }, created_at: "2026-10-09T01:00:00Z" },
    { type: "quiz_answer", value: { correct: false }, created_at: "2026-10-09T01:02:00Z" },
    { type: "quiz_answer", value: { correct: true }, created_at: "2026-10-09T01:04:00Z" },
    { type: "quiz_answer", value: { correct: false }, created_at: "2026-10-09T01:06:00Z" },
  ];
  const resAlt = aggregator.computeConceptState(alternating, { asOfDate: new Date("2026-10-09T01:07:00Z") });
  assert.strictEqual(resAlt.attempts, 4);
  assert.strictEqual(resAlt.correct, 2);
  assert.strictEqual(resAlt.wrong_streak, 1);
  assert.ok(resAlt.mastery >= 0.3 && resAlt.mastery <= 0.65);
  console.log(`✓ Test 3: Alternating results produce stable oscillating mastery=${resAlt.mastery}`);
  passed++;

  // Test 4: Repeated errors (consecutive compounding penalty)
  total++;
  const repeatedErrors = [
    { type: "quiz_answer", value: { correct: true }, created_at: "2026-10-09T01:00:00Z" },
    { type: "quiz_answer", value: { correct: false }, created_at: "2026-10-09T01:02:00Z" },
    { type: "quiz_answer", value: { correct: false }, created_at: "2026-10-09T01:04:00Z" },
    { type: "quiz_answer", value: { correct: false }, created_at: "2026-10-09T01:06:00Z" },
  ];
  const resErrors = aggregator.computeConceptState(repeatedErrors, { asOfDate: new Date("2026-10-09T01:07:00Z") });
  assert.strictEqual(resErrors.wrong_streak, 3);
  assert.ok(resErrors.mastery < 0.3, `Compounding penalty should lower mastery below 0.3, got ${resErrors.mastery}`);
  console.log(`✓ Test 4: Repeated errors compound penalty (wrong_streak: 3, mastery: ${resErrors.mastery})`);
  passed++;

  // Test 5: Stale evidence (Ebbinghaus recency decay)
  total++;
  const highMasteryEvents = [
    { type: "quiz_answer", value: { correct: true }, created_at: "2026-09-01T00:00:00Z" },
    { type: "quiz_answer", value: { correct: true }, created_at: "2026-09-01T00:02:00Z" },
    { type: "quiz_answer", value: { correct: true }, created_at: "2026-09-01T00:04:00Z" },
    { type: "quiz_answer", value: { correct: true }, created_at: "2026-09-01T00:06:00Z" },
  ];
  // 38 days later
  const resStale = aggregator.computeConceptState(highMasteryEvents, {
    asOfDate: new Date("2026-10-09T00:00:00Z"),
  });
  // Right after session:
  const resFresh = aggregator.computeConceptState(highMasteryEvents, {
    asOfDate: new Date("2026-09-01T00:10:00Z"),
  });
  assert.ok(resFresh.mastery > 0.75, `Fresh mastery was high: ${resFresh.mastery}`);
  assert.ok(resStale.mastery < resFresh.mastery, `Stale mastery should decay: ${resStale.mastery} vs ${resFresh.mastery}`);
  console.log(`✓ Test 5: Recency decay verified (fresh: ${resFresh.mastery} -> stale: ${resStale.mastery})`);
  passed++;

  // Test 6: Determinism & Reproducibility
  total++;
  const run1 = aggregator.computeConceptState(alternating, { asOfDate: new Date("2026-10-09T01:07:00Z") });
  const run2 = aggregator.computeConceptState(alternating, { asOfDate: new Date("2026-10-09T01:07:00Z") });
  assert.deepStrictEqual(run1, run2);
  console.log("✓ Test 6: Determinism proven — identical evidence history yields identical results");
  passed++;

  console.log(`\nAll mastery aggregator tests passed: ${passed}/${total}`);
}

runTests();
