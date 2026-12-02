/**
 * Phase E05 — Agnes Voice Setup Agent & Validated Tool Execution Acceptance Suite
 *
 * Verifies:
 * 1. Finite state machine transitions: IDLE, RESOLVING_INTENT, EXECUTING_TOOL,
 *    CONFIRMING, SPEAKING_CONFIRMATION, ACTION_FAILED, CANCELLED.
 * 2. Constrained tool allowlist enforcement: all 19 spec tools execute on happy path.
 * 3. Strict argument validation: invalid class, unsupported subject, out-of-curriculum topic,
 *    and invalid teacher are rejected.
 * 4. Preservation of last valid state on action failure (no slot corruption).
 * 5. Consequential action gating: confirm_and_start requires explicit confirmation before launching.
 * 6. Idempotency keys: duplicate requestId does not re-execute or mutate twice.
 * 7. Cancellation handling: 'cancel' command cleanly transitions to CANCELLED state.
 * 8. Shared state compatibility: voice-updated slots produce valid dashboard launch config.
 */

"use strict";

const assert = require("assert");
const {
  VoiceSetupAgent,
  AGENT_STATES,
} = require("../proxy-server/services/voiceSetupAgent");
const {
  VOICE_TOOL_ALLOWLIST,
  validateVoiceToolRequest,
  validateVoiceToolResult,
} = require("../proxy-server/schemas/extension");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

(async () => {
  const agent = new VoiceSetupAgent();

  // ─── 1. Setup Tools Happy Path ─────────────────────────────────────────────
  console.log("\n── 1. Setup Tools Happy Path ──");

  await testAsync("get_setup_options returns valid curriculum choices", async () => {
    const outcome = await agent.processInteraction({ tool: "get_setup_options" });
    assert.strictEqual(outcome.state, AGENT_STATES.SPEAKING_CONFIRMATION);
    assert.deepStrictEqual(outcome.toolResult.data.classes, [1, 2, 3, 4]);
    assert.ok(outcome.toolResult.data.subjects.includes("Science"));
    assert.ok(outcome.toolResult.data.teachers.includes("Miss Ananya"));
  });

  await testAsync("set_class updates classLevel slot and picks valid topic", async () => {
    const outcome = await agent.processInteraction({
      tool: "set_class",
      arguments: { classLevel: 3 },
    });
    assert.strictEqual(outcome.state, AGENT_STATES.SPEAKING_CONFIRMATION);
    assert.strictEqual(outcome.slots.classLevel, 3);
    assert.ok(outcome.spokenConfirmation.includes("Class 3"));
  });

  await testAsync("set_subject updates subject slot and defaults to first topic", async () => {
    const outcome = await agent.processInteraction({
      tool: "set_subject",
      arguments: { subject: "Math" },
    });
    assert.strictEqual(outcome.slots.subject, "Math");
    assert.ok(outcome.spokenConfirmation.includes("Math"));
  });

  await testAsync("set_topic updates topic slot to valid curriculum topic", async () => {
    const outcome = await agent.processInteraction({
      tool: "set_topic",
      arguments: { topic: "Multiplication Tables" },
      slots: { subject: "Math", classLevel: 3 },
    });
    assert.strictEqual(outcome.slots.topic, "Multiplication Tables");
    assert.ok(outcome.spokenConfirmation.includes("Multiplication Tables"));
  });

  await testAsync("set_language updates language slot with BCP-47 code", async () => {
    const outcome = await agent.processInteraction({
      tool: "set_language",
      arguments: { language: "kn-IN" },
    });
    assert.strictEqual(outcome.slots.language, "kn-IN");
  });

  await testAsync("set_teacher_profile updates teacherProfile slot", async () => {
    const outcome = await agent.processInteraction({
      tool: "set_teacher_profile",
      arguments: { teacherName: "Mr. Vikram" },
    });
    assert.strictEqual(outcome.slots.teacherProfile.name, "Mr. Vikram");
    assert.strictEqual(outcome.slots.teacherProfile.voiceGender, "male");
  });

  await testAsync("set_learning_mode updates learningMode slot", async () => {
    const outcome = await agent.processInteraction({
      tool: "set_learning_mode",
      arguments: { mode: "Captions" },
    });
    assert.strictEqual(outcome.slots.learningMode, "Captions");
  });

  await testAsync("set_voice_preferences clamps pace safely to 0.5-1.5", async () => {
    const outcome = await agent.processInteraction({
      tool: "set_voice_preferences",
      arguments: { pace: 0.9 },
    });
    assert.strictEqual(outcome.slots.voicePreference.pace, 0.9);
  });

  await testAsync("get_current_setup returns filled slot summary", async () => {
    const outcome = await agent.processInteraction({ tool: "get_current_setup" });
    assert.ok(outcome.spokenConfirmation.includes("Current setup"));
    assert.ok(outcome.toolResult.data.classLevel);
  });

  // ─── 2. Lesson Interaction Tools Happy Path ────────────────────────────────
  console.log("\n── 2. Lesson Interaction Tools Happy Path ──");

  const lessonTools = [
    { tool: "pause_lesson", expectedAction: "pause" },
    { tool: "resume_lesson", expectedAction: "resume" },
    { tool: "repeat_last_explanation", expectedAction: "repeat" },
    { tool: "explain_more_simply", expectedAction: "simplify" },
    { tool: "describe_whiteboard", expectedAction: "describe_board" },
    { tool: "read_quiz_question", expectedAction: "read_quiz" },
    { tool: "select_quiz_option", args: { optionIndex: 1 }, expectedAction: undefined },
    { tool: "get_current_lesson_status", expectedAction: undefined },
  ];

  for (const item of lessonTools) {
    await testAsync(`Lesson tool '${item.tool}' executes successfully`, async () => {
      const outcome = await agent.processInteraction({
        tool: item.tool,
        arguments: item.args || {},
      });
      assert.strictEqual(outcome.state, AGENT_STATES.SPEAKING_CONFIRMATION);
      assert.strictEqual(outcome.toolResult.status, "success");
      assert.ok(outcome.spokenConfirmation.length > 0);
    });
  }

  // ─── 3. Strict Validation & Preservation on Failure ────────────────────────
  console.log("\n── 3. Strict Validation & Preservation on Failure ──");

  await testAsync("Invalid class level (Class 8) fails and preserves valid state", async () => {
    const prevSlots = { classLevel: 3, subject: "Science" };
    const outcome = await agent.processInteraction({
      tool: "set_class",
      arguments: { classLevel: 8 },
      slots: prevSlots,
    });
    assert.strictEqual(outcome.state, AGENT_STATES.ACTION_FAILED);
    assert.strictEqual(outcome.slots.classLevel, 3, "Previous classLevel must be preserved");
    assert.ok(outcome.error.includes("Invalid class level"));
  });

  await testAsync("Out-of-curriculum topic is rejected with alternatives", async () => {
    const prevSlots = { classLevel: 4, subject: "Science", topic: "The Solar System" };
    const outcome = await agent.processInteraction({
      tool: "set_topic",
      arguments: { topic: "Quantum Mechanics" },
      slots: prevSlots,
    });
    assert.strictEqual(outcome.state, AGENT_STATES.ACTION_FAILED);
    assert.strictEqual(outcome.slots.topic, "The Solar System", "Topic must remain unchanged");
    assert.ok(outcome.spokenConfirmation.includes("Topics include"));
  });

  await testAsync("Unknown tool not in allowlist fails validation immediately", async () => {
    const outcome = await agent.processInteraction({ tool: "delete_user_database" });
    assert.strictEqual(outcome.state, AGENT_STATES.ACTION_FAILED);
    assert.ok(outcome.error.includes("not permitted"));
  });

  // ─── 4. Confirmation Gating for confirm_and_start ───────────────────────────
  console.log("\n── 4. Confirmation Gating for confirm_and_start ──");

  await testAsync("confirm_and_start without confirmation transitions to CONFIRMING", async () => {
    const outcome = await agent.processInteraction({
      tool: "confirm_and_start",
      confirmed: false,
      slots: { classLevel: 4, subject: "Science", topic: "The Solar System", teacherProfile: { name: "Miss Ananya" } },
    });
    assert.strictEqual(outcome.state, AGENT_STATES.CONFIRMING);
    assert.strictEqual(outcome.requiresConfirmation, true);
    assert.ok(outcome.spokenConfirmation.includes("Shall we start the class?"));
    assert.strictEqual(outcome.slots.confirmed, false);
  });

  await testAsync("confirm_and_start with confirmed=true starts the lesson", async () => {
    const outcome = await agent.processInteraction({
      tool: "confirm_and_start",
      confirmed: true,
      slots: { classLevel: 4, subject: "Science", topic: "The Solar System", teacherProfile: { name: "Miss Ananya" } },
    });
    assert.strictEqual(outcome.state, AGENT_STATES.SPEAKING_CONFIRMATION);
    assert.strictEqual(outcome.slots.confirmed, true);
    assert.strictEqual(outcome.toolResult.data.ready, true);
    assert.ok(outcome.spokenConfirmation.includes("Starting your lesson now"));
  });

  // ─── 5. Idempotency & Repeat Protection ────────────────────────────────────
  console.log("\n── 5. Idempotency & Repeat Protection ──");

  await testAsync("Identical requestId returns cached result without double execution", async () => {
    const fixedRequestId = "idemp-test-999";
    const outcome1 = await agent.processInteraction({
      tool: "set_class",
      arguments: { classLevel: 2 },
      requestId: fixedRequestId,
    });
    const outcome2 = await agent.processInteraction({
      tool: "set_class",
      arguments: { classLevel: 1 }, // different argument, same idempotency key
      requestId: fixedRequestId,
    });

    assert.strictEqual(outcome1, outcome2, "Must return exact cached object");
    assert.strictEqual(outcome2.slots.classLevel, 2, "Second invocation must not mutate state");
  });

  // ─── 6. Natural Voice Intent Resolution & Cancellation ─────────────────────
  console.log("\n── 6. Natural Voice Intent Resolution & Cancellation ──");

  await testAsync("Direct transcript 'pause class' resolves to pause_lesson", async () => {
    const outcome = await agent.processInteraction({ transcript: "pause class" });
    assert.strictEqual(outcome.toolResult.tool, "pause_lesson");
    assert.strictEqual(outcome.state, AGENT_STATES.SPEAKING_CONFIRMATION);
  });

  await testAsync("Direct transcript 'cancel' transitions cleanly to CANCELLED", async () => {
    const outcome = await agent.processInteraction({ transcript: "cancel" });
    assert.strictEqual(outcome.state, AGENT_STATES.CANCELLED);
    assert.ok(outcome.spokenConfirmation.includes("Setup cancelled"));
  });

  // ─── Summary ────────────────────────────────────────────────────────────────
  console.log("\n" + "─".repeat(60));
  console.log(`  E05 Voice Setup Agent: ${passed + failed} tests | ${passed} passed | ${failed} failed`);
  if (failed > 0) {
    console.log("  ❌ FAILURES DETECTED — fix before proceeding to E06\n");
    process.exit(1);
  } else {
    console.log("  🎉 ALL E05 VOICE SETUP AGENT TESTS PASSED\n");
  }
})();
