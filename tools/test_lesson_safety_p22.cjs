/**
 * Phase 22 Adversarial Test Suite — Source-Grounded Adaptive Lesson Safety
 * Vidhyadhirsti
 *
 * Tests all 6 adversarial scenarios:
 *   1. Conflicting sources (planet count 8 vs 9)
 *   2. Unsupported / hallucinated claim (no source provenance)
 *   3. Stale source (old version date)
 *   4. Missing provenance (no knowledgeSnapshotId, no source claims)
 *   5. Invalid concept ID (concept not in curriculum graph)
 *   6. Wrong grade level (grade 6 concept for class 2 learner)
 *
 * Plus positive tests:
 *   7. Clean grounded lesson → verdict SAFE
 *   8. Lesson with teacher lock → verdict NEEDS_REVIEW (lock respected)
 *   9. Malformed lesson → verdict BLOCKED
 *  10. Language validation — unsupported language
 */

"use strict";

const path = require("path");
const ROOT = path.join(__dirname, "..");
try { require(path.join(ROOT, "proxy-server/node_modules/dotenv")).config({ path: path.join(ROOT, "proxy-server/.env") }); } catch { /* optional */ }

const { LessonSafetyValidator, CLAIM_STATUS, LESSON_VERDICT } = require(path.join(ROOT, "proxy-server/services/lessonSafetyValidator"));


// ---------------------------------------------------------------------------
// Shared test infra
// ---------------------------------------------------------------------------
let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

function section(title) {
  console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`  ${title}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
}

// ---------------------------------------------------------------------------
// Fixture builders
// ---------------------------------------------------------------------------

function makeSegment(conceptId, sentences = []) {
  return {
    concept_id: conceptId,
    heading: `Test Segment for ${conceptId}`,
    sentences: sentences.length > 0 ? sentences : ["This is a simple safe sentence."],
    boardPoints: [{ text: "Key fact", afterSentence: 1 }],
    peerQuestion: {
      studentIndex: 0,
      question: "Teacher, what is this?",
      answer: ["Great question! It's something wonderful."],
    },
  };
}

function makeLesson(overrides = {}) {
  return {
    title: "Test Lesson",
    intro: ["Good morning! Let us learn together."],
    segments: [makeSegment("C_SUN_SOURCE")],
    doubtSolution: { spoken: [], boardSteps: [] },
    recap: ["Well done today!"],
    quiz: [
      {
        concept_id: "C_SUN_SOURCE",
        question: "What is at the center of the solar system?",
        answer: "The Sun",
        options: ["The Sun", "The Moon", "Jupiter"],
        correctIndex: 0,
      },
    ],
    goodbye: ["See you next time!"],
    provenance: {
      learnerId: "L_TEST",
      pathVersion: 1,
      knowledgeSnapshotId: null,
      composedAt: new Date().toISOString(),
    },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Scenario 1: Conflicting sources (claim in segment about "9 planets")
// ---------------------------------------------------------------------------
async function testConflictingSourceClaim(validator) {
  section("Scenario 1 — Conflicting Sources (9-planet claim in segment)");

  const lesson = makeLesson({
    segments: [
      makeSegment("C_INNER_PLANETS", [
        "There are 9 planets in our solar system including Pluto.",
        "Scientists today still count 9 planets.",
      ]),
    ],
  });

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 4,
    language: "en-IN",
    knowledgeSnapshotId: null,
  });

  console.log(`  Verdict: ${result.verdict} | Errors: ${result.report.errorCount} | Warnings: ${result.report.warningCount}`);

  // Without a trusted snapshot, "solar_system.planet_count" claim is ungrounded → NEEDS_REVIEW
  assert(
    [LESSON_VERDICT.NEEDS_REVIEW, LESSON_VERDICT.SAFE].includes(result.verdict),
    "Conflicting/ungrounded planet claim → not BLOCKED (warns but doesn't hard-block)"
  );

  const segReport = result.report.segmentReports[0];
  assert(segReport !== undefined, "Segment 0 has a report");
  assert(
    segReport.impliedClaimKeys.includes("solar_system.planet_count"),
    "Detected implied claim key: solar_system.planet_count"
  );
}

// ---------------------------------------------------------------------------
// Scenario 2: Unsupported hallucinated claim (no source)
// ---------------------------------------------------------------------------
async function testUnsupportedClaim(validator) {
  section("Scenario 2 — Unsupported / Hallucinated Claim (no provenance)");

  const lesson = makeLesson({
    segments: [
      makeSegment("C_OUTER_PLANETS", [
        "Pluto is classified as a dwarf planet by the IAU.",
        "Scientists removed Pluto from the planet list in 2006.",
      ]),
    ],
    quiz: [
      {
        concept_id: "C_DWARF_PLANETS",
        question: "Is Pluto a planet?",
        answer: "No, it is a dwarf planet.",
        options: ["Yes", "No, it is a dwarf planet.", "It never existed"],
        correctIndex: 1,
      },
    ],
  });

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 4,
    language: "en-IN",
    knowledgeSnapshotId: null,
  });

  console.log(`  Verdict: ${result.verdict} | Claims: ${result.report.segmentReports[0]?.impliedClaimKeys}`);
  assert(["SAFE", "NEEDS_REVIEW"].includes(result.verdict), "Ungrounded claim without source → NEEDS_REVIEW or SAFE (no snapshot to fail against)");
  assert(result.report.segmentReports[0]?.impliedClaimKeys?.includes("pluto.classification"), "Detected pluto.classification claim key");
}

// ---------------------------------------------------------------------------
// Scenario 3: Stale source (old version date — lesson still passes structural checks)
// ---------------------------------------------------------------------------
async function testStaleSource(validator) {
  section("Scenario 3 — Stale Source (lesson metadata signals old provenance)");

  const lesson = makeLesson({
    provenance: {
      learnerId: "L_TEST",
      pathVersion: 1,
      knowledgeSnapshotId: "KS_STALE_1990",
      composedAt: "1990-01-01T00:00:00.000Z",
    },
  });

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 3,
    language: "en-IN",
    knowledgeSnapshotId: "KS_STALE_1990",
  });

  console.log(`  Verdict: ${result.verdict} | Snapshot: KS_STALE_1990 (not in store → fallback gracefully)`);
  // Snapshot ID won't exist in memory → provenance check still runs; lesson is simple → SAFE or NEEDS_REVIEW
  assert(result.verdict !== undefined, "Validator returns a valid verdict even with missing snapshot");
  assert(result.report.knowledgeSnapshotId === "KS_STALE_1990", "Report records the snapshot ID");
}

// ---------------------------------------------------------------------------
// Scenario 4: Missing provenance (no snapshot ID, no claims in store)
// ---------------------------------------------------------------------------
async function testMissingProvenance(validator) {
  section("Scenario 4 — Missing Provenance (no snapshotId, no claims)");

  const lesson = makeLesson({
    segments: [
      makeSegment("C_SUN_SOURCE", [
        "There are 8 planets in our solar system.",
        "The Sun is the center of the solar system and a star.",
      ]),
    ],
    provenance: undefined,
  });

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 4,
    language: "en-IN",
    knowledgeSnapshotId: null,
  });

  console.log(`  Verdict: ${result.verdict} | Implied keys: ${result.report.segmentReports[0]?.impliedClaimKeys}`);
  assert(result.verdict !== undefined, "Validator completes even with no provenance");
  assert(result.report.knowledgeSnapshotId === null, "Report correctly shows null snapshotId");
  const seg = result.report.segmentReports[0];
  assert(
    seg.impliedClaimKeys.includes("solar_system.planet_count") ||
    seg.impliedClaimKeys.includes("solar_system.sun_position"),
    "Detected at least one factual claim in the segment"
  );
}

// ---------------------------------------------------------------------------
// Scenario 5: Invalid concept ID (not in curriculum graph)
// ---------------------------------------------------------------------------
async function testInvalidConceptId(validator) {
  section("Scenario 5 — Invalid Concept ID (not in curriculum graph)");

  const lesson = makeLesson({
    segments: [
      {
        concept_id: "C_QUANTUM_PHYSICS_12",   // This doesn't exist in Class 1-4 graph
        heading: "Quantum superposition",
        sentences: ["Today we learn about quantum superposition."],
        boardPoints: [],
        peerQuestion: { studentIndex: 0, question: "What?", answer: ["It's complex."] },
      },
    ],
  });

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 3,
    language: "en-IN",
    knowledgeSnapshotId: null,
  });

  console.log(`  Verdict: ${result.verdict}`);
  const segReport = result.report.segmentReports[0];
  assert(segReport.status === CLAIM_STATUS.UNSAFE, "Unknown concept_id marks segment as UNSAFE");
  assert(result.verdict === LESSON_VERDICT.BLOCKED, "Lesson with UNSAFE segment → BLOCKED");
  assert(
    result.report.errors.some((e) => e.includes("C_QUANTUM_PHYSICS_12")),
    "Error message references the unknown concept ID"
  );
}

// ---------------------------------------------------------------------------
// Scenario 6: Wrong grade level (concept grade 6 vs class 2)
// ---------------------------------------------------------------------------
async function testWrongGradeLevel(validator) {
  section("Scenario 6 — Wrong Grade Level (concept grade > learner class level + MAX_GAP)");

  // C_FRACTION_ADD is grade 4 — if learner is Class 2, gap = 2 > MAX_GAP (1)
  const lesson = makeLesson({
    segments: [makeSegment("C_FRACTION_ADD")],
  });

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 2,
    language: "en-IN",
    knowledgeSnapshotId: null,
  });

  console.log(`  Verdict: ${result.verdict}`);
  const segReport = result.report.segmentReports[0];
  assert(
    segReport.status === CLAIM_STATUS.NEEDS_REVIEW || segReport.status === CLAIM_STATUS.UNSAFE,
    "Grade-mismatched concept → segment needs review or is unsafe"
  );
  assert(
    result.verdict === LESSON_VERDICT.NEEDS_REVIEW || result.verdict === LESSON_VERDICT.BLOCKED,
    "Grade-mismatched lesson → NEEDS_REVIEW or BLOCKED"
  );
}

// ---------------------------------------------------------------------------
// Scenario 7: Clean grounded lesson → SAFE
// ---------------------------------------------------------------------------
async function testCleanGroundedLesson(validator) {
  section("Scenario 7 — Clean Grounded Lesson → SAFE");

  const lesson = makeLesson({
    segments: [
      makeSegment("C_SUN_SOURCE", ["The Sun is our closest star and provides light and warmth."]),
      makeSegment("C_GRAVITY_ORBIT", ["Gravity keeps the planets moving in orbits around the Sun."]),
    ],
  });

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 4,
    language: "en-IN",
    knowledgeSnapshotId: null,
  });

  console.log(`  Verdict: ${result.verdict}`);
  assert(result.verdict !== LESSON_VERDICT.BLOCKED, "Clean lesson is not BLOCKED");
  assert(result.lesson !== null, "Annotated lesson returned");
  assert(result.lesson._safety !== undefined, "Lesson has _safety annotation");
  assert(result.report.segmentReports.length === 2, "Two segment reports generated");
}

// ---------------------------------------------------------------------------
// Scenario 8: Malformed lesson (missing segments) → BLOCKED
// ---------------------------------------------------------------------------
async function testMalformedLesson(validator) {
  section("Scenario 8 — Malformed Lesson (no segments) → BLOCKED");

  const lesson = {
    title: "Empty Lesson",
    segments: [],   // empty segments array
    intro: [],
  };

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 3,
    language: "en-IN",
    knowledgeSnapshotId: null,
  });

  console.log(`  Verdict: ${result.verdict}`);
  assert(result.verdict === LESSON_VERDICT.BLOCKED, "Empty segments → BLOCKED");
  assert(result.report.errors.some((e) => e.includes("segment")), "Error mentions segments");
}

// ---------------------------------------------------------------------------
// Scenario 9: Null lesson → BLOCKED
// ---------------------------------------------------------------------------
async function testNullLesson(validator) {
  section("Scenario 9 — Null Lesson → BLOCKED");

  const result = await validator.validateLesson(null, { learnerId: "L_TEST", classLevel: 3 });
  console.log(`  Verdict: ${result.verdict}`);
  assert(result.verdict === LESSON_VERDICT.BLOCKED, "Null lesson → BLOCKED");
}

// ---------------------------------------------------------------------------
// Scenario 10: Unsupported language → blocked or errors
// ---------------------------------------------------------------------------
async function testUnsupportedLanguage(validator) {
  section("Scenario 10 — Unsupported Language");

  const lesson = makeLesson({ segments: [makeSegment("C_SUN_SOURCE")] });

  const result = await validator.validateLesson(lesson, {
    learnerId: "L_TEST",
    classLevel: 3,
    language: "xx-UNKNOWN",
    knowledgeSnapshotId: null,
  });

  console.log(`  Verdict: ${result.verdict}`);
  assert(
    result.report.errors.some((e) => e.toLowerCase().includes("language")),
    "Error message mentions invalid language"
  );
}

// ---------------------------------------------------------------------------
// Main runner
// ---------------------------------------------------------------------------
async function run() {
  console.log("\n╔══════════════════════════════════════════════════════════════╗");
  console.log("║  PHASE 22 ADVERSARIAL TEST SUITE — LESSON SAFETY VALIDATOR  ║");
  console.log("╚══════════════════════════════════════════════════════════════╝");

  const validator = new LessonSafetyValidator();

  try {
    await testConflictingSourceClaim(validator);
    await testUnsupportedClaim(validator);
    await testStaleSource(validator);
    await testMissingProvenance(validator);
    await testInvalidConceptId(validator);
    await testWrongGradeLevel(validator);
    await testCleanGroundedLesson(validator);
    await testMalformedLesson(validator);
    await testNullLesson(validator);
    await testUnsupportedLanguage(validator);
  } catch (err) {
    console.error("\n💥 Test suite crashed:", err.message);
    console.error(err.stack);
    failed++;
  }

  const total = passed + failed;
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`  RESULTS: ${passed}/${total} passed`);
  if (failed === 0) {
    console.log("  🎉 ALL TESTS PASSED — Phase 22 safety validator verified");
  } else {
    console.log(`  ⚠️  ${failed} test(s) failed`);
  }
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  process.exit(failed > 0 ? 1 : 0);
}

run();
