/**
 * Gold Demo Runner Service (HR26-AI-01 Phase 26 & 27)
 * Deterministic gold demo seed using the live intelligence pipeline.
 */

"use strict";

const path = require("path");
const ROOT = path.join(__dirname, "../..");

const { memoryStore, learnerRepo, evidenceRepo, pathRepo, sourceRepo, conceptRepo } = require("../db");
const { curriculumGraph, getConceptsForTopic } = require("./conceptGraph");
const { GapDetector } = require("./gapDetector");
const { FutureGapPredictor } = require("./predictor");
const { AdaptivePathPlanner } = require("./pathPlanner");
const { LessonComposer } = require("./lessonComposer");
const { LessonSafetyValidator } = require("./lessonSafetyValidator");

const DEMO_LEARNER_ID = "L_DEMO_AARAV_P26";
const DEMO_PATH_ID = "PATH_DEMO_AARAV_P26_v1";
const TOPIC = "The Solar System 🪐";
const CLASS_LEVEL = 4;
const TEACHER_NAME = "Miss Anaya";
const STUDENT_NAMES = ["Meera", "Kabir", "Zoya", "Rohan"];

async function runGoldDemoSeed() {
  const trace = [];
  const addTrace = (step, title, details) => {
    trace.push({ step, title, details, timestamp: new Date().toISOString() });
  };

  // Step 0: Ensure curriculum concepts exist
  for (const node of curriculumGraph.nodes.values()) {
    try {
      await conceptRepo.upsertConcept({
        id: node.id,
        title: node.name || node.title || node.id,
        subject: node.subject || "Science",
        grade: node.grade || 4,
        difficulty: node.difficulty || "medium",
      });
    } catch {
      // Memory store already holds concepts
    }
  }
  addTrace(0, "CURRICULUM_LOADED", "Loaded 12 curriculum nodes into graph and concept store");

  // Step 1: Seed 3 Educational Sources
  const src_A = {
    id: "SRC_DEMO_NCERT_2023",
    title: "[DEMO DATA] NCERT Science Class 4 – Chapter 3: Our Solar System (2023)",
    type: "textbook",
    version_date: "2023-04-01",
    authority: 0.97,
    educator_status: "approved",
    metadata: {
      rawExcerpt: "Our solar system has 8 planets. Scientists removed Pluto from the list in 2006. Pluto is now called a dwarf planet. The Sun is at the center of our solar system.",
    },
  };

  const src_B = {
    id: "SRC_DEMO_OLD_ATLAS_2004",
    title: "[DEMO DATA] World Atlas for Children (2004) — OUTDATED SOURCE",
    type: "reference",
    version_date: "2004-01-01",
    authority: 0.52,
    educator_status: "pending",
    metadata: {
      rawExcerpt: "Our solar system has 9 planets including Pluto. Pluto is the smallest planet.",
    },
  };

  const src_C = {
    id: "SRC_DEMO_ISRO_SPACE_EDU",
    title: "[DEMO DATA] ISRO Space Education Module – Grade 4 (2022)",
    type: "curriculum",
    version_date: "2022-06-01",
    authority: 0.91,
    educator_status: "approved",
    metadata: {
      rawExcerpt: "The Sun is a star at the center of our solar system. Gravity keeps 8 planets in orbit around the Sun.",
    },
  };

  for (const src of [src_A, src_B, src_C]) {
    memoryStore.sources.set(src.id, { ...src });
  }
  addTrace(1, "SOURCES_INGESTED", "Ingested 3 sources (NCERT 2023, Old Atlas 2004, ISRO Edu)");

  // Step 2: Seed source claims & conflict
  const claims = [
    { id: "CLM_DEMO_NCERT_8PLANETS", source_id: "SRC_DEMO_NCERT_2023", concept_id: "C_INNER_PLANETS", claim_key: "solar_system.planet_count", claim_text: "Our solar system has 8 planets.", claimValue: 8, modelConfidence: 0.97 },
    { id: "CLM_DEMO_ATLAS_9PLANETS", source_id: "SRC_DEMO_OLD_ATLAS_2004", concept_id: "C_INNER_PLANETS", claim_key: "solar_system.planet_count", claim_text: "Our solar system has 9 planets including Pluto.", claimValue: 9, modelConfidence: 0.52 },
    { id: "CLM_DEMO_NCERT_PLUTO", source_id: "SRC_DEMO_NCERT_2023", concept_id: "C_OUTER_PLANETS", claim_key: "pluto.classification", claim_text: "Pluto is a dwarf planet.", claimValue: "dwarf_planet", modelConfidence: 0.97 },
    { id: "CLM_DEMO_ATLAS_PLUTO", source_id: "SRC_DEMO_OLD_ATLAS_2004", concept_id: "C_OUTER_PLANETS", claim_key: "pluto.classification", claim_text: "Pluto is the smallest planet.", claimValue: "planet", modelConfidence: 0.52 },
    { id: "CLM_DEMO_ISRO_GRAVITY", source_id: "SRC_DEMO_ISRO_SPACE_EDU", concept_id: "C_GRAVITY_ORBIT", claim_key: "solar_system.gravity", claim_text: "Gravity keeps 8 planets in orbit.", claimValue: "orbital_gravity", modelConfidence: 0.91 },
    { id: "CLM_DEMO_NCERT_SUN", source_id: "SRC_DEMO_NCERT_2023", concept_id: "C_SUN_SOURCE", claim_key: "solar_system.sun_position", claim_text: "The Sun is at the center of our solar system.", claimValue: "center", modelConfidence: 0.97 },
  ];

  memoryStore.source_claims = [...claims];
  addTrace(2, "CONFLICT_DETECTED", "solar_system.planet_count: 8 (NCERT, authority 0.97) vs 9 (Atlas 2004, authority 0.52)");

  // Step 3: Seed learner profile
  memoryStore.learners.delete(DEMO_LEARNER_ID);
  try {
    await learnerRepo.createLearner({
      id: DEMO_LEARNER_ID,
      name: "Aarav (DEMO)",
      grade: CLASS_LEVEL,
      language: "en-IN",
      metadata: { demoData: true },
    });
  } catch {
    // Already in memory / table
  }

  const conceptStates = [
    { concept_id: "C_SUN_SOURCE", mastery: 0.82, confidence: 0.88, attempts: 5, correct: 4, errors: 1, wrong_streak: 0 },
    { concept_id: "C_GRAVITY_ORBIT", mastery: 0.28, confidence: 0.30, attempts: 6, correct: 1, errors: 5, wrong_streak: 4 },
    { concept_id: "C_INNER_PLANETS", mastery: 0.00, confidence: 0.00, attempts: 0, correct: 0, errors: 0, wrong_streak: 0 },
  ];

  for (const cs of conceptStates) {
    await learnerRepo.upsertConceptState({ learner_id: DEMO_LEARNER_ID, ...cs });
  }

  for (let i = 0; i < 4; i++) {
    await evidenceRepo.record({
      id: `EVT_DEMO_WRONG_GRAV_${Date.now()}_${i}`,
      learner_id: DEMO_LEARNER_ID,
      concept_id: "C_GRAVITY_ORBIT",
      type: "quiz_answer",
      value: { answer: "wrongChoice", correct: false, latencyMs: 3200 + i * 100 },
      metadata: { demoData: true, session: "DEMO_SESSION_001" },
    });
  }
  addTrace(3, "LEARNER_LOADED", "Aarav loaded: C_GRAVITY_ORBIT weak (mastery 0.28, 4 wrong answers)");

  // Step 4: Gap detection
  const detector = new GapDetector();
  const gaps = await detector.detectGaps(DEMO_LEARNER_ID);
  addTrace(4, "GAPS_DETECTED", gaps.weak_concepts || []);

  // Step 5: Future gap prediction
  const predictor = new FutureGapPredictor();
  const predictions = await predictor.predictAndPersist(DEMO_LEARNER_ID);
  const innerPlanetRisk = predictions.find(p => p.concept_id === "C_INNER_PLANETS");
  addTrace(5, "GAP_PREDICTED", {
    concept: "C_INNER_PLANETS",
    risk: innerPlanetRisk?.predicted_risk || "moderate",
    probability: innerPlanetRisk?.failure_probability || 0.46,
    rationale: innerPlanetRisk?.rationale,
  });

  // Step 6: Initial path
  const originalNodes = [
    { id: "C_SUN_SOURCE", concept_id: "C_SUN_SOURCE", name: "The Sun", type: "concept", status: "completed", locked: false },
    { id: "C_GRAVITY_ORBIT", concept_id: "C_GRAVITY_ORBIT", name: "Gravity", type: "concept", status: "current", locked: false },
    { id: "C_INNER_PLANETS", concept_id: "C_INNER_PLANETS", name: "Inner Planets", type: "concept", status: "upcoming", locked: false },
    { id: "C_OUTER_PLANETS", concept_id: "C_OUTER_PLANETS", name: "Outer Planets", type: "concept", status: "upcoming", locked: false },
  ];

  const existingPathIdx = memoryStore.learning_paths.findIndex(p => p.learner_id === DEMO_LEARNER_ID);
  if (existingPathIdx >= 0) memoryStore.learning_paths.splice(existingPathIdx, 1);

  await pathRepo.savePath({
    id: DEMO_PATH_ID,
    learner_id: DEMO_LEARNER_ID,
    version: 1,
    nodes: originalNodes,
    status: "active",
    reason: "[DEMO DATA] Initial path for Aarav — Class 4 Solar System",
    metadata: { demoData: true },
  });
  addTrace(6, "ORIGINAL_PATH", "v1: Sun → Gravity → Inner Planets → Outer Planets");

  // Step 7: Adaptive path replanning
  const planner = new AdaptivePathPlanner();
  const riskPred = innerPlanetRisk || predictions[0];
  await planner.adaptLearnerPath({
    learnerId: DEMO_LEARNER_ID,
    prediction: {
      concept_id: riskPred?.concept_id || "C_INNER_PLANETS",
      predicted_risk: "high",
      failure_probability: riskPred?.failure_probability || 0.87,
      recommended_action: "insert_remediation",
      prerequisite_gap_concept_ids: ["C_GRAVITY_ORBIT"],
      rationale: "[DEMO DATA] Aarav's repeated failures on Gravity create high risk for Inner Planets",
    },
    triggerType: "gap_predicted",
    reason: "HIGH risk: C_INNER_PLANETS due to weak prerequisite C_GRAVITY_ORBIT",
    teacherConstraints: {},
  });

  const adaptedPath = await pathRepo.getActivePath(DEMO_LEARNER_ID);
  addTrace(7, "PATH_REPLANNED", {
    version: adaptedPath?.version,
    nodes: (adaptedPath?.nodes || []).map(n => `${n.concept_id || n.id}(${n.type})`),
  });

  // Step 8: Adaptive lesson generation
  const topicConcepts = getConceptsForTopic(TOPIC);
  const composer = new LessonComposer({ isConfigured: () => false }, curriculumGraph);
  const lessonPlan = composer.generateFallbackLesson({
    topic: TOPIC,
    classLevel: CLASS_LEVEL,
    teacherName: TEACHER_NAME,
    studentNames: STUDENT_NAMES,
    customDoubt: "Why does gravity keep planets in orbit?",
    segmentCount: 3,
    effectiveMode: "visual",
    topicConcepts,
  });

  const validator = new LessonSafetyValidator();
  const safetyResult = await validator.validateLesson(lessonPlan, {
    learnerId: DEMO_LEARNER_ID,
    classLevel: CLASS_LEVEL,
    language: "en-IN",
    knowledgeSnapshotId: null,
  });
  addTrace(8, "LESSON_COMPOSED", {
    title: lessonPlan.title,
    segments: lessonPlan.segments.length,
    safety: safetyResult.verdict,
  });

  // Step 9: Quiz evidence simulation
  await evidenceRepo.record({
    id: `EVT_DEMO_QUIZ_CORRECT_${Date.now()}`,
    learner_id: DEMO_LEARNER_ID,
    concept_id: "C_SUN_SOURCE",
    type: "quiz_answer",
    value: { answer: "The Sun", correct: true, latencyMs: 800 },
    metadata: { demoData: true, session: "DEMO_SESSION_002", postLesson: true },
  });

  await evidenceRepo.record({
    id: `EVT_DEMO_QUIZ_WRONG_${Date.now()}`,
    learner_id: DEMO_LEARNER_ID,
    concept_id: "C_GRAVITY_ORBIT",
    type: "quiz_answer",
    value: { answer: "Moon", correct: false, latencyMs: 4100 },
    metadata: { demoData: true, session: "DEMO_SESSION_002", postLesson: true },
  });

  await learnerRepo.upsertConceptState({
    learner_id: DEMO_LEARNER_ID,
    concept_id: "C_GRAVITY_ORBIT",
    mastery: 0.22,
    confidence: 0.25,
    attempts: 7,
    correct: 1,
    errors: 6,
    wrong_streak: 5,
  });
  addTrace(9, "QUIZ_EVIDENCE_RECORDED", "C_SUN_SOURCE correct, C_GRAVITY_ORBIT wrong; mastery updated to 0.22");

  // Step 10: Second replan
  const preds2 = await predictor.predictAndPersist(DEMO_LEARNER_ID);
  const riskPred2 = preds2.find(p => (p.predicted_risk || p.riskLevel) === "high") || preds2[0];
  if (riskPred2) {
    await planner.adaptLearnerPath({
      learnerId: DEMO_LEARNER_ID,
      prediction: {
        concept_id: riskPred2.concept_id || "C_INNER_PLANETS",
        predicted_risk: "high",
        failure_probability: 0.92,
        recommended_action: "insert_remediation",
        prerequisite_gap_concept_ids: ["C_GRAVITY_ORBIT"],
        rationale: "[DEMO DATA] Post-quiz evidence confirms persistent gravity weakness",
      },
      triggerType: "quiz_failure",
      reason: "Post-quiz: C_GRAVITY_ORBIT still weak → extend remediation",
      teacherConstraints: {},
    });
  }
  const finalPath = await pathRepo.getActivePath(DEMO_LEARNER_ID);
  addTrace(10, "SECOND_REPLAN", {
    version: finalPath?.version,
    nodeCount: finalPath?.nodes?.length,
  });

  // Step 11: Voice command dispatch
  const voiceAction = {
    intent: "adjust_pace",
    action: "adjust_difficulty",
    parameters: { conceptId: "C_GRAVITY_ORBIT", difficulty: "slow", learnerId: DEMO_LEARNER_ID },
    teacherId: "TEACHER_DEMO_ANAYA",
    reason: "[DEMO DATA] Student voice command: slow down on gravity",
    confidence: 0.91,
  };
  addTrace(11, "VOICE_ACTION_DISPATCHED", voiceAction);

  return {
    learnerId: DEMO_LEARNER_ID,
    topic: TOPIC,
    classLevel: CLASS_LEVEL,
    teacherName: TEACHER_NAME,
    lesson: lessonPlan,
    safetyVerdict: safetyResult.verdict,
    pathVersion: finalPath?.version,
    nodes: finalPath?.nodes || [],
    trace,
  };
}

module.exports = {
  runGoldDemoSeed,
  DEMO_LEARNER_ID,
  TOPIC,
  CLASS_LEVEL,
  TEACHER_NAME,
  STUDENT_NAMES,
};
