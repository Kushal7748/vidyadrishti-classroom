/**
 * Unit & Integration Test for Phase 04: Learner Profile + Learner Memory
 * Run with: node tools/test_learner_model.cjs
 */

const assert = require("assert");
const { learnerModelService } = require("../proxy-server/services/learnerModel");

console.log("=== Testing Learner Profile & Model Service (Phase 04) ===\n");

let passed = 0;
let total = 0;

async function runTests() {
  // Test 1: Resolve/Create learner
  total++;
  const { learner, preferences } = await learnerModelService.createOrResolveLearner({
    name: "Kabir",
    grade: 3,
    language: "en-IN",
    preferences: { pace: "standard", preferred_modes: ["visual", "step_by_step"] },
  });
  assert.strictEqual(learner.name, "Kabir");
  assert.strictEqual(preferences.pace, "standard");
  console.log("✓ Test 1: Learner resolved and persisted with preferences");
  passed++;

  // Test 2: Initial model before learning actions
  total++;
  let model = await learnerModelService.getLearnerModel(learner.id);
  assert.strictEqual(model.learnerId, learner.id);
  assert.strictEqual(model.completedConcepts.length, 0);
  assert.strictEqual(model.historicalPerformance.totalAttempts, 0);
  console.log("✓ Test 2: Initial learner model generated properly");
  passed++;

  // Test 3: Record successful outcome (mastery increases deterministically)
  total++;
  const outcome1 = await learnerModelService.recordOutcome(learner.id, "C_SOLAR_01", {
    isCorrect: true,
    latencyMs: 2400,
  });
  assert.ok(outcome1.mastery > 0.5, `Mastery should increase above 0.5, got ${outcome1.mastery}`);
  assert.strictEqual(outcome1.wrong_streak, 0);
  console.log(`✓ Test 3: Correct answer increases mastery deterministically to ${outcome1.mastery}`);
  passed++;

  // Test 4: Consecutive correct answers move concept into completedConcepts
  total++;
  for (let i = 0; i < 5; i++) {
    await learnerModelService.recordOutcome(learner.id, "C_SOLAR_01", { isCorrect: true, latencyMs: 2000 });
  }
  model = await learnerModelService.getLearnerModel(learner.id);
  assert.ok(model.completedConcepts.includes("C_SOLAR_01"), `Concept should be completed when mastery >= 0.8 (current: ${model.conceptMastery["C_SOLAR_01"].mastery})`);
  console.log(`✓ Test 4: Concept achieved mastery (${model.conceptMastery["C_SOLAR_01"].mastery}) and entered completedConcepts`);
  passed++;

  // Test 5: Wrong answers trigger streak and categorize as weak prerequisite
  total++;
  await learnerModelService.recordOutcome(learner.id, "C_SOLAR_02", {
    isCorrect: false,
    latencyMs: 4500,
    misconception: "Confuses rotation with revolution",
  });
  await learnerModelService.recordOutcome(learner.id, "C_SOLAR_02", {
    isCorrect: false,
    latencyMs: 5000,
    misconception: "Confuses rotation with revolution",
  });
  model = await learnerModelService.getLearnerModel(learner.id);
  assert.ok(model.weakPrerequisites.includes("C_SOLAR_02"));
  assert.ok(model.misconceptions.includes("Confuses rotation with revolution"));
  console.log("✓ Test 5: Misconceptions and weak prerequisites detected and recorded");
  passed++;

  // Test 6: Verify memory persists across retrieval
  total++;
  const retrievedAgain = await learnerModelService.getLearnerModel(learner.id);
  assert.deepStrictEqual(retrievedAgain.misconceptions, model.misconceptions);
  assert.strictEqual(retrievedAgain.historicalPerformance.totalAttempts, 8);
  console.log("✓ Test 6: Learner memory state validated across multiple operations");
  passed++;

  console.log(`\nAll learner model tests passed: ${passed}/${total}`);
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
