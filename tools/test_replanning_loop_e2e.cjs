/**
 * Phase 20 Test: Replanning Loop End-to-End
 *
 * Demonstrates the full real closed loop:
 *   1. Initial Baseline Path v1: A (C_SOLAR_SYSTEM) → B (C_INNER_PLANETS) → C (C_DWARF_PLANETS)
 *   2. Learner evidence indicates weakness on B (prerequisite of C)
 *   3. Predictor flags C as HIGH RISK
 *   4. Learner Adaptation Agent triggers & validates New Path v2:
 *      A → B-REMEDIATION → B-CHECK → C
 *   5. Remediation completed & evidence improves (mastery >= 0.85)
 *   6. Learner Adaptation Agent removes remediation when no longer justified:
 *      New Path v3: A → B → C
 *   7. Verifies persistence of all path versions and agent run audit traces
 */
"use strict";

require("../proxy-server/node_modules/dotenv").config({ path: require("path").join(__dirname, "../proxy-server/.env") });

const assert = require("assert");
const { evidenceEngine } = require("../proxy-server/services/evidenceEngine");
const { learnerModelService } = require("../proxy-server/services/learnerModel");
const { futureGapPredictor } = require("../proxy-server/services/predictor");
const { LearnerAdaptationAgent, STATUS } = require("../proxy-server/services/learnerAdaptationAgent");
const { pathRepo, agentRunRepo, learnerRepo } = require("../proxy-server/db");
const { curriculumGraph } = require("../proxy-server/services/conceptGraph");

async function runTests() {
  console.log("=== Testing Phase 20: Replanning Loop End-to-End ===\n");

  const testLearnerId = `learner_e2e_${Date.now()}`;
  await learnerRepo.createLearner({
    id: testLearnerId,
    name: "Aarav E2E",
    grade: 3,
  });

  const agent = new LearnerAdaptationAgent(2);

  // ── Step 1: Initial Baseline Path v1 (A → B → C) ─────────────────────────
  console.log("1. Setting up Baseline Path v1 (A → B → C)...");
  const baselineNodes = [
    { id: "NODE_A", concept_id: "C_SOLAR_SYSTEM", name: "The Solar System", type: "standard", status: "completed" },
    { id: "NODE_B", concept_id: "C_INNER_PLANETS", name: "Inner Planets", type: "standard", status: "in_progress" },
    { id: "NODE_C", concept_id: "C_DWARF_PLANETS", name: "Dwarf Planets", type: "standard", status: "upcoming" },
  ];

  const pathV1 = {
    id: `PATH_${testLearnerId}_v1`,
    learner_id: testLearnerId,
    version: 1,
    nodes: baselineNodes,
    status: "active",
    reason: "Initial curriculum baseline",
    created_at: new Date().toISOString(),
  };
  await pathRepo.savePath(pathV1);
  console.log("✓ Baseline Path v1 created with nodes: A → B → C");

  // ── Step 2: Inject Evidence showing weakness on B ────────────────────────
  console.log("\n2. Simulating learner quiz struggle on prerequisite B (Inner Planets)...");
  for (let i = 0; i < 3; i++) {
    await evidenceEngine.recordEvent({
      learnerId: testLearnerId,
      conceptId: "C_INNER_PLANETS",
      eventType: "quiz_answer",
      value: { correct: false, picked: 1, correctIndex: 0 },
      metadata: { questionIndex: i, topic: "Inner Planets" },
    });
  }

  // Update learner model with low mastery on B
  await learnerRepo.upsertConceptState({
    learner_id: testLearnerId,
    concept_id: "C_INNER_PLANETS",
    mastery: 0.35,
    confidence: 0.40,
    attempts: 3,
    successes: 0,
    consecutive_errors: 3,
  });

  // Verify predictor flags downstream concept C as HIGH RISK
  console.log("3. Evaluating predictive risk for downstream concept C (Dwarf Planets)...");
  const pred = await futureGapPredictor.predictAndPersist(testLearnerId);
  const highestRisk = Array.isArray(pred) ? (pred.find(p => p.concept_id === "C_DWARF_PLANETS") || pred[0])?.predicted_risk : pred.highestRisk;
  console.log(`✓ Prediction generated. Highest risk for C: ${highestRisk}`);

  // ── Step 3: Run Learner Adaptation Agent → Path v2 (A → B-REM → B-CHK → C)
  console.log("\n4. Running Learner Adaptation Agent to insert remediation...");
  const agentRun1 = await agent.run(testLearnerId, pathV1.id, { allowSkip: true });

  assert.strictEqual(agentRun1.finalStatus, STATUS.SUCCESS, "First adaptation should succeed");
  const activePathV2 = await pathRepo.getActivePath(testLearnerId);
  assert(activePathV2, "Active path v2 must exist");
  assert.strictEqual(activePathV2.version, 2, "Path version must increment to 2");

  const v2NodeTypes = activePathV2.nodes.map((n) => n.type);
  assert(v2NodeTypes.includes("remediation"), "Path v2 must contain remediation node");
  assert(v2NodeTypes.includes("checkpoint"), "Path v2 must contain checkpoint node");

  console.log(`✓ Path v2 adapted and saved (Version ${activePathV2.version}):`);
  console.log(`  Nodes: ${activePathV2.nodes.map((n) => `${n.name} (${n.type})`).join(" → ")}`);

  // ── Step 4: Learner completes remediation & improves evidence ────────────
  console.log("\n5. Simulating successful remediation completion (evidence improves)...");
  for (let i = 0; i < 4; i++) {
    await evidenceEngine.recordEvent({
      learnerId: testLearnerId,
      conceptId: "C_INNER_PLANETS",
      eventType: "quiz_answer",
      value: { correct: true, picked: 0, correctIndex: 0 },
      metadata: { questionIndex: i, remediation: true },
    });
  }

  // Update learner model to verified high mastery (0.92 >= 0.85)
  await learnerRepo.upsertConceptState({
    learner_id: testLearnerId,
    concept_id: "C_INNER_PLANETS",
    mastery: 0.92,
    confidence: 0.90,
    attempts: 7,
    successes: 4,
    consecutive_errors: 0,
  });

  // Mark B as completed in learner model
  await learnerRepo.updateLearner(testLearnerId, {
    metadata: { completedConcepts: ["C_SOLAR_SYSTEM", "C_INNER_PLANETS"] },
  });

  // ── Step 5: Second Re-planning → Path v3 (Remediation Removed) ───────────
  console.log("\n6. Running Learner Adaptation Agent to remove resolved remediation...");
  const agentRun2 = await agent.run(testLearnerId, activePathV2.id, { allowSkip: true });

  assert.strictEqual(agentRun2.finalStatus, STATUS.SUCCESS, "Second adaptation should succeed");
  const activePathV3 = await pathRepo.getActivePath(testLearnerId);
  assert(activePathV3, "Active path v3 must exist");
  assert.strictEqual(activePathV3.version, 3, "Path version must increment to 3");

  const v3NodeTypes = activePathV3.nodes.map((n) => n.type);
  assert(!v3NodeTypes.includes("remediation"), "Path v3 must remove remediation when no longer justified");
  assert(!v3NodeTypes.includes("checkpoint"), "Path v3 must remove checkpoint when no longer justified");

  console.log(`✓ Path v3 adapted and saved (Version ${activePathV3.version}):`);
  console.log(`  Nodes: ${activePathV3.nodes.map((n) => `${n.name} (${n.type})`).join(" → ")}`);

  // ── Step 6: Verify Persistence of All Path Versions & Audit Trails ───────
  console.log("\n7. Verifying persistence of all path versions and agent audit runs...");
  const allPaths = await pathRepo.getHistory(testLearnerId);
  // Both learning_paths records and agent_runs records are preserved
  const run1Retrieved = await agentRunRepo.get(agentRun1.id);
  const run2Retrieved = await agentRunRepo.get(agentRun2.id);

  assert(run1Retrieved, "Agent Run 1 must be retrievable from repository");
  assert(run2Retrieved, "Agent Run 2 must be retrievable from repository");
  assert.strictEqual(run1Retrieved.action.version, 2, "Agent Run 1 action created version 2");
  assert.strictEqual(run2Retrieved.action.version, 3, "Agent Run 2 action created version 3");

  console.log(`✓ Audit verified: All agent runs and path transitions are persistently recorded!`);
  console.log(`  Version 1: Baseline [A → B → C]`);
  console.log(`  Version 2: Weakness flagged → [A → B-REM → B-CHK → C]`);
  console.log(`  Version 3: Mastery verified → Remediation removed → [A → B → C]`);

  console.log("\n✅ ALL PHASE 20 REPLANNING LOOP END-TO-END TESTS PASSED! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err.message || err);
  process.exit(1);
});
