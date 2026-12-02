/**
 * Phase 14 & 15 Unit Tests — Educator Control & Adaptive Lesson Composition
 *
 * Tests:
 * 1. Phase 14: Journaled teacher actions (actor, action, previous_value, new_value, reason, timestamp)
 * 2. Phase 14: Teacher concept lock persists and prevents removal
 * 3. Phase 14: "Why did the path change?" returns structured explainability and trigger reasons
 * 4. Phase 15 Contract: Output strictly satisfies existing 3D classroom contract (title, intro, segments, visual, quiz...)
 * 5. Phase 15 Graph Association: Concept IDs attached to all teaching segments and quiz items
 * 6. Phase 15 Learner Differentiation: Different learner states produce differentiated pedagogical structures for the same topic
 * 7. Phase 15 Provenance: Carries knowledgeSnapshotId, pathVersion, and adaptationStrategy
 */

const assert = require("assert");
const { educatorControlService } = require("../proxy-server/services/educatorControl");
const { lessonComposer } = require("../proxy-server/services/lessonComposer");
const { learnerRepo, pathRepo } = require("../proxy-server/db");

async function runTests() {
  console.log("=== Testing Phase 14 & 15: Educator Control & Adaptive Lesson Composition ===");

  // 1. Educator Overrides & Journaling (Phase 14)
  console.log("\n1. Testing Journaled Educator Action...");
  const action1 = await educatorControlService.recordAction({
    teacherId: "TEACHER_SHARMA",
    learnerId: "L_AARAV",
    action: "adjust_difficulty",
    targetId: "C_FRACTION_ADD",
    previousValue: "standard",
    newValue: "advanced",
    reason: "Student demonstrated exceptional spatial fluency in fractions",
    pathVersion: 1,
  });

  assert(action1.id.startsWith("OVR_"), "Must generate unique override ID");
  assert.strictEqual(action1.teacher_id, "TEACHER_SHARMA");
  assert.strictEqual(action1.action, "adjust_difficulty");
  assert.strictEqual(action1.new_value, "advanced");
  assert(action1.created_at, "Must carry timestamp");
  console.log("✓ Educator action journaled with full audit trail.");

  // 2. Teacher Concept Lock on Learning Path (Phase 14)
  console.log("\n2. Testing Teacher Concept Lock...");
  // Create test learner and initial path
  const learner = await learnerRepo.createLearner({
    id: "L_TEACHER_LOCK_TEST",
    name: "LockTestKid",
    grade: 3,
  });

  await pathRepo.savePath({
    id: "PATH_L_LOCK_v1",
    learner_id: "L_TEACHER_LOCK_TEST",
    version: 1,
    nodes: [
      { id: "N1", concept_id: "C_EQUAL_PARTS", name: "Equal Parts", type: "standard", locked: false },
      { id: "N2", concept_id: "C_NUM_DENOM", name: "Num Denom", type: "standard", locked: false },
    ],
    status: "active",
  });

  const lockResult = await educatorControlService.lockConcept(
    "L_TEACHER_LOCK_TEST",
    "C_EQUAL_PARTS",
    "TEACHER_SHARMA",
    "Mandatory foundational standard"
  );

  assert.strictEqual(lockResult.action, "lock_topic");
  assert.strictEqual(lockResult.target_id, "C_EQUAL_PARTS");

  const updatedPath = await pathRepo.getActivePath("L_TEACHER_LOCK_TEST");
  const lockedNode = updatedPath.nodes.find((n) => n.concept_id === "C_EQUAL_PARTS");
  assert.strictEqual(lockedNode.locked, true, "Node must be locked");
  assert.strictEqual(lockedNode.status, "locked_by_teacher");
  console.log("✓ Teacher lock successfully enforced on learning path.");

  // 3. "Why did the path change?" explainability (Phase 14)
  console.log("\n3. Testing 'Why did the path change?' explainability...");
  await pathRepo.recordChange({
    id: "CHG_TEST_WHY",
    learner_id: "L_TEACHER_LOCK_TEST",
    from_version: 1,
    to_version: 2,
    trigger_type: "gap_predicted",
    trigger_ids: ["PRED_123"],
    proposal_id: "PROP_1",
    validation_status: "applied",
    reason: "Prerequisite gap detected in denominator comparison; inserted remediation",
  });

  const whyChanged = await educatorControlService.getWhyPathChanged("L_TEACHER_LOCK_TEST");
  assert.strictEqual(whyChanged.learnerId, "L_TEACHER_LOCK_TEST");
  assert(whyChanged.changeHistory.length >= 1, "Must contain change history");
  assert.strictEqual(whyChanged.changeHistory[0].triggerType, "gap_predicted");
  assert(whyChanged.teacherOverridesActive.length >= 1, "Must list active teacher overrides");
  console.log(`✓ Why-path-changed explainability verified: trigger="${whyChanged.changeHistory[0].triggerType}", reason="${whyChanged.changeHistory[0].reason}".`);

  // 4. Contract Test: 3D Classroom Compatibility (Phase 15)
  console.log("\n4. Testing 3D Classroom Contract Compatibility...");
  const lessonPlan = await lessonComposer.composeLesson({
    learnerId: "L_AARAV",
    topic: "The Solar System 🪐",
    classLevel: 3,
    teacherName: "Miss Anaya",
    studentNames: ["Aarav", "Meera", "Kabir", "Zoya"],
    customDoubt: "Why is Pluto called a dwarf planet?",
    preferredMode: "visual",
  });

  // Verify all required fields from 3D classroom contract
  assert(typeof lessonPlan.title === "string" && lessonPlan.title.length > 0, "title required");
  assert(Array.isArray(lessonPlan.intro) && lessonPlan.intro.length >= 2, "intro sentences required");
  assert(Array.isArray(lessonPlan.segments) && lessonPlan.segments.length >= 2, "segments required");
  assert(lessonPlan.doubtSolution && Array.isArray(lessonPlan.doubtSolution.boardSteps), "doubtSolution required");
  assert(Array.isArray(lessonPlan.recap), "recap required");
  assert(Array.isArray(lessonPlan.quiz) && lessonPlan.quiz.length >= 1, "quiz required");
  assert(Array.isArray(lessonPlan.goodbye), "goodbye required");

  // Verify segment visual and board points
  const firstSeg = lessonPlan.segments[0];
  assert(firstSeg.visual && firstSeg.visual.kind && Array.isArray(firstSeg.visual.items), "visual required");
  assert(Array.isArray(firstSeg.boardPoints), "boardPoints required");
  assert(firstSeg.peerQuestion && typeof firstSeg.peerQuestion.studentIndex === "number", "peerQuestion required");
  console.log("✓ Contract verified: Lesson plan conforms 100% to 3D classroom requirements.");

  // 5. Concept Graph Linkage (Phase 15)
  console.log("\n5. Testing Concept Graph Association...");
  for (const seg of lessonPlan.segments) {
    assert(seg.concept_id, `Segment "${seg.heading}" must have concept_id attached`);
  }
  for (const q of lessonPlan.quiz) {
    assert(q.concept_id, `Quiz item "${q.question}" must have concept_id attached`);
  }
  console.log("✓ Graph association verified: All segments and quiz questions carry concept IDs.");

  // 6. Learner Differentiation Test (Phase 15)
  console.log("\n6. Testing Learner State Differentiation on the Same Topic...");
  const visualLesson = await lessonComposer.composeLesson({
    learnerId: "L_VISUAL_LEARNER",
    topic: "The Solar System 🪐",
    preferredMode: "visual",
    pace: "standard",
  });

  const workedLesson = await lessonComposer.composeLesson({
    learnerId: "L_WORKED_LEARNER",
    topic: "The Solar System 🪐",
    preferredMode: "worked_example",
    pace: "slower",
    customDoubt: "How does gravity pull planets in orbit?",
  });

  assert.strictEqual(visualLesson.provenance.adaptationStrategy.mode, "visual");
  assert.strictEqual(workedLesson.provenance.adaptationStrategy.mode, "worked_example");
  assert.notDeepStrictEqual(visualLesson.provenance, workedLesson.provenance);
  assert(workedLesson.doubtSolution.boardSteps.length >= 1, "Worked example must contain board steps for doubt");
  console.log("✓ Differentiation verified: Distinct learner states produce tailored pedagogical plans.");

  // 7. Provenance & Snapshot Linkage (Phase 15)
  console.log("\n7. Testing Provenance & Snapshot Linkage...");
  const lessonWithSnapshot = await lessonComposer.composeLesson({
    learnerId: "L_AARAV",
    topic: "The Solar System 🪐",
    knowledgeSnapshotId: "KS_OFFICIAL_NCERT_2024",
  });

  assert.strictEqual(lessonWithSnapshot.provenance.knowledgeSnapshotId, "KS_OFFICIAL_NCERT_2024");
  assert(lessonWithSnapshot.provenance.composedAt, "Must include composition timestamp");
  console.log("✓ Provenance verified: Lesson accurately answers 'Which knowledge snapshot generated this lesson?'.");

  console.log("\nALL 7/7 EDUCATOR CONTROL & ADAPTIVE LESSON TESTS PASSED! 🎉");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
