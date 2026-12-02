/**
 * Phase 19 Test: Voice AI Action Agent
 * Tests all required cases:
 * 1. Successful educator command ("Show why this learner is struggling.")
 * 2. Successful learner command ("Explain it another way.")
 * 3. Low-confidence command (< 0.70 confidence rejection / clarification request)
 * 4. Unauthorized command (learner attempting educator action)
 * 5. Invalid argument (missing required parameter)
 * 6. Confirmation-required action (unconfirmed -> needs_confirmation, confirmed -> executed)
 * 7. STT failure handling
 * 8. TTS failure handling
 * 9. Auditable agent run trace persistence
 */
"use strict";

require("../proxy-server/node_modules/dotenv").config({ path: require("path").join(__dirname, "../proxy-server/.env") });

const assert = require("assert");
const { VoiceActionAgent } = require("../proxy-server/services/voiceActionAgent");
const { agentRunRepo } = require("../proxy-server/db");

async function runTests() {
  console.log("=== Testing Phase 19: Voice AI Action Agent ===\n");

  const agent = new VoiceActionAgent();
  const testLearnerId = `learner_voice_${Date.now()}`;

  // ── Test 1: Successful Educator Command ──────────────────────────────────
  console.log("1. Testing successful educator command ('Show why this learner is struggling.')...");
  const res1 = await agent.processVoiceCommand({
    transcript: "Show why this learner is struggling.",
    actor: "educator",
    learnerId: testLearnerId,
  });

  assert.strictEqual(res1.finalStatus, "executed", "Educator command should execute cleanly");
  assert(res1.decision, "Must produce structured decision");
  assert.strictEqual(res1.decision.intent, "SHOW_LEARNER_STRUGGLE");
  assert.strictEqual(res1.decision.tool, "getLearnerEvidence");
  assert(res1.ttsResponse, "Must yield a spoken TTS response");
  console.log(`✓ Educator command executed: "${res1.decision.intent}" → ${res1.decision.tool}`);
  console.log(`  Spoken response: "${res1.ttsResponse}"`);

  // ── Test 2: Successful Learner Command ───────────────────────────────────
  console.log("\n2. Testing successful learner command ('Explain it another way.')...");
  const res2 = await agent.processVoiceCommand({
    transcript: "Explain it another way.",
    actor: "learner",
    learnerId: testLearnerId,
  });

  assert.strictEqual(res2.finalStatus, "executed", "Learner command should execute cleanly");
  assert.strictEqual(res2.decision.intent, "REEXPLAIN_POINT");
  assert(res2.ttsResponse, "Must yield a child-friendly spoken TTS response");
  console.log(`✓ Learner command executed: "${res2.decision.intent}"`);
  console.log(`  Spoken response: "${res2.ttsResponse}"`);

  // ── Test 3: Low-Confidence Command Rejection ─────────────────────────────
  console.log("\n3. Testing low-confidence command (< 0.70 confidence rejection)...");
  const res3 = await agent.processVoiceCommand({
    transcript: "blah blah quantum teleportation fuzzy wuzzy",
    actor: "learner",
    learnerId: testLearnerId,
  });

  assert.strictEqual(res3.finalStatus, "low_confidence", "Status must be low_confidence");
  assert(res3.decision.confidence < 0.70, "Confidence must be below threshold");
  assert(res3.ttsResponse.includes("not quite sure") || res3.ttsResponse.includes("repeat"), "TTS should ask for clarification");
  console.log(`✓ Low confidence correctly flagged (${res3.decision.confidence * 100}%). TTS prompt: "${res3.ttsResponse}"`);

  // ── Test 4: Unauthorized Command (Learner calling Educator tool) ─────────
  console.log("\n4. Testing unauthorized command (learner attempting educator action)...");
  const res4 = await agent.processVoiceCommand({
    transcript: "Approve this source.",
    actor: "learner", // Learner cannot approve sources!
    learnerId: testLearnerId,
    context: { sourceId: "SRC_TEST" },
  });

  assert.strictEqual(res4.finalStatus, "unauthorized", "Must reject learner attempting educator action");
  assert.strictEqual(res4.decision.status, "unauthorized");
  assert(res4.ttsResponse.includes("teachers") || res4.ttsResponse.includes("permitted"), "TTS must inform unauthorized role");
  console.log(`✓ Unauthorized action rejected. TTS: "${res4.ttsResponse}"`);

  // ── Test 5: Invalid Arguments ────────────────────────────────────────────
  console.log("\n5. Testing invalid arguments (missing required parameters)...");
  const res5 = await agent.processVoiceCommand({
    transcript: "Approve this source.",
    actor: "educator",
    learnerId: testLearnerId,
    context: {}, // Missing sourceId!
  });

  assert.strictEqual(res5.finalStatus, "failed", "Command should fail validation when argument is missing");
  assert(res5.outcome.error.includes("Missing required source ID"), "Error should explain missing argument");
  console.log(`✓ Invalid argument correctly trapped: "${res5.outcome.error}"`);

  // ── Test 6: Confirmation-Required Action (Two-Step Verification) ─────────
  console.log("\n6. Testing confirmation-required action (consequential educator action)...");
  // Step 6a: Unconfirmed attempt
  const res6a = await agent.processVoiceCommand({
    transcript: "Lock this concept.",
    actor: "educator",
    learnerId: testLearnerId,
    context: { conceptId: "C_FRACTIONS" },
    confirmed: false,
  });

  assert.strictEqual(res6a.finalStatus, "needs_confirmation", "First call must request confirmation");
  assert(res6a.ttsResponse.includes("confirm"), "Spoken prompt must ask for confirmation");
  console.log(`✓ High-impact action paused for confirmation: "${res6a.ttsResponse}"`);

  // Step 6b: Confirmed attempt
  const res6b = await agent.processVoiceCommand({
    transcript: "Lock this concept.",
    actor: "educator",
    learnerId: testLearnerId,
    context: { conceptId: "C_FRACTIONS" },
    confirmed: true, // Explicitly confirmed!
  });

  assert.strictEqual(res6b.finalStatus, "executed", "Confirmed action must execute");
  assert.strictEqual(res6b.action.locked, true, "Concept must be locked");
  console.log(`✓ Confirmed action executed successfully: "${res6b.ttsResponse}"`);

  // ── Test 7: STT Failure ──────────────────────────────────────────────────
  console.log("\n7. Testing STT failure handling...");
  const res7 = await agent.processVoiceCommand({
    simulateSTTError: true,
    actor: "learner",
    learnerId: testLearnerId,
  });

  assert.strictEqual(res7.finalStatus, "failed", "STT error must yield failed status");
  assert(res7.outcome.error.includes("Speech-to-text conversion failed"), "Error must describe STT failure");
  assert(res7.ttsResponse.includes("hear you clearly"), "TTS must prompt learner to speak again");
  console.log(`✓ STT failure handled cleanly. TTS: "${res7.ttsResponse}"`);

  // ── Test 8: TTS Failure ──────────────────────────────────────────────────
  console.log("\n8. Testing TTS failure handling...");
  const res8 = await agent.processVoiceCommand({
    transcript: "Make this easier.",
    actor: "learner",
    learnerId: testLearnerId,
    simulateTTSError: true,
  });

  assert.strictEqual(res8.finalStatus, "failed", "TTS engine failure should be reported");
  assert(res8.outcome.error.includes("Text-to-speech audio synthesis engine failure"));
  assert.strictEqual(res8.outcome.executed, true, "Deterministic action was still safely executed");
  console.log(`✓ TTS failure handled gracefully without corrupting tool action`);

  // ── Test 9: Auditable Agent Run Trace Persistence ────────────────────────
  console.log("\n9. Verifying auditable voice agent run persistence...");
  const retrievedRun = await agentRunRepo.get(res1.id);
  assert(retrievedRun, "Voice agent run must be retrievable from repository");
  assert.strictEqual(retrievedRun.id, res1.id, "Saved run ID must match");
  assert(retrievedRun.toolCalls.length >= 1, "Must preserve tool call trace");
  console.log(`✓ Voice agent run trace persisted and retrieved: ${retrievedRun.id}`);

  console.log("\n✅ ALL 9/9 PHASE 19 VOICE AI AGENT TESTS PASSED! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err.message || err);
  process.exit(1);
});
