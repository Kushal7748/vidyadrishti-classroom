/**
 * Unified Test Runner for VidyaDrishti
 * Runs all automated unit, safety, security, accessibility, and regression suites
 * cleanly in deterministic offline mode (NODE_ENV=test, DISABLE_REMOTE_DB=true).
 */

"use strict";

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const TOOLS_DIR = __dirname;
const testFiles = fs
  .readdirSync(TOOLS_DIR)
  .filter((f) => f.startsWith("test_") && f.endsWith(".cjs"))
  .sort();

const MOCK_AI_TESTS = new Set([
  "test_knowledge_trust_agent.cjs",
  "test_replanning_loop_e2e.cjs",
  "test_learner_adaptation_agent.cjs",
  "test_voice_action_agent.cjs",
  "test_gold_demo_orchestration.cjs",
  "test_lesson_safety_p22.cjs",
]);

let passedSuites = 0;
const failedSuites = [];

console.log(`Running ${testFiles.length} VidyaDrishti test suites...\n`);

for (const file of testFiles) {
  const fullPath = path.join(TOOLS_DIR, file);
  const env = {
    ...process.env,
    NODE_ENV: "test",
    DISABLE_REMOTE_DB: "true",
    GEMINI_API_KEY: "",
  };
  if (MOCK_AI_TESTS.has(file)) {
    env.GEMMA_MOCK = "true";
    env.AGNES_MOCK = "true";
  }

  const res = spawnSync(process.execPath, [fullPath], { env, encoding: "utf8" });

  if (res.status === 0) {
    console.log(`✅ PASS  ${file}`);
    passedSuites++;
  } else {
    console.error(`❌ FAIL  ${file} (exit=${res.status})`);
    if (res.stdout) console.error(res.stdout.slice(-600));
    if (res.stderr) console.error(res.stderr.slice(-600));
    failedSuites.push(file);
  }
}

console.log(`\n════════════════════════════════════════════════════`);
console.log(`Suites Passed: ${passedSuites}/${testFiles.length}`);
if (failedSuites.length > 0) {
  console.error(`Failed Suites: ${failedSuites.join(", ")}`);
  process.exit(1);
}
console.log(`All test suites passed cleanly!`);
