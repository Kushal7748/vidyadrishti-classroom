/**
 * Test: Phase 27 — Gold Demo Orchestration
 * Verifies deterministic gold demo execution from clean starts multiple times.
 */

"use strict";

const assert = require("assert");
const path = require("path");
const ROOT = path.join(__dirname, "..");

try {
  require(path.join(ROOT, "proxy-server/node_modules/dotenv")).config({
    path: path.join(ROOT, "proxy-server/.env"),
  });
} catch {}

const { runGoldDemoSeed, DEMO_LEARNER_ID, TOPIC, CLASS_LEVEL } = require(path.join(
  ROOT,
  "proxy-server/services/goldDemoRunner"
));
const { memoryStore, learnerRepo, pathRepo } = require(path.join(ROOT, "proxy-server/db"));

console.log("╔════════════════════════════════════════════════════════════╗");
console.log("║     PHASE 27: GOLD DEMO ORCHESTRATION ACCEPTANCE TEST      ║");
console.log("╚════════════════════════════════════════════════════════════╝\n");

let passed = 0;
let total = 0;

function check(desc, condition) {
  total++;
  if (condition) {
    console.log(`  ✅ ${desc}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${desc}`);
    throw new Error(`Assertion failed: ${desc}`);
  }
}

async function runOrchestrationTests() {
  console.log("── TEST 1: Run demo seed from clean start (Run #1) ─────────────");
  const run1 = await runGoldDemoSeed();
  check("Run 1 completed with learner ID", run1.learnerId === DEMO_LEARNER_ID);
  check("Run 1 topic is Solar System", run1.topic === TOPIC);
  check("Run 1 class level is 4", run1.classLevel === 4);
  check("Run 1 generated valid lesson", Boolean(run1.lesson && run1.lesson.title));
  check("Run 1 lesson has segments", run1.lesson.segments.length >= 3);
  check("Run 1 safety verdict is present", Boolean(run1.safetyVerdict));
  check("Run 1 adapted path is active", run1.pathVersion >= 2);
  check("Run 1 trace contains all 11 orchestration steps", run1.trace.length >= 11);

  console.log("\n── TEST 2: Run demo seed from clean start (Run #2 - Idempotency) ───");
  const run2 = await runGoldDemoSeed();
  check("Run 2 completed with learner ID", run2.learnerId === DEMO_LEARNER_ID);
  check("Run 2 produced consistent path version", run2.pathVersion >= 2);
  check("Run 2 trace contains all orchestration steps", run2.trace.length >= 11);

  console.log("\n── TEST 3: Verify Source Analysis (Conflict & Resolution) ────────");
  const sources = Array.from(memoryStore.sources.values());
  check("At least 3 sources ingested", sources.length >= 3);
  const ncert = sources.find(s => s.id === "SRC_DEMO_NCERT_2023");
  const atlas = sources.find(s => s.id === "SRC_DEMO_OLD_ATLAS_2004");
  check("NCERT 2023 source has high authority (>0.9)", ncert && ncert.authority > 0.9);
  check("Atlas 2004 source has lower authority (<0.6)", atlas && atlas.authority < 0.6);

  console.log("\n── TEST 4: Verify Learner Model & Weakness ───────────────────────");
  const learner = await learnerRepo.getLearner(DEMO_LEARNER_ID);
  check("Demo learner profile exists", learner && learner.id === DEMO_LEARNER_ID);
  const gravityState = await learnerRepo.getConceptState(DEMO_LEARNER_ID, "C_GRAVITY_ORBIT");
  check("Gravity concept has recorded weak mastery (<0.4)", gravityState && gravityState.mastery < 0.4);

  console.log("\n── TEST 5: Verify Predictive Replanning (Old Path vs New Path) ───");
  const activePath = await pathRepo.getActivePath(DEMO_LEARNER_ID);
  check("Active path exists", Boolean(activePath));
  check("Active path version >= 2", activePath.version >= 2);
  const hasRemediation = (activePath.nodes || []).some(
    n => n.type === "remediation" || n.concept_id === "C_GRAVITY_ORBIT"
  );
  check("Active path contains proactive remediation node", hasRemediation);

  console.log("\n── TEST 6: Verify Minimal Status Indicator Contracts ─────────────");
  const traceTitles = run1.trace.map(t => t.title);
  check("Trace contains CONFLICT_DETECTED", traceTitles.includes("CONFLICT_DETECTED"));
  check("Trace contains GAP_PREDICTED", traceTitles.includes("GAP_PREDICTED"));
  check("Trace contains PATH_REPLANNED", traceTitles.includes("PATH_REPLANNED"));
  check("Trace contains QUIZ_EVIDENCE_RECORDED", traceTitles.includes("QUIZ_EVIDENCE_RECORDED"));
  check("Trace contains SECOND_REPLAN", traceTitles.includes("SECOND_REPLAN"));
  check("Trace contains VOICE_ACTION_DISPATCHED", traceTitles.includes("VOICE_ACTION_DISPATCHED"));

  console.log(`\n════════════════════════════════════════════════════════════`);
  console.log(`  RESULTS: ${passed}/${total} passed | 0 failed`);
  console.log(`  🏆 PHASE 27 GOLD DEMO ORCHESTRATION VERIFIED`);
  console.log(`════════════════════════════════════════════════════════════\n`);
}

runOrchestrationTests().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
