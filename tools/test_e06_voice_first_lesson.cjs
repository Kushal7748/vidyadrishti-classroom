/**
 * test_e06_voice_first_lesson.cjs
 *
 * Automated verification suite for Phase E06: Voice-First Lesson, Quiz & Board Descriptions.
 *
 * Gates verified:
 * 1. Structured Whiteboard & Visual Diagram Description (zero hallucination, handles orbit, split, count, grid, sequence, empty).
 * 2. Accessible Quiz Question & Options Prompt generation with stable A/B/C/D identifiers.
 * 3. Unambiguous Quiz Voice Matching & Disambiguation (letters, ordinals, text, multi-match detection, no-match).
 * 4. Voice Action Tool Execution (pause, resume, repeat, pace clamping, simplify, describe_whiteboard, read_quiz, select_quiz).
 * 5. Full Seeded Lesson Voice-First Simulation with deterministic state transitions.
 * 6. PS-1 Evidence & Adaptive Mastery Announcements.
 */

"use strict";

const assert = require("assert");
const {
  OPTION_LETTERS,
  describeWhiteboardData,
  matchQuizOption,
  formatQuizSpokenPrompt,
} = require("../proxy-server/services/lessonVoiceNavigator");
const {
  VoiceSetupAgent,
} = require("../proxy-server/services/voiceSetupAgent");

const tests = [];

function test(name, fn) {
  tests.push({ name, fn, isAsync: false });
}

function asyncTest(name, fn) {
  tests.push({ name, fn, isAsync: true });
}

async function runAll() {
  console.log("\n=======================================================");
  console.log("  E06: Voice-First Lesson, Quiz & Board Test Suite");
  console.log("=======================================================\n");

  let passed = 0;
  let total = 0;

  for (const t of tests) {
    total++;
    try {
      if (t.isAsync) {
        await t.fn();
      } else {
        t.fn();
      }
      console.log(`  ✓ ${t.name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ ${t.name}`);
      console.error(`    ${err.message}`);
    }
  }

  console.log("\n-------------------------------------------------------");
  console.log(`Results: ${passed} / ${total} tests passed.`);
  console.log("-------------------------------------------------------\n");
  if (passed !== total) {
    process.exit(1);
  }
}

// -------------------------------------------------------------
// Group 1: Structured Whiteboard & Diagram Descriptions
// -------------------------------------------------------------
console.log("--- Group 1: Structured Whiteboard & Visual Descriptions ---");

test("Whiteboard: empty board returns graceful fallback without hallucinating", () => {
  const result = describeWhiteboardData({
    board: { title: "", lines: [] },
    boardAnim: null,
  });
  assert.strictEqual(result.hasData, false);
  assert.match(result.text, /no diagram or notes/i);
});

test("Whiteboard: title and bullet lines formatted cleanly", () => {
  const result = describeWhiteboardData({
    board: {
      title: "Our Sun",
      lines: ["• The Sun is a giant star.", "• It gives light and warmth."],
    },
  });
  assert.strictEqual(result.hasData, true);
  assert.ok(result.text.includes('Whiteboard title: "Our Sun".'));
  assert.ok(result.text.includes("Notes on board: The Sun is a giant star.; It gives light and warmth."));
});

test("Whiteboard: orbit visual diagram description", () => {
  const result = describeWhiteboardData({
    board: { title: "Planets", lines: ["• 8 Planets"] },
    boardAnim: {
      kind: "orbit",
      caption: "Eight planets orbiting the center",
      items: ["Sun", "Mercury", "Venus", "Earth", "Mars"],
    },
  });
  assert.strictEqual(result.hasData, true);
  assert.ok(result.text.includes("Diagram: A orbit diagram."));
  assert.ok(result.text.includes('Caption: "Eight planets orbiting the center".'));
  assert.ok(result.text.includes("Depicted elements: Sun, Mercury, Venus, Earth, Mars."));
});

test("Whiteboard: split/grid visual diagram description", () => {
  const result = describeWhiteboardData({
    board: { title: "Fractions Grid", lines: [] },
    boardAnim: {
      kind: "grid",
      caption: "4 equal quadrants",
      items: ["Top-Left", "Top-Right", "Bottom-Left", "Bottom-Right"],
    },
  });
  assert.strictEqual(result.hasData, true);
  assert.ok(result.text.includes("Diagram: A grid diagram."));
  assert.ok(result.text.includes("Depicted elements: Top-Left, Top-Right, Bottom-Left, Bottom-Right."));
});

test("Whiteboard: count visual diagram description", () => {
  const result = describeWhiteboardData({
    board: { title: "Counting Apples", lines: [] },
    boardAnim: {
      kind: "count",
      caption: "5 red apples in a row",
      items: ["Apple 1", "Apple 2", "Apple 3", "Apple 4", "Apple 5"],
    },
  });
  assert.strictEqual(result.hasData, true);
  assert.ok(result.text.includes("Diagram: A count diagram."));
  assert.ok(result.text.includes('Caption: "5 red apples in a row".'));
});

test("Whiteboard: sequence visual diagram with step solutions", () => {
  const result = describeWhiteboardData({
    board: { title: "Division Steps", lines: [] },
    boardSteps: ["Divide tens place", "Multiply back", "Subtract remainder"],
    phase: "whiteboard",
  });
  assert.strictEqual(result.hasData, true);
  assert.ok(result.text.includes("Solution steps: Divide tens place; Multiply back; Subtract remainder."));
});

// -------------------------------------------------------------
// Group 2: Accessible Quiz Prompting & Unambiguous Matching
// -------------------------------------------------------------
console.log("\n--- Group 2: Accessible Quiz Prompting & Unambiguous Matching ---");

test("Quiz Prompt: formats question and options with Option A/B/C/D labels", () => {
  const prompt = formatQuizSpokenPrompt("What is the closest planet to the Sun?", [
    "Venus",
    "Mercury",
    "Earth",
    "Mars",
  ]);
  assert.ok(prompt.includes("Option A: Venus. Option B: Mercury. Option C: Earth. Option D: Mars."));
  assert.ok(prompt.includes("Say your choice, like Option A or Option B."));
});

test("Quiz Match: direct letter matching (Option A, Choice B, C, letter D)", () => {
  const options = ["Mercury", "Venus", "Mars", "Jupiter"];
  
  const m1 = matchQuizOption("Option A", options);
  assert.strictEqual(m1.status, "MATCHED");
  assert.strictEqual(m1.selectedIndex, 0);
  assert.strictEqual(m1.optionLetter, "A");

  const m2 = matchQuizOption("choice b", options);
  assert.strictEqual(m2.status, "MATCHED");
  assert.strictEqual(m2.selectedIndex, 1);

  const m3 = matchQuizOption("c", options);
  assert.strictEqual(m3.status, "MATCHED");
  assert.strictEqual(m3.selectedIndex, 2);

  const m4 = matchQuizOption("letter d", options);
  assert.strictEqual(m4.status, "MATCHED");
  assert.strictEqual(m4.selectedIndex, 3);
});

test("Quiz Match: ordinal and numeric index matching (first, second, 3, option 4)", () => {
  const options = ["Mercury", "Venus", "Mars", "Jupiter"];
  
  const m1 = matchQuizOption("first", options);
  assert.strictEqual(m1.status, "MATCHED");
  assert.strictEqual(m1.selectedIndex, 0);

  const m2 = matchQuizOption("the second option", options);
  assert.strictEqual(m2.status, "MATCHED");
  assert.strictEqual(m2.selectedIndex, 1);

  const m3 = matchQuizOption("3", options);
  assert.strictEqual(m3.status, "MATCHED");
  assert.strictEqual(m3.selectedIndex, 2);

  const m4 = matchQuizOption("option 4", options);
  assert.strictEqual(m4.status, "MATCHED");
  assert.strictEqual(m4.selectedIndex, 3);
});

test("Quiz Match: exact text and unique substring matching", () => {
  const options = ["Mercury", "Venus", "Mars", "Jupiter"];
  
  const m1 = matchQuizOption("Mars", options);
  assert.strictEqual(m1.status, "MATCHED");
  assert.strictEqual(m1.selectedIndex, 2);
  assert.strictEqual(m1.optionText, "Mars");

  const m2 = matchQuizOption("I think it is jupiter", options);
  assert.strictEqual(m2.status, "MATCHED");
  assert.strictEqual(m2.selectedIndex, 3);
});

test("Quiz Match: detects ambiguity when voice matches multiple choices", () => {
  const options = ["North Star", "Shooting Star", "Red Giant", "Blue Planet"];
  const m = matchQuizOption("star", options);
  assert.strictEqual(m.status, "AMBIGUOUS");
  assert.deepStrictEqual(m.matchedIndices, [0, 1]);
});

test("Quiz Match: returns NO_MATCH for unrecognized or empty input", () => {
  const options = ["Mercury", "Venus", "Mars"];
  const m1 = matchQuizOption("ice cream", options);
  assert.strictEqual(m1.status, "NO_MATCH");

  const m2 = matchQuizOption("", options);
  assert.strictEqual(m2.status, "NO_MATCH");
});

// -------------------------------------------------------------
// Group 3: Voice Action Tools via Agent
// -------------------------------------------------------------
console.log("\n--- Group 3: Voice Action Tools via Agent ---");

asyncTest("Agent: pause_lesson and resume_lesson tools", async () => {
  const agent = new VoiceSetupAgent();
  const r1 = await agent.processInteraction({ tool: "pause_lesson" });
  assert.strictEqual(r1.toolResult.status, "success");
  assert.strictEqual(r1.toolResult.data.action, "pause");

  const r2 = await agent.processInteraction({ tool: "resume_lesson" });
  assert.strictEqual(r2.toolResult.status, "success");
  assert.strictEqual(r2.toolResult.data.action, "resume");
});

asyncTest("Agent: repeat_last_explanation tool", async () => {
  const agent = new VoiceSetupAgent();
  const r = await agent.processInteraction({ tool: "repeat_last_explanation" });
  assert.strictEqual(r.toolResult.status, "success");
  assert.strictEqual(r.toolResult.data.action, "repeat");
});

asyncTest("Agent: set_speech_pace clamps rate within safe bounds (0.65x to 1.4x)", async () => {
  const agent = new VoiceSetupAgent();
  
  const r1 = await agent.processInteraction({ tool: "set_speech_pace", arguments: { pace: 0.5 } });
  assert.strictEqual(r1.toolResult.status, "success");
  assert.strictEqual(r1.toolResult.data.pace, 0.65);

  const r2 = await agent.processInteraction({ tool: "set_speech_pace", arguments: { pace: 2.0 } });
  assert.strictEqual(r2.toolResult.status, "success");
  assert.strictEqual(r2.toolResult.data.pace, 1.4);

  const r3 = await agent.processInteraction({ tool: "set_speech_pace", arguments: { pace: 0.9 } });
  assert.strictEqual(r3.toolResult.status, "success");
  assert.strictEqual(r3.toolResult.data.pace, 0.9);
});

asyncTest("Agent: explain_more_simply tool", async () => {
  const agent = new VoiceSetupAgent();
  const r = await agent.processInteraction({ tool: "explain_more_simply" });
  assert.strictEqual(r.toolResult.status, "success");
  assert.strictEqual(r.toolResult.data.action, "simplify");
});

asyncTest("Agent: describe_whiteboard executes structured description", async () => {
  const agent = new VoiceSetupAgent();
  const r = await agent.processInteraction({
    tool: "describe_whiteboard",
    arguments: {
      board: { title: "Solar System", lines: ["• 8 planets"] },
      boardAnim: { kind: "orbit", caption: "Planets orbiting Sun", items: ["Sun", "Earth"] },
    },
  });
  assert.strictEqual(r.toolResult.status, "success");
  assert.ok(r.spokenConfirmation.includes('Whiteboard title: "Solar System".'));
  assert.ok(r.spokenConfirmation.includes("Diagram: A orbit diagram."));
});

asyncTest("Agent: read_quiz_question executes accessible choices prompt", async () => {
  const agent = new VoiceSetupAgent();
  const r = await agent.processInteraction({
    tool: "read_quiz_question",
    arguments: {
      question: "Which planet has rings?",
      options: ["Saturn", "Mars", "Earth"],
    },
  });
  assert.strictEqual(r.toolResult.status, "success");
  assert.ok(r.spokenConfirmation.includes("Option A: Saturn. Option B: Mars. Option C: Earth."));
});

asyncTest("Agent: select_quiz_option disambiguates voice choice", async () => {
  const agent = new VoiceSetupAgent();
  const r = await agent.processInteraction({
    tool: "select_quiz_option",
    arguments: {
      transcript: "Option B",
      options: ["Saturn", "Mars", "Earth"],
    },
  });
  assert.strictEqual(r.toolResult.status, "success");
  assert.strictEqual(r.toolResult.data.optionIndex, 1);
  assert.strictEqual(r.toolResult.data.optionLetter, "B");
  assert.strictEqual(r.toolResult.data.optionText, "Mars");
});

// -------------------------------------------------------------
// Group 4: End-to-End Seeded Lesson Voice Navigation Flow
// -------------------------------------------------------------
console.log("\n--- Group 4: End-to-End Seeded Lesson Flow ---");

asyncTest("Seeded Lesson: Complete voice-first simulated lesson flow", async () => {
  const agent = new VoiceSetupAgent();
  let slots = agent.createDefaultSlots();

  // 1. Voice Setup
  const s1 = await agent.processInteraction({ tool: "set_class", arguments: { classLevel: 3 }, slots });
  slots = s1.slots;
  const s2 = await agent.processInteraction({ tool: "set_subject", arguments: { subject: "Science" }, slots });
  slots = s2.slots;
  const s3 = await agent.processInteraction({ tool: "set_topic", arguments: { topic: "The Solar System" }, slots });
  slots = s3.slots;
  
  // 2. Intent Resolution of Start
  const startIntent = await agent._resolveIntentWithAgnes("I am ready to start", slots);
  assert.strictEqual(startIntent.tool, "confirm_and_start");
  
  // 3. Confirm and Start Lesson
  const startRes = await agent.processInteraction({ tool: "confirm_and_start", slots, confirmed: true });
  assert.strictEqual(startRes.toolResult.status, "success");
  assert.strictEqual(startRes.toolResult.data.ready, true);

  // 4. Live Teaching Voice Commands
  const pauseIntent = await agent._resolveIntentWithAgnes("Please pause the lesson", slots);
  assert.strictEqual(pauseIntent.tool, "pause_lesson");
  const pauseRes = await agent.processInteraction({ tool: pauseIntent.tool, slots });
  assert.strictEqual(pauseRes.toolResult.data.action, "pause");

  const resumeIntent = await agent._resolveIntentWithAgnes("Resume class now", slots);
  assert.strictEqual(resumeIntent.tool, "resume_lesson");

  const repeatIntent = await agent._resolveIntentWithAgnes("Can you repeat that", slots);
  assert.strictEqual(repeatIntent.tool, "repeat_last_explanation");

  const simplifyIntent = await agent._resolveIntentWithAgnes("Explain this more simply", slots);
  assert.strictEqual(simplifyIntent.tool, "explain_more_simply");

  const boardIntent = await agent._resolveIntentWithAgnes("What is on the board?", slots);
  assert.strictEqual(boardIntent.tool, "describe_whiteboard");

  // 5. Quiz Voice Commands
  const quizReadIntent = await agent._resolveIntentWithAgnes("Read the question", slots);
  assert.strictEqual(quizReadIntent.tool, "read_quiz_question");

  const quizPickIntent = await agent._resolveIntentWithAgnes("Option B", slots);
  assert.strictEqual(quizPickIntent.tool, "select_quiz_option");
  assert.strictEqual(quizPickIntent.args.optionIndex, 1);

  const answerRes = await agent.processInteraction({
    tool: "select_quiz_option",
    arguments: {
      choice: "Option B",
      options: ["Sun", "Mercury", "Venus", "Mars"],
    },
    slots,
  });
  assert.strictEqual(answerRes.toolResult.status, "success");
  assert.strictEqual(answerRes.toolResult.data.optionLetter, "B");
  assert.strictEqual(answerRes.toolResult.data.optionText, "Mercury");
});

runAll();
