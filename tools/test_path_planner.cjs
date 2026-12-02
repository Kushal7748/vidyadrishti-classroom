/**
 * Phase 10 Unit Tests — Adaptive Learning Path Planner
 *
 * Proves:
 * 1. Weak prerequisite inserts remediation & checkpoint before target
 * 2. Strong learner skips optional remediation if permitted
 * 3. Teacher lock prevents AI removal (rejected with lock violation)
 * 4. Invalid prerequisite order is rejected (Rule 8 enforcement)
 * 5. Path version increments correctly (v1 -> v2) with audit trail
 */

const assert = require("assert");
const { AdaptivePathPlanner } = require("../proxy-server/services/pathPlanner");
const { PathValidator } = require("../proxy-server/services/pathValidator");
const { ConceptGraph } = require("../proxy-server/services/conceptGraph");

async function runTests() {
  console.log("=== Testing Phase 10 Adaptive Learning Path Planner ===");

  // Set up test graph: Equal Parts -> Numerator/Denominator -> Adding Fractions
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

  const validator = new PathValidator(graph);
  const planner = new AdaptivePathPlanner(graph, validator);

  // Initial baseline path (v1)
  const initialPath = {
    id: "PATH_L_TEST_v1",
    learner_id: "L_TEST",
    version: 1,
    nodes: [
      { id: "N1", concept_id: "C_EQUAL_PARTS", type: "standard", status: "completed" },
      { id: "N2", concept_id: "C_NUM_DENOM", type: "standard", status: "completed" },
      { id: "N3", concept_id: "C_FRACTION_ADD", type: "standard", status: "upcoming" },
    ],
    status: "active",
  };

  // 1. Weak prerequisite inserts remediation & checkpoint
  console.log("\n1. Testing Weak Prerequisite Inserts Remediation...");
  const predictionWithGap = {
    id: "PRED_991",
    learner_id: "L_TEST",
    concept_id: "C_FRACTION_ADD",
    predicted_risk: "high",
    failure_probability: 0.72,
    prerequisite_gap_concept_ids: ["C_NUM_DENOM"],
    recommended_action: "insert_prerequisite",
  };

  const proposal1 = planner.proposePath({
    currentPath: initialPath,
    prediction: predictionWithGap,
    learnerModel: { completedConcepts: ["C_EQUAL_PARTS"] },
  });

  const targetIdx = proposal1.candidateNodes.findIndex((n) => n.concept_id === "C_FRACTION_ADD");
  assert(targetIdx >= 2, "Target concept must be pushed back");
  const remediationNode = proposal1.candidateNodes.find(
    (n) => n.concept_id === "C_NUM_DENOM" && n.type === "remediation"
  );
  assert(remediationNode, "Remediation node for C_NUM_DENOM must be inserted");
  const checkpointNode = proposal1.candidateNodes.find(
    (n) => n.concept_id === "C_NUM_DENOM" && n.type === "checkpoint"
  );
  assert(checkpointNode, "Checkpoint node for C_NUM_DENOM must be inserted");

  // Validate the proposal
  const validation1 = validator.validateCandidatePath({
    candidateNodes: proposal1.candidateNodes,
    previousPath: initialPath,
    completedConceptIds: ["C_EQUAL_PARTS"],
  });
  assert(validation1.valid, `Proposal must be valid: ${validation1.errors.join(", ")}`);
  console.log("✓ Weak prerequisite passed: Remediation and checkpoint inserted before target concept.");

  // 2. Strong learner skips optional remediation if permitted
  console.log("\n2. Testing Strong Learner Skips Optional Remediation...");
  const pathWithRemediation = {
    id: "PATH_L_STRONG_v1",
    version: 1,
    nodes: [
      { id: "N1", concept_id: "C_EQUAL_PARTS", type: "standard" },
      { id: "REM1", concept_id: "C_NUM_DENOM", type: "remediation", locked: false },
      { id: "N3", concept_id: "C_FRACTION_ADD", type: "standard" },
    ],
  };

  const strongLearnerModel = {
    conceptMastery: {
      C_NUM_DENOM: { mastery: 0.92 },
    },
  };

  const proposal2 = planner.proposePath({
    currentPath: pathWithRemediation,
    prediction: null,
    learnerModel: strongLearnerModel,
    teacherConstraints: { allowSkip: true },
  });

  const hasRemediation = proposal2.candidateNodes.some((n) => n.type === "remediation");
  assert(!hasRemediation, "Strong learner must have skipped optional remediation");
  console.log("✓ Strong learner skip passed: Optional remediation successfully skipped.");

  // 3. Teacher lock prevents AI removal
  console.log("\n3. Testing Teacher Lock Prevents AI Removal...");
  const pathWithTeacherLock = {
    id: "PATH_L_LOCKED_v1",
    version: 1,
    nodes: [
      { id: "N1", concept_id: "C_EQUAL_PARTS", type: "standard", locked: true },
      { id: "N2", concept_id: "C_NUM_DENOM", type: "standard" },
    ],
  };

  // Candidate path omits the locked concept C_EQUAL_PARTS
  const illegalCandidateOmission = [
    { id: "N2", concept_id: "C_NUM_DENOM", type: "standard" },
  ];

  const validation3 = validator.validateCandidatePath({
    candidateNodes: illegalCandidateOmission,
    previousPath: pathWithTeacherLock,
    teacherConstraints: { lockedConceptIds: ["C_EQUAL_PARTS"] },
  });

  assert(!validation3.valid, "Validator must reject removal of locked concept");
  assert(
    validation3.errors.some((e) => e.includes("Teacher lock violation")),
    "Error must specify teacher lock violation"
  );
  console.log("✓ Teacher lock passed: Rejection triggered when locked concept is removed.");

  // 4. Invalid prerequisite order is rejected
  console.log("\n4. Testing Invalid Prerequisite Order Rejection...");
  // Candidate puts C_FRACTION_ADD BEFORE its prerequisite C_NUM_DENOM
  const illegalOrderCandidate = [
    { id: "N_ADD", concept_id: "C_FRACTION_ADD", type: "standard" },
    { id: "N_NUM", concept_id: "C_NUM_DENOM", type: "standard" },
  ];

  const validation4 = validator.validateCandidatePath({
    candidateNodes: illegalOrderCandidate,
    previousPath: { ...initialPath, nodes: initialPath.nodes.map((n) => ({ ...n, status: "upcoming" })) },
    completedConceptIds: [], // neither completed
  });

  assert(!validation4.valid, "Must reject invalid prerequisite ordering");
  assert(
    validation4.errors.some((e) => e.includes("Prerequisite order violation")),
    "Error must specify prerequisite order violation"
  );
  console.log("✓ Prerequisite order enforcement passed: Illegal forward dependency rejected.");

  // 5. Path version increments correctly with audit trail
  console.log("\n5. Testing Path Version Increment & Audit Logging...");
  const { adaptivePathPlanner } = require("../proxy-server/services/pathPlanner");
  const { learnerRepo } = require("../proxy-server/db");

  // Create test learner
  const testLearner = await learnerRepo.createLearner({
    id: "L_AUDIT_TEST",
    name: "AuditTestStudent",
    grade: 3,
    language: "en-IN",
  });

  // Adapt path (v1 baseline created -> v2 planned)
  const adaptResult = await adaptivePathPlanner.adaptLearnerPath({
    learnerId: "L_AUDIT_TEST",
    prediction: predictionWithGap,
    triggerType: "gap_predicted",
    reason: "Predicted failure on fraction addition",
  });

  assert(adaptResult.success, "Adaptation must succeed");
  assert.strictEqual(adaptResult.newPath.version, 2, "Path version must be incremented to 2");
  assert.strictEqual(adaptResult.changeRecord.from_version, 1);
  assert.strictEqual(adaptResult.changeRecord.to_version, 2);
  assert.strictEqual(adaptResult.changeRecord.validation_status, "applied");
  console.log(`✓ Versioning passed: Path incremented from v${adaptResult.changeRecord.from_version} to v${adaptResult.changeRecord.to_version} with status='applied'.`);

  console.log("\nALL 5/5 ADAPTIVE PATH PLANNER TESTS PASSED SUCCESSFULLY! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
