/**
 * Vidhyadhirsti — Lesson Plan Normalizer
 *
 * Harmonizes lesson plans across all sources (AI generator, teacher portal,
 * local DB, and seed data) so that useLessonEngine and the 3D classroom
 * can reliably run any lesson without crashing.
 */

export function normalizeLessonPlan(raw, defaultTitle = "Classroom Lesson") {
  if (!raw) {
    return createFallbackLessonPlan(defaultTitle);
  }

  // Handle JSON string
  let plan = raw;
  if (typeof plan === "string") {
    try {
      plan = JSON.parse(plan);
    } catch (_) {
      return createFallbackLessonPlan(defaultTitle);
    }
  }

  // Unwrap { data: lessonPlan } wrapper if present
  if (plan.data && typeof plan.data === "object") {
    plan = plan.data;
  }

  const title = plan.title || defaultTitle || "Classroom Lesson";

  // 1. Normalize intro -> string[]
  let intro = [];
  if (Array.isArray(plan.intro)) {
    intro = plan.intro.map((s) => (typeof s === "string" ? s : s?.text || s?.teacherSpoken || String(s)));
  } else if (typeof plan.intro === "string") {
    intro = [plan.intro];
  } else if (plan.intro && typeof plan.intro === "object") {
    const text = plan.intro.teacherSpoken || plan.intro.text || plan.intro.whiteboardText;
    intro = text ? [text] : ["Welcome to class today, children! Let's explore together."];
  } else {
    intro = ["Welcome to class today, children! Let's explore together."];
  }

  // 2. Normalize segments -> Array<{ heading, sentences: string[], boardPoints, peerQuestion, visual, concept_id }>
  let segments = [];
  const rawSegments = Array.isArray(plan.segments) ? plan.segments : [];
  if (rawSegments.length === 0) {
    segments = [
      {
        heading: title,
        concept_id: "C_CORE_01",
        sentences: [
          `Welcome to our study of ${title}!`,
          "Notice how each part connects together in everyday life.",
          "Keep this idea in mind as we explore further.",
        ],
        boardPoints: [
          { text: `${title}: Fundamental Concept`, afterSentence: 0 },
          { text: "Core Observation & Practice", afterSentence: 1 },
        ],
        peerQuestion: {
          studentIndex: 0,
          question: "Excuse me teacher, why is this important?",
          answer: ["That is a wonderful question! It helps us understand the world around us."],
        },
        visual: { kind: "spotlight", items: ["Core Concept", "Observation"], caption: title },
      },
    ];
  } else {
    segments = rawSegments.map((seg, idx) => {
      const heading = seg.heading || seg.title || `Concept ${idx + 1}`;

      // sentences: string[]
      let sentences = [];
      if (Array.isArray(seg.sentences)) {
        sentences = seg.sentences.map((s) => (typeof s === "string" ? s : s?.text || s?.teacherSpoken || String(s)));
      } else if (typeof seg.sentences === "string") {
        sentences = [seg.sentences];
      } else if (typeof seg.teacherSpoken === "string") {
        sentences = [seg.teacherSpoken];
      } else if (typeof seg.text === "string") {
        sentences = [seg.text];
      } else {
        sentences = [`Let us explore ${heading} today.`];
      }

      // boardPoints: Array<{ text, afterSentence }>
      let boardPoints = [];
      if (Array.isArray(seg.boardPoints)) {
        boardPoints = seg.boardPoints.map((bp, bIdx) => ({
          text: typeof bp === "string" ? bp : bp?.text || `Point ${bIdx + 1}`,
          afterSentence: typeof bp?.afterSentence === "number" ? bp.afterSentence : Math.min(bIdx, Math.max(0, sentences.length - 1)),
        }));
      } else if (typeof seg.whiteboardText === "string") {
        const lines = seg.whiteboardText.split("\n").filter(Boolean);
        boardPoints = lines.map((line, lIdx) => ({
          text: line,
          afterSentence: Math.min(lIdx, Math.max(0, sentences.length - 1)),
        }));
      } else {
        boardPoints = [{ text: `${heading} is key`, afterSentence: 0 }];
      }

      // peerQuestion: { studentIndex, question, answer: string[] }
      let peerQuestion = null;
      if (seg.peerQuestion && typeof seg.peerQuestion === "object") {
        const qText = seg.peerQuestion.question || "Teacher, can you tell us more?";
        let aLines = [];
        if (Array.isArray(seg.peerQuestion.answer)) {
          aLines = seg.peerQuestion.answer.map(String);
        } else if (typeof seg.peerQuestion.answer === "string") {
          aLines = [seg.peerQuestion.answer];
        } else {
          aLines = ["That is a great thought! It connects with what we just learned."];
        }
        peerQuestion = {
          studentIndex: typeof seg.peerQuestion.studentIndex === "number" ? seg.peerQuestion.studentIndex : (idx % 4),
          question: qText,
          answer: aLines,
        };
      } else {
        peerQuestion = {
          studentIndex: idx % 4,
          question: `Excuse me teacher, why does ${heading} happen?`,
          answer: [
            "That is such a thoughtful question!",
            "It happens because of the natural laws that connect these ideas.",
          ],
        };
      }

      // visual
      const visual = seg.visual || {
        kind: "spotlight",
        items: [heading, "Example 1", "Example 2"],
        caption: `${heading} visualization`,
      };

      return {
        heading,
        concept_id: seg.concept_id || seg.conceptId || `C_SEG_${idx + 1}`,
        sentences,
        boardPoints,
        peerQuestion,
        visual,
      };
    });
  }

  // 3. Normalize doubtSolution -> { spoken: string[], boardSteps: string[] }
  let doubtSolution = { spoken: [], boardSteps: [] };
  if (plan.doubtSolution && typeof plan.doubtSolution === "object") {
    let spoken = [];
    if (Array.isArray(plan.doubtSolution.spoken)) {
      spoken = plan.doubtSolution.spoken.map(String);
    } else if (typeof plan.doubtSolution.teacherSpoken === "string") {
      spoken = [plan.doubtSolution.teacherSpoken];
    } else if (typeof plan.doubtSolution.spoken === "string") {
      spoken = [plan.doubtSolution.spoken];
    }

    let boardSteps = [];
    if (Array.isArray(plan.doubtSolution.boardSteps)) {
      boardSteps = plan.doubtSolution.boardSteps.map(String);
    } else if (typeof plan.doubtSolution.whiteboardText === "string") {
      boardSteps = plan.doubtSolution.whiteboardText.split("\n").filter(Boolean);
    }

    doubtSolution = { spoken, boardSteps };
  }

  // 4. Normalize recap -> string[]
  let recap = [];
  if (Array.isArray(plan.recap)) {
    recap = plan.recap.map((s) => (typeof s === "string" ? s : s?.teacherSpoken || String(s)));
  } else if (typeof plan.recap === "string") {
    recap = [plan.recap];
  } else if (plan.recap && typeof plan.recap === "object") {
    const text = plan.recap.teacherSpoken || plan.recap.whiteboardText;
    recap = text ? [text] : ["Remember friends: always stay curious and keep learning!"];
  } else {
    recap = [
      `What a wonderful session we had on ${title}!`,
      "Remember: practice and curiosity make you smarter every day.",
    ];
  }

  // 5. Normalize quiz -> Array<{ question, options: string[], correctIndex: number, explanation?: string }>
  let quiz = [];
  if (Array.isArray(plan.quiz)) {
    quiz = plan.quiz.map((q, qIdx) => {
      const question = q.question || `Question ${qIdx + 1}`;
      let options = Array.isArray(q.options) ? q.options.map(String) : ["Option A", "Option B", "Option C"];
      const correctIndex = typeof q.correctIndex === "number" ? q.correctIndex : 0;
      return {
        question,
        options,
        correctIndex,
        answer: q.answer || options[correctIndex] || options[0],
        explanation: q.explanation || "",
        concept_id: q.concept_id || q.conceptId || segments[0]?.concept_id,
      };
    });
  }

  // 6. Normalize goodbye -> string
  let goodbye = "You all did a fantastic job today! Give yourselves a big clap, and I will see you in our next class!";
  if (typeof plan.goodbye === "string") {
    goodbye = plan.goodbye;
  } else if (plan.goodbye && typeof plan.goodbye === "object") {
    goodbye = plan.goodbye.teacherSpoken || plan.goodbye.whiteboardText || goodbye;
  }

  return {
    ...plan,
    title,
    intro,
    segments,
    doubtSolution,
    recap,
    quiz,
    goodbye,
  };
}

function createFallbackLessonPlan(title) {
  return {
    title,
    intro: [
      `Good morning class! I am so excited to see you today.`,
      `Today, we are embarking on a wonderful exploration of ${title}!`,
    ],
    segments: [
      {
        heading: `Introduction to ${title}`,
        concept_id: "C_INTRO_01",
        sentences: [
          `Welcome to our first look at ${title}!`,
          "Notice how every single part connects together in perfect harmony.",
          "Keep this wonderful idea in your mind as we continue our journey.",
        ],
        boardPoints: [
          { text: `${title}: Key Principles`, afterSentence: 0 },
          { text: "Observing patterns in the real world", afterSentence: 1 },
        ],
        peerQuestion: {
          studentIndex: 0,
          question: "Excuse me teacher, why is this important to learn?",
          answer: [
            "That is such a thoughtful question!",
            "It helps us understand how things work and grow every single day.",
          ],
        },
        visual: {
          kind: "spotlight",
          items: ["Sun ☀️", "Earth 🌍", "Moon 🌙", "Stars ⭐"],
          caption: `${title} visual guide`,
        },
      },
    ],
    doubtSolution: {
      spoken: ["Here is how we can think about this step by step."],
      boardSteps: ["Step 1: Observe carefully", "Step 2: Connect the ideas"],
    },
    recap: [
      `What an extraordinary learning session we had on ${title}!`,
      "Always stay curious and keep asking questions!",
    ],
    quiz: [
      {
        question: `What was the central topic of our class today?`,
        options: [title, "Art and Music", "Sports and Games"],
        correctIndex: 0,
        answer: title,
      },
    ],
    goodbye: "You all did a fantastic job today! Give yourselves a big clap and I will see you in our next class!",
  };
}
