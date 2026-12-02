/**
 * Adaptive Lesson Composition Service (HR26-AI-01 Phase 15)
 * Aligned with Master Spec Section 16 & 27, and PS-1 Objectives 1, 2, 3.
 *
 * Implements:
 * - Adaptive Lesson Composition targeting Gemma 4 (via Gemini API).
 * - Ingests validated learner context:
 *     - learner profile, concept mastery, weak concepts
 *     - predicted future risk, active learning path
 *     - teacher constraints & locked concepts
 *     - trusted knowledge snapshot & claims
 *     - preferred learning mode (visual, spoken, worked_example, practice_heavy)
 *     - pace & language
 * - Produces backward-compatible lesson JSON for 3D classroom runtime:
 *     - Preserves title, intro, segments, visual, boardPoints, peerQuestion, doubtSolution, recap, quiz, goodbye
 *     - Attaches concept_id to each segment and quiz question for graph evidence tracking
 *     - Includes provenance: knowledgeSnapshotId, pathVersion, learnerModelVersion
 * - Rule 8: Lesson generator proposes content; does NOT directly overwrite learner mastery.
 */

const { gemma } = require("./gemma");
const { curriculumGraph, getConceptsForTopic } = require("./conceptGraph");
const { learnerModelService } = require("./learnerModel");
const { gapDetector } = require("./gapDetector");
const { futureGapPredictor } = require("./predictor");
const { pathRepo, sourceRepo } = require("../db");

class LessonComposer {
  constructor(gemmaClient = gemma, graph = curriculumGraph) {
    this.agnes = gemmaClient; // kept as this.agnes for internal compatibility
    this.graph = graph;
  }

  /**
   * Compose an adaptive lesson plan
   */
  async composeLesson(params = {}) {
    const {
      learnerId = "L_DEFAULT",
      topic = "The Solar System",
      classLevel = 3,
      subject = "Science",
      teacherName = "Miss Anaya",
      teacherStyle = "warm and playful",
      studentNames = ["Aarav", "Meera", "Kabir", "Zoya"],
      customDoubt = "",
      segmentCount = 3,
      preferredMode = "visual", // 'visual' | 'spoken' | 'worked_example' | 'practice_heavy'
      language = "en-IN",
      pace = "standard",
      knowledgeSnapshotId = null,
      teacherConstraints = {},
    } = params;

    // 1. Gather learner context in parallel (non-blocking fallbacks if learner not found)
    let learnerModel = null;
    let gaps = { weak_concepts: [], weak_prerequisites: [] };
    let activePath = null;
    let predictions = [];

    const [lmRes, gapRes, pathRes, predRes] = await Promise.allSettled([
      learnerModelService.getLearnerModel(learnerId),
      gapDetector.detectGaps(learnerId),
      pathRepo.getActivePath(learnerId),
      futureGapPredictor.predictAndPersist(learnerId),
    ]);

    if (lmRes.status === "fulfilled" && lmRes.value) learnerModel = lmRes.value;
    if (gapRes.status === "fulfilled" && gapRes.value) gaps = gapRes.value;
    if (pathRes.status === "fulfilled" && pathRes.value) activePath = pathRes.value;
    if (predRes.status === "fulfilled" && predRes.value) predictions = predRes.value;

    // 2. Identify curriculum concepts for the topic
    const topicConcepts = getConceptsForTopic(topic);
    const primaryConceptIds = topicConcepts.map((c) => c.id);

    // 3. Resolve Knowledge Snapshot claims if provided
    let trustedClaims = [];
    if (knowledgeSnapshotId) {
      const snap = await sourceRepo.getSnapshot(knowledgeSnapshotId);
      if (snap && snap.metadata && Array.isArray(snap.metadata.trusted_claims)) {
        trustedClaims = snap.metadata.trusted_claims;
      }
    }

    // 4. Formulate pedagogical adaptation strategy
    const effectiveMode = preferredMode || (learnerModel && learnerModel.preferences?.preferredModes?.[0]) || "visual";
    const modeDirectives = {
      visual: "Emphasize vivid descriptive imagery, whiteboard visual diagrams (count, cycle, compare, spotlight), and concrete physical analogies.",
      spoken: "Emphasize conversational storytelling, lively teacher-student dialogues, and interactive questions.",
      worked_example: "Break down concepts into explicit, numbered step-by-step explanations on the whiteboard.",
      practice_heavy: "Focus quickly on foundational ideas then challenge students with rapid interactive checks and application questions.",
    };

    const weakConceptNames = gaps.weak_concepts.map((w) => w.concept_name || w.concept_id);
    const remediationPrompt =
      weakConceptNames.length > 0
        ? `LEARNER REMEDIATION FOCUS: The learner currently struggles with [${weakConceptNames.join(", ")}]. Dedicate the first segment to gently reviewing and bridging this foundational gap before advancing.`
        : "";

    const claimsPrompt =
      trustedClaims.length > 0
        ? `VERIFIED FACTUAL CLAIMS TO UPHOLD: ${trustedClaims.map((c) => `"${c.claim_text}"`).join("; ")}`
        : "";

    // 5. System and user prompts
    const systemPrompt = `You are ${teacherName}, a ${teacherStyle} school teacher taking a live Class ${classLevel} classroom.
Subject: ${subject} | Topic: "${topic}" | Language: ${language}
Classroom peers present: ${studentNames.join(", ")} (studentIndex 0 to ${studentNames.length - 1}).
Pace: ${pace} | Primary Mode: ${effectiveMode}
Pedagogical strategy: ${modeDirectives[effectiveMode] || modeDirectives.visual}
${remediationPrompt}
${claimsPrompt}

Produce a complete, warm, child-friendly spoken lesson plan formatted strictly as JSON.
Every "sentences"/"spoken" string is spoken by TTS: write natural speech, one short sentence at a time.
Distribute peerQuestions across the virtual classmates.`;

    const userPrompt = customDoubt
      ? `A student submitted this doubt for the whiteboard: "${customDoubt}". Incorporate a clear step-by-step solution in doubtSolution.`
      : `No prior custom doubt submitted; set doubtSolution spoken and boardSteps to empty arrays. Build the full ${segmentCount}-segment lesson now.`;

    // 6. Generate via Gemma 4 (with fast 1.5s timeout race on custom doubt) or deterministic fallback
    let lessonData = null;

    if (this.agnes && this.agnes.isConfigured() && customDoubt) {
      try {
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Agnes composition timeout")), 1500)
        );
        const fastClient = Object.create(this.agnes);
        fastClient.timeoutMs = 1500;
        fastClient.maxRetries = 1;
        const response = await Promise.race([
          fastClient.generateJSON(systemPrompt, userPrompt, null),
          timeoutPromise,
        ]);
        if (response) {
          lessonData = response.data || (response.segments ? response : null);
        }
      } catch (err) {
        console.warn(`Gemma4 lesson generation fast fallback: ${err.message}`);
      }
    }

    if (!lessonData) {
      lessonData = this.generateFallbackLesson({
        topic,
        classLevel,
        teacherName,
        studentNames,
        customDoubt,
        segmentCount,
        effectiveMode,
        topicConcepts,
      });
    }

    // 7. Post-process to ensure concept_id is attached to every segment & quiz item
    const defaultGraphConceptId = subject === "Math" ? "C_EQUAL_PARTS" : "C_SUN_SOURCE";
    if (Array.isArray(lessonData.segments)) {
      lessonData.segments = lessonData.segments.map((seg, idx) => {
        const mappedConceptId =
          primaryConceptIds[idx] ||
          primaryConceptIds[idx % primaryConceptIds.length] ||
          primaryConceptIds[0] ||
          defaultGraphConceptId;
        return {
          ...seg,
          concept_id: mappedConceptId,
          conceptId: mappedConceptId,
        };
      });
    }

    if (Array.isArray(lessonData.quiz)) {
      lessonData.quiz = lessonData.quiz.map((q, idx) => {
        const mappedConceptId =
          primaryConceptIds[idx % primaryConceptIds.length] ||
          primaryConceptIds[0] ||
          defaultGraphConceptId;
        return {
          ...q,
          concept_id: mappedConceptId,
          conceptId: mappedConceptId,
        };
      });
    }

    // 8. Attach provenance & metadata
    return {
      ...lessonData,
      provenance: {
        learnerId,
        pathVersion: activePath ? activePath.version : 1,
        knowledgeSnapshotId: knowledgeSnapshotId || "KS_DEFAULT",
        adaptationStrategy: {
          mode: effectiveMode,
          pace,
          language,
          remediatedGaps: weakConceptNames,
        },
        composedAt: new Date().toISOString(),
      },
    };
  }

  /**
   * Deterministic fallback generator matching exact 3D classroom schema
   */
  generateFallbackLesson({
    topic,
    classLevel,
    teacherName,
    studentNames,
    customDoubt,
    segmentCount = 3,
    effectiveMode = "visual",
    topicConcepts = [],
  }) {
    const isSolar = topic.toLowerCase().includes("solar") || topic.toLowerCase().includes("planet");

    const segments = [];
    const count = Math.max(2, Math.min(4, segmentCount));

    for (let i = 0; i < count; i++) {
      const c =
        topicConcepts[i] ||
        topicConcepts[i % topicConcepts.length] ||
        (isSolar
          ? { id: "C_SUN_SOURCE", name: "The Sun" }
          : { id: "C_EQUAL_PARTS", name: "Equal Parts" });
      const heading = c ? c.name : `Part ${i + 1}: Discovering ${topic}`;
      const visualKind = i === 0 ? "spotlight" : i === 1 ? "count" : "compare";

      segments.push({
        heading,
        concept_id: c.id,
        visual: {
          kind: visualKind,
          items: isSolar
            ? ["Sun ☀️", "Mercury 🪨", "Venus ☁️", "Earth 🌍", "Mars 🔴"]
            : ["Part 1", "Part 2", "Part 3", "Whole"],
          caption: `${heading} visualization`,
        },
        sentences: [
          `Welcome to our exploration of ${heading}!`,
          `Let's look at the magical patterns we can observe right here.`,
          `Notice how every single part connects together in perfect harmony.`,
          `Keep this wonderful idea in your mind as we continue our journey.`,
        ],
        boardPoints: [
          { text: `${heading} is key`, afterSentence: 1 },
          { text: `Observe the connection`, afterSentence: 3 },
        ],
        peerQuestion: {
          studentIndex: i % studentNames.length,
          question: `Excuse me ${teacherName}, why does this happen?`,
          answer: [
            `That is such a thoughtful question!`,
            `It happens because the natural laws guide how everything balances together.`,
          ],
        },
      });
    }

    const defaultConceptId = topicConcepts[0]?.id || (isSolar ? "C_SUN_SOURCE" : "C_EQUAL_PARTS");

    return {
      title: `${topic} Journey`,
      intro: [
        `Good morning, class! I am so excited to see you today.`,
        `Today, we are embarking on a wonderful adventure into ${topic}.`,
      ],
      segments,
      doubtSolution: customDoubt
        ? {
            spoken: [
              `A student asked a brilliant doubt: "${customDoubt}".`,
              `Let's break it down together on our whiteboard step by step!`,
            ],
            boardSteps: [
              "Step 1: Identify what we have",
              "Step 2: Compare the parts",
              "Step 3: Arrive at the answer",
            ],
          }
        : { spoken: [], boardSteps: [] },
      recap: [
        `What an extraordinary learning session we had today!`,
        `We learned the most essential foundations of ${topic}.`,
        `Always stay curious and keep asking questions!`,
      ],
      quiz: [
        {
          question: isSolar ? "How many major planets are in our solar system?" : "What does a fraction represent?",
          answer: isSolar ? "8 planets" : "Equal parts of a whole",
          options: isSolar ? ["8 planets", "9 planets", "12 planets"] : ["Equal parts", "Random numbers", "Nothing"],
          correctIndex: 0,
          concept_id: defaultConceptId,
        },
        {
          question: isSolar ? "Which heavenly body is at the center of the solar system?" : "Which number is on the bottom in a fraction?",
          answer: isSolar ? "The Sun" : "Denominator",
          options: isSolar ? ["The Sun", "The Moon", "Jupiter"] : ["Denominator", "Numerator", "Whole"],
          correctIndex: 0,
          concept_id: defaultConceptId,
        },
      ],
      goodbye: [
        `You all did a fantastic job today!`,
        `Give yourselves a big clap and I will see you in our next class!`,
      ],
    };
  }
}

const lessonComposer = new LessonComposer();

module.exports = {
  LessonComposer,
  lessonComposer,
};
