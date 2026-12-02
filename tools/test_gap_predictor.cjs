/**
 * Phase 09 Unit Tests — Future Learning Gap Predictor
 * Tests:
 * 1. LOW risk scenario (Mastered prerequisites, high confidence, 0 errors)
 * 2. MODERATE/MEDIUM risk scenario (Moderate mastery, some doubt density)
 * 3. HIGH / CRITICAL risk scenario (Failing prerequisites, high error trend)
 * 4. Prerequisite-driven risk scenario (Target never attempted, but failing prerequisite drives high risk)
 * 5. Decreasing risk after remediation scenario (Risk drops from HIGH to LOW after prerequisite remediation)
 * 6. Schema validity: Prediction conforms strictly to PredictionSchema
 */

const assert = require("assert");
const { FutureGapPredictor } = require("../proxy-server/services/predictor");
const { ConceptGraph } = require("../proxy-server/services/conceptGraph");
const { validatePrediction } = require("../proxy-server/schemas");

async function runTests() {
  console.log("=== Testing Phase 09 Future Learning Gap Predictor ===");

  // Build test graph: Equal Parts -> Numerator/Denominator -> Adding Fractions
  const graph = new ConceptGraph();
  graph.addConcept({
    id: "C_EQUAL_PARTS",
    name: "Equal Parts",
    subject: "Math",
    grade: 3,
    prerequisiteConceptIds: [],
  });
  graph.addConcept({
    id: "C_NUM_DENOM",
    name: "Numerator & Denominator",
    subject: "Math",
    grade: 3,
    prerequisiteConceptIds: ["C_EQUAL_PARTS"],
  });
  graph.addConcept({
    id: "C_FRACTION_ADD",
    name: "Adding Like Fractions",
    subject: "Math",
    grade: 4,
    prerequisiteConceptIds: ["C_NUM_DENOM"],
  });
  graph.buildEdgesAndValidate();

  const predictor = new FutureGapPredictor(graph);

  // 1. Scenario: LOW RISK
  console.log("\n1. Testing LOW Risk scenario...");
  const lowRiskModel = {
    C_EQUAL_PARTS: { mastery: 0.95, confidence: 0.9, wrongStreak: 0 },
    C_NUM_DENOM: { mastery: 0.90, confidence: 0.9, wrongStreak: 0 },
  };
  const lowRiskEvidence = [
    { id: "e1", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: true } },
    { id: "e2", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: true } },
  ];

  const pred1 = predictor.evaluateRisk({
    targetConceptId: "C_FRACTION_ADD",
    learnerId: "L_AARAV",
    conceptMastery: lowRiskModel,
    recentEvidence: lowRiskEvidence,
  });

  assert(validatePrediction(pred1).valid, "Prediction must be schema valid");
  assert.strictEqual(pred1.predicted_risk, "low", "Expected 'low' risk band");
  assert(pred1.failure_probability < 0.40, `Failure probability should be < 0.40, got ${pred1.failure_probability}`);
  assert.strictEqual(pred1.recommended_action, "none");
  console.log(`✓ Low risk passed: failure_probability = ${pred1.failure_probability}, risk = ${pred1.predicted_risk}`);

  // 2. Scenario: MODERATE RISK
  console.log("\n2. Testing MODERATE Risk scenario...");
  const modRiskModel = {
    C_EQUAL_PARTS: { mastery: 0.80, confidence: 0.8, wrongStreak: 0 },
    C_NUM_DENOM: { mastery: 0.60, confidence: 0.5, wrongStreak: 1 },
  };
  const modRiskEvidence = [
    { id: "e3", concept_id: "C_NUM_DENOM", event_type: "doubt_raised" },
    { id: "e4", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: true } },
    { id: "e5", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
  ];

  const pred2 = predictor.evaluateRisk({
    targetConceptId: "C_FRACTION_ADD",
    learnerId: "L_AARAV",
    conceptMastery: modRiskModel,
    recentEvidence: modRiskEvidence,
  });

  assert(validatePrediction(pred2).valid, "Prediction must be schema valid");
  assert.strictEqual(pred2.predicted_risk, "moderate", "Expected 'moderate' risk band");
  assert(pred2.failure_probability >= 0.35 && pred2.failure_probability < 0.60, `Expected 0.35-0.60, got ${pred2.failure_probability}`);
  console.log(`✓ Moderate risk passed: failure_probability = ${pred2.failure_probability}, risk = ${pred2.predicted_risk}`);

  // 3. Scenario: HIGH / CRITICAL RISK
  console.log("\n3. Testing HIGH / CRITICAL Risk scenario...");
  const highRiskModel = {
    C_EQUAL_PARTS: { mastery: 0.50, confidence: 0.4, wrongStreak: 2 },
    C_NUM_DENOM: { mastery: 0.25, confidence: 0.3, wrongStreak: 3 },
  };
  const highRiskEvidence = [
    { id: "e6", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
    { id: "e7", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
    { id: "e8", concept_id: "C_NUM_DENOM", event_type: "doubt_raised" },
    { id: "e9", concept_id: "C_NUM_DENOM", event_type: "doubt_raised" },
  ];

  const pred3 = predictor.evaluateRisk({
    targetConceptId: "C_FRACTION_ADD",
    learnerId: "L_AARAV",
    conceptMastery: highRiskModel,
    recentEvidence: highRiskEvidence,
  });

  assert(validatePrediction(pred3).valid, "Prediction must be schema valid");
  assert(
    pred3.predicted_risk === "high" || pred3.predicted_risk === "critical",
    `Expected high or critical, got ${pred3.predicted_risk}`
  );
  assert(pred3.failure_probability >= 0.65, `Expected >= 0.65, got ${pred3.failure_probability}`);
  assert.strictEqual(pred3.recommended_action, "insert_prerequisite");
  console.log(`✓ High risk passed: failure_probability = ${pred3.failure_probability}, risk = ${pred3.predicted_risk}`);

  // 4. Scenario: PREREQUISITE-DRIVEN RISK
  console.log("\n4. Testing Prerequisite-driven Risk scenario...");
  // Student never touched C_FRACTION_ADD (it's in the future), but prerequisite C_NUM_DENOM is weak (0.35)
  const prereqDrivenModel = {
    C_EQUAL_PARTS: { mastery: 0.90, confidence: 0.9, wrongStreak: 0 },
    C_NUM_DENOM: { mastery: 0.35, confidence: 0.4, wrongStreak: 2 },
  };
  const pred4 = predictor.evaluateRisk({
    targetConceptId: "C_FRACTION_ADD",
    learnerId: "L_AARAV",
    conceptMastery: prereqDrivenModel,
    recentEvidence: [
      { id: "e10", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
    ],
  });

  assert(pred4.prerequisite_gap_concept_ids.includes("C_NUM_DENOM"), "Must identify C_NUM_DENOM as failing prerequisite");
  assert.strictEqual(pred4.recommended_action, "insert_prerequisite");
  assert(pred4.failure_probability >= 0.50, `Prerequisite failure must drive failure probability >= 0.50, got ${pred4.failure_probability}`);
  console.log(`✓ Prerequisite-driven risk passed: C_NUM_DENOM identified, recommended_action = ${pred4.recommended_action}`);

  // 5. Scenario: DECREASING RISK AFTER REMEDIATION
  console.log("\n5. Testing Decreasing Risk After Remediation scenario...");
  // Suppose teacher/system remediates C_NUM_DENOM: mastery increases to 0.88, streak clears, evidence positive
  const remediatedModel = {
    C_EQUAL_PARTS: { mastery: 0.92, confidence: 0.9, wrongStreak: 0 },
    C_NUM_DENOM: { mastery: 0.88, confidence: 0.85, wrongStreak: 0 },
  };
  const remediatedEvidence = [
    { id: "e11", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: true } },
    { id: "e12", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: true } },
  ];

  const pred5 = predictor.evaluateRisk({
    targetConceptId: "C_FRACTION_ADD",
    learnerId: "L_AARAV",
    conceptMastery: remediatedModel,
    recentEvidence: remediatedEvidence,
  });

  assert(
    pred5.failure_probability < pred4.failure_probability,
    `Post-remediation probability (${pred5.failure_probability}) must be lower than pre-remediation (${pred4.failure_probability})`
  );
  assert.strictEqual(pred5.predicted_risk, "low");
  assert.strictEqual(pred5.recommended_action, "none");
  console.log(`✓ Decreasing risk passed: Risk dropped from ${pred4.failure_probability} (${pred4.predicted_risk}) to ${pred5.failure_probability} (${pred5.predicted_risk}).`);

  console.log("\nALL 5/5 FUTURE GAP PREDICTOR TESTS PASSED SUCCESSFULLY! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
