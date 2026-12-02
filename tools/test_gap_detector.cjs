/**
 * Phase 08 Unit Tests — Current Gap Detector
 * Tests:
 * 1. High mastery scenario (No gaps detected)
 * 2. Low mastery scenario (Concept gap detected with supporting evidence & reasons)
 * 3. High mastery but weak prerequisite scenario (Upstream prerequisite gap detected)
 * 4. Repeated misconception scenario (Identical misconception >= 2 flagged)
 * 5. Confidence gap scenario (Overconfidence gap detected)
 * 6. Evidence requirement: No unbacked hallucinated gaps without evidence
 */

const assert = require("assert");
const { GapDetector } = require("../proxy-server/services/gapDetector");
const { ConceptGraph } = require("../proxy-server/services/conceptGraph");

async function runTests() {
  console.log("=== Testing Phase 08 Current Gap Detector ===");

  // Set up test graph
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
    id: "C_LIKE_FRACTIONS",
    name: "Comparing Like Fractions",
    subject: "Math",
    grade: 4,
    prerequisiteConceptIds: ["C_NUM_DENOM"],
  });
  graph.buildEdgesAndValidate();

  const detector = new GapDetector(graph);

  // Scenario 1: High Mastery (A strong student with high scores and clean evidence)
  console.log("\n1. Testing High Mastery scenario...");
  const highMasteryModel = {
    learnerId: "L_TEST_STRONG",
    conceptMastery: {
      C_EQUAL_PARTS: { mastery: 0.92, confidence: 0.9, attempts: 5, correct: 5, errors: 0, wrongStreak: 0 },
      C_NUM_DENOM: { mastery: 0.88, confidence: 0.85, attempts: 4, correct: 4, errors: 0, wrongStreak: 0 },
    },
  };
  const highMasteryEvidence = [
    { id: "ev_1", concept_id: "C_EQUAL_PARTS", event_type: "quiz_answer", details: { is_correct: true } },
    { id: "ev_2", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: true } },
  ];

  const res1 = detector.evaluate(highMasteryModel, highMasteryEvidence);
  assert.strictEqual(res1.weak_concepts.length, 0, "High mastery should have 0 weak concepts");
  assert.strictEqual(res1.weak_prerequisites.length, 0, "High mastery should have 0 weak prerequisites");
  assert.strictEqual(res1.recurring_misconceptions.length, 0, "High mastery should have 0 misconceptions");
  assert.strictEqual(res1.confidence_gaps.length, 0, "High mastery should have 0 confidence gaps");
  assert.strictEqual(res1.highest_severity, "NONE");
  console.log("✓ High mastery passed: 0 gaps detected.");

  // Scenario 2: Low Mastery (Student struggling on Numerator & Denominator)
  console.log("\n2. Testing Low Mastery scenario...");
  const lowMasteryModel = {
    learnerId: "L_TEST_STRUGGLING",
    conceptMastery: {
      C_EQUAL_PARTS: { mastery: 0.85, confidence: 0.8, attempts: 3, correct: 3, errors: 0, wrongStreak: 0 },
      C_NUM_DENOM: { mastery: 0.38, confidence: 0.4, attempts: 4, correct: 1, errors: 3, wrongStreak: 3 },
    },
  };
  const lowMasteryEvidence = [
    { id: "ev_101", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
    { id: "ev_102", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
    { id: "ev_103", concept_id: "C_NUM_DENOM", event_type: "doubt_raised", details: { question: "What is the bottom number?" } },
  ];

  const res2 = detector.evaluate(lowMasteryModel, lowMasteryEvidence);
  assert.strictEqual(res2.weak_concepts.length, 1, "Should detect 1 weak concept");
  assert.strictEqual(res2.weak_concepts[0].concept_id, "C_NUM_DENOM");
  assert.strictEqual(res2.weak_concepts[0].severity, "HIGH");
  assert.strictEqual(res2.weak_concepts[0].supporting_evidence_ids.length, 3);
  assert(res2.weak_concepts[0].reasons.length > 0, "Should include explainable reasons");
  console.log("✓ Low mastery passed: Detected weak concept C_NUM_DENOM with HIGH severity.");

  // Scenario 3: High mastery on target, but weak prerequisite
  console.log("\n3. Testing High Mastery with Weak Prerequisite scenario...");
  const weakPrereqModel = {
    learnerId: "L_TEST_PREREQ_GAP",
    conceptMastery: {
      C_NUM_DENOM: { mastery: 0.42, confidence: 0.4, attempts: 3, correct: 1, errors: 2, wrongStreak: 2 },
      C_LIKE_FRACTIONS: { mastery: 0.75, confidence: 0.7, attempts: 1, correct: 1, errors: 0, wrongStreak: 0 },
    },
  };
  const weakPrereqEvidence = [
    { id: "ev_201", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
    { id: "ev_202", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
  ];

  const res3 = detector.evaluate(weakPrereqModel, weakPrereqEvidence);
  assert.strictEqual(res3.weak_prerequisites.length, 1, "Should detect weak prerequisite");
  assert.strictEqual(res3.weak_prerequisites[0].target_concept_id, "C_LIKE_FRACTIONS");
  assert.strictEqual(res3.weak_prerequisites[0].prerequisite_concept_id, "C_NUM_DENOM");
  assert.strictEqual(res3.weak_prerequisites[0].prerequisite_mastery, 0.42);
  assert.strictEqual(res3.weak_prerequisites[0].supporting_evidence_ids.length, 2);
  console.log("✓ Weak prerequisite passed: Detected C_NUM_DENOM prerequisite gap blocking C_LIKE_FRACTIONS.");

  // Scenario 4: Repeated Misconceptions (Learner fails twice with exact same misconception)
  console.log("\n4. Testing Repeated Misconceptions scenario...");
  const misconceptionModel = {
    learnerId: "L_TEST_MISCONCEPTION",
    conceptMastery: {
      C_NUM_DENOM: { mastery: 0.55, confidence: 0.6, attempts: 3, correct: 1, errors: 2, wrongStreak: 1 },
    },
  };
  const misconceptionEvidence = [
    {
      id: "ev_301",
      concept_id: "C_NUM_DENOM",
      event_type: "quiz_answer",
      details: { is_correct: false, misconception: "denominator means top number" },
    },
    {
      id: "ev_302",
      concept_id: "C_NUM_DENOM",
      event_type: "quiz_answer",
      details: { is_correct: false, misconception: "denominator means top number" },
    },
  ];

  const res4 = detector.evaluate(misconceptionModel, misconceptionEvidence);
  assert.strictEqual(res4.recurring_misconceptions.length, 1, "Should flag 1 recurring misconception");
  assert.strictEqual(res4.recurring_misconceptions[0].occurrences, 2);
  assert.strictEqual(res4.recurring_misconceptions[0].misconception, "denominator means top number");
  assert.deepStrictEqual(res4.recurring_misconceptions[0].supporting_evidence_ids, ["ev_301", "ev_302"]);
  console.log("✓ Repeated misconception passed: Accurately grouped and flagged misconception with occurrences=2.");

  // Scenario 5: Confidence Gap (Overconfidence: high confidence, failing mastery)
  console.log("\n5. Testing Overconfidence Gap scenario...");
  const overconfidenceModel = {
    learnerId: "L_TEST_OVERCONFIDENT",
    conceptMastery: {
      C_NUM_DENOM: { mastery: 0.35, confidence: 0.85, attempts: 3, correct: 0, errors: 3, wrongStreak: 3 },
    },
  };
  const overconfidenceEvidence = [
    { id: "ev_401", concept_id: "C_NUM_DENOM", event_type: "quiz_answer", details: { is_correct: false } },
  ];

  const res5 = detector.evaluate(overconfidenceModel, overconfidenceEvidence);
  assert.strictEqual(res5.confidence_gaps.length, 1);
  assert.strictEqual(res5.confidence_gaps[0].type, "overconfidence");
  assert.strictEqual(res5.confidence_gaps[0].severity, "HIGH");
  console.log("✓ Confidence gap passed: Correctly flagged overconfidence with HIGH severity.");

  // Scenario 6: Strict evidence requirement (No hallucinated gaps)
  console.log("\n6. Testing Strict Evidence Requirement...");
  const unbackedModel = {
    learnerId: "L_TEST_UNBACKED",
    conceptMastery: {
      // Concept has low default value, but 0 attempts and 0 evidence
      C_NUM_DENOM: { mastery: 0.2, confidence: 0.5, attempts: 0, correct: 0, errors: 0, wrongStreak: 0 },
    },
  };
  const res6 = detector.evaluate(unbackedModel, []);
  assert.strictEqual(res6.weak_concepts.length, 0, "Must not flag gaps without evidence or recorded attempts");
  console.log("✓ Strict evidence requirement passed: Hallucinated gaps prevented.");

  console.log("\nALL 6/6 CURRENT GAP DETECTOR TESTS PASSED SUCCESSFULLY! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
