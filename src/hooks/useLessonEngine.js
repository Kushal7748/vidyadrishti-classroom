import { useEffect, useRef } from "react";
import { useLessonStore } from "../store/useLessonStore";
import { speakLines, stopSpeech, warmSpeechCache } from "../lib/tts";
import { askDoubt, submitEvidence } from "../lib/api";
import { gestureState, gestureEvents } from "../lib/gestureState";
import { studentVoice } from "../data/curriculum";
import {
  describeWhiteboardData,
  matchQuizOption,
  formatQuizSpokenPrompt,
} from "../lib/lessonVoiceNavigator";
import { performanceEngine } from "../lib/performanceReportEngine";
import { clientSideCheck, isAIFlaggedInappropriate } from "../lib/contentFilter";

// Each classmate speaks with their OWN voice (Sarvam Bulbul + Orpheus + Gemini fallback).
const childVoice = (index) => ({
  ...studentVoice(index),
  useSarvam: true,
  styleNote: "an excited, curious 8-year-old Indian school kid",
});
const BREAK_SECONDS = 120;
const ATTENTION_AFTER_MS = 12000; // no face this long → teacher checks on you
const ATTENTION_COOLDOWN_MS = 45000;
const SLEEPINESS_COOLDOWN_MS = 1500; // short cooldown: allows responding every time eyes get closed

// Some models pre-number board steps ("1. Foo") — strip so we number once.
const stripNum = (s) => String(s).replace(/^\s*\d+[.)]\s*/, "");

const CLASSMATE_REACTIONS = [
  "Ooh! I did not know that!",
  "Wow, that is so cool!",
  "That was a good question!",
  "Now I understand it too!",
];

// ---------------------------------------------------------------------------
// Lesson progress: exact % of planned spoken lines completed (replaces the
// wall-clock timer, which drifted whenever the class paused or detoured).
// ---------------------------------------------------------------------------
function lessonProgress(lesson, phase, segIdx, line) {
  if (!lesson) return null;
  if (phase === "end") return 1;
  const segs = Array.isArray(lesson.segments) ? lesson.segments : [];
  const segLen = (sg) => (Array.isArray(sg.sentences) ? sg.sentences.length : 1) + 1 + (Array.isArray(sg.peerQuestion?.answer) ? sg.peerQuestion.answer.length : 1);
  let total = Array.isArray(lesson.intro) ? lesson.intro.length : (typeof lesson.intro === "string" ? 1 : 0);
  const segStart = [];
  for (const sg of segs) {
    segStart.push(total);
    total += segLen(sg);
  }
  const wbStart = total;
  total += Array.isArray(lesson.doubtSolution?.spoken) ? lesson.doubtSolution.spoken.length : 0;
  const recapStart = total;
  total += Array.isArray(lesson.recap) ? lesson.recap.length : (typeof lesson.recap === "string" ? 1 : 0);
  const quizStart = total;
  total += (Array.isArray(lesson.quiz) ? lesson.quiz.length : 0) * 3 + 1; // question + prompt + feedback each, + goodbye

  let done;
  if (phase === "intro") done = line;
  else if (phase === "teaching") done = (segStart[segIdx] ?? 0) + line;
  else if (phase === "peerQuestion") done = (segStart[segIdx] ?? 0) + (Array.isArray(segs[segIdx]?.sentences) ? segs[segIdx].sentences.length : 1) + 1;
  else if (phase === "whiteboard") done = wbStart + line;
  else if (phase === "recap") done = recapStart + line;
  else if (phase === "quiz") done = quizStart + line * 3;
  else return null; // interruptions (doubt/break/pause) keep the last value
  return Math.min(0.99, Math.max(0, done / Math.max(1, total)));
}

// child-safe shuffle with a stable seed per question (no reshuffle on resume)
function shuffled(arr, seed) {
  const a = [...arr];
  let s = seed + 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The conductor. AI proposes content (the lesson plan); this engine decides
 * when each piece plays. Every phase is paced by real speech, and
 * timers/events (breaks, hand-raise doubts, attention drops, immersive mode,
 * user pause) interrupt and resume from the exact sentence.
 */
export function useLessonEngine() {
  const store = useLessonStore;
  const cancelRef = useRef(null); // cancels the in-flight speech sequence
  const lineProgressRef = useRef(0); // sentence index inside current phase, for resume
  const nextBreakAtRef = useRef(Infinity);
  const interruptSaveRef = useRef(null); // saved spot for doubt/pause/attention/sleepiness
  const attentionCooldownRef = useRef(0);
  const sleepyCooldownRef = useRef(0);
  const doubtAttemptsRef = useRef(0);
  const lastDoubtRef = useRef("");

  const s = () => store.getState();

  const teacherVoice = () => {
    const t = s().config?.teacher ?? {};
    return {
      voiceGender: t.voiceGender,
      voiceName: t.voiceName ?? (t.voiceGender === "male" ? "Charon" : "Kore"),
      orpheusVoice: t.orpheusVoice ?? (t.voiceGender === "male" ? "leo" : "tara"),
      sarvamVoice: t.sarvamVoice || (t.voiceGender === "male" ? "aditya" : "priya"),
      sarvamModel: t.sarvamModel || "bulbul:v3",
      useSarvam: true,
      styleNote: `${t.name ?? "a teacher"}, a ${t.style ?? "warm"} Indian primary school teacher`,
      rate: t.rate,
      pitch: t.pitch,
    };
  };

  const speak = (lines, opts) => {
    cancelRef.current?.();
    s().setSpeaking(true);
    const phase = opts?.phase ?? s().phase;
    const speaker = opts?.speaker ?? s().config?.teacher?.name ?? "Teacher";
    cancelRef.current = speakLines(lines, {
      ...teacherVoice(),
      ...opts,
      onLineStart: (line, i) => {
        s().setSpeaking(true);
        const meta = {
          utteranceId: opts?.utteranceId || `utt-${phase}-${opts?.segmentIndex != null ? opts.segmentIndex + '-' : ''}${i}-${Date.now()}`,
          phase,
          lineIndex: i,
          language: opts?.language || s().config?.language || "en-IN",
          chunkIndex: i,
          totalChunks: lines.length,
          isCue: !!opts?.isCue,
          cueDescription: opts?.cueDescription || "",
        };
        s().setCaption(line, speaker, meta);
        opts?.onLineStart?.(line, i);
        const st = s();
        const p = lessonProgress(st.lesson, st.phase, st.segmentIndex, lineProgressRef.current);
        if (p != null) st.setProgress(p);
      },
      onDone: (finished) => {
        s().setSpeaking(false);
        if (finished) opts?.onDone?.();
      },
    });
  };

  // Save the current spot, run an interruption phase, restore later.
  const saveSpot = () => {
    const st = s();
    interruptSaveRef.current = {
      phase: ["break", "doubt", "doubtWait", "paused", "attention", "sleepy", "immersive"].includes(st.phase)
        ? "teaching"
        : st.phase,
      segmentIndex: st.segmentIndex,
      line: lineProgressRef.current,
    };
  };

  const restoreSpot = () => {
    const st = s();
    const saved = interruptSaveRef.current ?? { phase: "recap", segmentIndex: st.segmentIndex, line: 0 };
    interruptSaveRef.current = null;
    lineProgressRef.current = saved.line;
    const seg = st.lesson?.segments?.[saved.segmentIndex];
    if (saved.phase === "teaching" && seg) st.setBoard({ title: seg.heading, lines: [] });
    st.setSegmentIndex(saved.segmentIndex);
    st.setPhase(saved.phase);
  };

  // Move to a phase, but detour through a break first if one is due.
  const goTo = (phase, segmentIndex = s().segmentIndex) => {
    lineProgressRef.current = 0;
    const inBreakablePhase = ["teaching", "peerQuestion", "recap", "quiz"].includes(phase);
    if (inBreakablePhase && Date.now() >= nextBreakAtRef.current) {
      s().setResumePoint({ phase, segmentIndex });
      s().setBreakEndsAt(Date.now() + BREAK_SECONDS * 1000);
      s().setPhase("break");
      return;
    }
    s().setSegmentIndex(segmentIndex);
    s().setPhase(phase);
  };

  // boardPoints may be [{text, afterSentence}] (new) or plain strings (fallback)
  const normalizePoints = (points, sentenceCount) =>
    (points ?? []).map((p, i) =>
      typeof p === "string"
        ? { text: p, afterSentence: Math.floor((i * sentenceCount) / Math.max(1, points.length)) }
        : p
    );

  // ------------------------------------------------------------------
  // Whole-lesson voice preload: as soon as the plan arrives, every planned
  // line (teacher AND each classmate's voice) is generated into the cache in
  // the background — playback is then instant; only live doubts wait.
  // ------------------------------------------------------------------
  const lessonForWarmup = useLessonStore((st) => st.lesson);
  useEffect(() => {
    const l = lessonForWarmup;
    if (!l) return;
    const st = s();
    const names = st.config?.studentNames ?? [];
    const name = st.config?.userName ?? "dear";
    const tv = teacherVoice();
    const tasks = [{ lines: l.intro, opts: tv }];
    (l.segments ?? []).forEach((seg) => {
      tasks.push({ lines: seg.sentences, opts: tv });
      if (seg.peerQuestion) {
        const who = Math.min(Math.max(seg.peerQuestion.studentIndex ?? 0, 0), Math.max(0, names.length - 1));
        tasks.push({ lines: [seg.peerQuestion.question], opts: childVoice(who) });
        tasks.push({ lines: seg.peerQuestion.answer, opts: tv });
      }
    });
    tasks.push({ lines: l.doubtSolution?.spoken ?? [], opts: tv });
    tasks.push({ lines: l.recap, opts: tv });
    (l.quiz ?? []).forEach((q, i) => {
      const right = q.options?.[q.correctIndex] ?? q.answer;
      tasks.push({
        lines: [
          `Quiz time! Question ${i + 1}: ${q.question}`,
          `Good try! The right answer is: ${right}.`,
        ],
        opts: tv,
      });
    });
    tasks.push({
      lines: [
        "Tick the right answer on the board!",
        "Correct! Very well done, superstar!",
        l.goodbye,
        `Yes ${name}? What is your question, my dear?`,
        "That's a wonderful question! Let me think.",
        "Hmm, let me explain it another way!",
        `So ${name}, is your doubt clear now?`,
        `Wonderful, ${name}! Never be afraid to ask questions.`,
      ],
      opts: tv,
    });
    // classmate reactions in every student's own voice
    names.forEach((_, idx) => tasks.push({ lines: CLASSMATE_REACTIONS, opts: childVoice(idx) }));
    return warmSpeechCache(tasks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonForWarmup]);

  // ------------------------------------------------------------------
  // Phase scripts
  // ------------------------------------------------------------------
  const phase = useLessonStore((st) => st.phase);
  const segmentIndex = useLessonStore((st) => st.segmentIndex);
  const lesson = useLessonStore((st) => st.lesson);
  const pendingDoubt = useLessonStore((st) => st.pendingDoubt);
  const userHandRaised = useLessonStore((st) => st.userHandRaised);
  const appMode = useLessonStore((st) => st.appMode);

  useEffect(() => {
    if (!lesson) return;
    const st = s();
    const startLine = lineProgressRef.current;
    const teacher = st.config?.teacher?.name ?? "Teacher";
    const track = (line, i) => {
      lineProgressRef.current = startLine + i;
    };

    if (phase === "intro") {
      const introLines = Array.isArray(lesson.intro)
        ? lesson.intro
        : typeof lesson.intro === "string"
          ? [lesson.intro]
          : ["Welcome to class today! Let us explore together."];
      if (startLine === 0) {
        st.setBoard({ title: lesson.title || "Classroom Lesson", lines: [] });
        performanceEngine.startSession(st.config || {});
        const learnerId = st.learnerId || "L_aarav_G3";
        submitEvidence({
          learnerId,
          conceptId: lesson.segments?.[0]?.concept_id || "C_SUN_SOURCE",
          type: "lesson_run_started",
          value: { lessonTitle: lesson.title || "Classroom Lesson", pathVersion: lesson.provenance?.pathVersion || 1 },
          metadata: { provenance: lesson.provenance },
        });
      }
      st.setBoardFocus(false);
      if (nextBreakAtRef.current === Infinity) {
        const mins = st.config?.breakEveryMinutes ?? 10;
        nextBreakAtRef.current = Date.now() + mins * 60 * 1000;
        st.setSessionEndsAt(Date.now() + (st.config?.sessionMinutes ?? 20) * 60 * 1000);
      }
      speak(introLines.slice(startLine), {
        speaker: teacher,
        onLineStart: track,
        onDone: () => goTo("teaching", 0),
      });
    }

    if (phase === "teaching") {
      const segs = Array.isArray(lesson.segments) ? lesson.segments : [];
      const seg = segs[segmentIndex] || segs[0];
      if (!seg) return goTo("recap");
      if (startLine === 0) {
        st.setBoard({ title: seg.heading || "Concept", lines: [] });
        const learnerId = st.learnerId || "L_aarav_G3";
        submitEvidence({
          learnerId,
          conceptId: seg.concept_id || seg.conceptId || `C_SEG_${segmentIndex + 1}`,
          type: "segment_started",
          value: { segmentIndex, heading: seg.heading || "Concept" },
          metadata: { visual: seg.visual },
        });
      }
      st.setBoardAnim(seg.visual ?? null); // animated concept for this segment
      st.setBoardFocus(false);
      const sentences = Array.isArray(seg.sentences)
        ? seg.sentences
        : typeof seg.teacherSpoken === "string"
          ? [seg.teacherSpoken]
          : ["Let us explore " + (seg.heading || "this concept") + "."];
      const points = normalizePoints(seg.boardPoints, sentences.length);
      speak(sentences.slice(startLine), {
        speaker: teacher,
        onLineStart: (line, i) => {
          track(line, i);
          const abs = startLine + i;
          // reveal every board point whose sentence has arrived — true sync
          let revealed = s().board.lines.length;
          while (revealed < points.length && points[revealed].afterSentence <= abs) {
            s().addBoardLine("• " + points[revealed].text);
            revealed++;
          }
        },
        onDone: () => goTo("peerQuestion"),
      });
    }

    if (phase === "peerQuestion") {
      const segs = Array.isArray(lesson.segments) ? lesson.segments : [];
      const seg = segs[segmentIndex] || segs[0];
      const pq = seg?.peerQuestion;
      const names = st.config?.studentNames ?? [];
      if (!pq) return advanceAfterSegment();
      const who = Math.min(Math.max(pq.studentIndex ?? 0, 0), Math.max(0, names.length - 1));
      const childName = names[who] ?? "A classmate";
      st.setRaisedHandStudent(who);
      const qText = typeof pq.question === "string" ? pq.question : "Teacher, why does this happen?";
      const ansLines = Array.isArray(pq.answer) ? pq.answer : [pq.answer || "That is a wonderful question!"];
      speak([qText], {
        ...childVoice(who),
        speaker: childName,
        onDone: () => {
          s().setRaisedHandStudent(-1);
          speak(ansLines, { speaker: teacher, onDone: advanceAfterSegment });
        },
      });
    }

    if (phase === "whiteboard") {
      const sol = lesson.doubtSolution;
      const spokenLines = Array.isArray(sol?.spoken)
        ? sol.spoken
        : typeof sol?.teacherSpoken === "string"
          ? [sol.teacherSpoken]
          : [];
      const boardSteps = Array.isArray(sol?.boardSteps)
        ? sol.boardSteps
        : typeof sol?.whiteboardText === "string"
          ? sol.whiteboardText.split("\n").filter(Boolean)
          : [];
      if (!spokenLines.length) return goTo("recap");
      if (startLine === 0) st.setBoard({ title: "Let's solve your doubt! ✏️", lines: [] });
      st.setBoardAnim(null);
      st.setBoardFocus(true);
      const per = Math.max(1, Math.ceil(spokenLines.length / Math.max(1, boardSteps.length)));
      speak(spokenLines.slice(startLine), {
        speaker: teacher,
        onLineStart: (line, i) => {
          track(line, i);
          const abs = startLine + i;
          const stepIdx = Math.floor(abs / per);
          const revealed = s().board.lines.length;
          if (stepIdx >= revealed && boardSteps[revealed]) {
            s().addBoardLine(`${revealed + 1}. ${stripNum(boardSteps[revealed])}`);
          }
        },
        onDone: () => {
          s().setBoardFocus(false);
          goTo("recap");
        },
      });
    }

    if (phase === "recap") {
      if (startLine === 0) st.setBoard({ title: "What we learned today ⭐", lines: [] });
      st.setBoardAnim(null);
      st.setBoardFocus(false);
      const recapLines = Array.isArray(lesson.recap)
        ? lesson.recap
        : typeof lesson.recap === "string"
          ? [lesson.recap]
          : ["What a wonderful session we had today! Always stay curious."];
      speak(recapLines.slice(startLine), {
        speaker: teacher,
        onLineStart: track,
        onDone: () => goTo("quiz"),
      });
    }

    if (phase === "quiz") {
      // Interactive quiz: each question with options becomes a tickable MCQ on
      // the whiteboard; the child answers before the teacher reveals anything.
      // lineProgressRef holds the QUESTION index here, so breaks/doubts resume
      // at the same question.
      if (startLine === 0) st.setBoard({ title: "Quiz Time! 🎉", lines: [] });
      st.setBoardAnim(null);
      askQuizQuestion(startLine);
    }

    if (phase === "break") {
      const breakText = "Break time! Stretch, blink, and drink some water. 🧘";
      st.setCaption(breakText, teacher, {
        utteranceId: `break-${Date.now()}`,
        phase: "break",
        isCue: true,
        cueDescription: "School bell rings for break time",
      });
      st.triggerVisualAlert({
        id: `alert-break-${Date.now()}`,
        title: "🔔 Break Time!",
        message: "Take a deep breath and stretch! Class resumes shortly.",
        type: "break",
      });
      const t = setTimeout(() => {
        st.clearVisualAlert();
        resumeFromBreak();
      }, Math.max(0, (st.breakEndsAt ?? 0) - Date.now()));
      return () => clearTimeout(t);
    }

    if (phase === "end") {
      st.setProgress(1);
      const endText = "Class dismissed! Great job today. 🌟";
      st.setCaption(endText, teacher, {
        utteranceId: `end-${Date.now()}`,
        phase: "end",
        isCue: true,
        cueDescription: "Class dismissed",
      });
      st.triggerVisualAlert({
        id: `alert-end-${Date.now()}`,
        title: "🌟 Class Dismissed!",
        message: "Great job today! You've completed the lesson.",
        type: "info",
      });
    }

    if (phase === "dashboard") {
      cancelRef.current?.();
      stopSpeech();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, segmentIndex, lesson]);

  // ------------------------------------------------------------------
  // Interactive quiz (MCQ on the whiteboard)
  // ------------------------------------------------------------------
  const askQuizQuestion = (i) => {
    const st = s();
    const teacher = st.config?.teacher?.name ?? "Teacher";
    const quiz = st.lesson?.quiz ?? [];
    if (i >= quiz.length) {
      const learnerId = st.learnerId || "L_aarav_G3";
      submitEvidence({
        learnerId,
        conceptId: quiz[0]?.concept_id || "C_ASSESSMENT",
        type: "quiz_completed",
        value: { totalQuestions: quiz.length },
      });
      // Non-blocking trigger of adaptive recalculation
      fetch(`/api/learners/${learnerId}/recalculate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conceptId: quiz[0]?.concept_id || "C_ASSESSMENT" }),
      }).catch(() => { });

      speak([st.lesson.goodbye], {
        speaker: teacher,
        onDone: () => {
          submitEvidence({
            learnerId,
            conceptId: quiz[0]?.concept_id || "C_ASSESSMENT",
            type: "lesson_completed",
            value: { completedAt: new Date().toISOString() },
          });
          const report = performanceEngine.generateReport(st.lesson);
          s().setActiveReport(report);
          s().setReportModalOpen(true);
          s().setPhase("end");
        },
      });
      return;
    }
    lineProgressRef.current = i;
    const q = quiz[i];
    let options = (q.options ?? []).map((o) => String(o).trim()).filter(Boolean);
    let correct;

    if (options.length >= 2) {
      correct = Number.isInteger(q.correctIndex) ? q.correctIndex : options.indexOf(q.answer);
      correct = Math.min(Math.max(correct, 0), options.length - 1);
    } else {
      // The plan came without options (older plan / fallback provider) —
      // synthesize choices so the teacher ALWAYS stops and waits for a tick.
      const distractors = quiz
        .filter((_, j) => j !== i)
        .map((x) => String(x.answer ?? "").trim())
        .filter((x) => x && x !== q.answer);
      options = shuffled([q.answer, ...distractors, "Something else!"].slice(0, 3), i);
      correct = Math.max(0, options.indexOf(q.answer));
    }

    const spokenChoices = options.map((opt, idx) => `Option ${["A", "B", "C", "D", "E"][idx] || idx + 1}: ${opt}`).join(". ");
    speak([`Quiz time! Question ${i + 1}: ${q.question}`, spokenChoices, "Choose Option A, B, C, or D, or tick your answer on the board!"], {
      speaker: teacher,
      onDone: () => s().setMcq({
        question: q.question,
        options,
        correct,
        picked: null,
        index: i,
        concept_id: q.concept_id || q.conceptId || "C_ASSESSMENT",
      }),
    });
  };

  // React to the child ticking an option: feedback, then the next question.
  const mcq = useLessonStore((st) => st.mcq);
  useEffect(() => {
    if (!mcq || mcq.picked == null) return;
    const teacher = s().config?.teacher?.name ?? "Teacher";
    const right = mcq.picked === mcq.correct;
    performanceEngine.recordQuizAnswer(mcq, mcq.picked, right);

    // Non-blocking evidence capture for Phase 06 & 16
    const learnerId = s().learnerId || "L_aarav_G3";
    submitEvidence({
      learnerId,
      conceptId: mcq.concept_id || "C_ASSESSMENT",
      type: "quiz_answer",
      value: { correct: right, picked: mcq.picked, correctIndex: mcq.correct },
      metadata: { question: mcq.question, options: mcq.options },
    });

    const lines = right
      ? ["Correct! Very well done, superstar!"]
      : [`Good try! The right answer is: ${mcq.options[mcq.correct]}.`];
    speak(lines, {
      speaker: teacher,
      onDone: () => {
        s().setMcq(null);
        if (s().phase === "quiz") askQuizQuestion(mcq.index + 1);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mcq?.picked]);

  // If an interruption (doubt/break/pause) pulls us out of the quiz, drop the
  // open MCQ — resuming re-asks the same question cleanly.
  useEffect(() => {
    if (phase !== "quiz" && s().mcq) s().setMcq(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const advanceAfterSegment = () => {
    const st = s();
    const next = st.segmentIndex + 1;
    if (next < st.lesson.segments.length) return goTo("teaching", next);
    const hasDoubt = st.lesson.doubtSolution?.spoken?.length > 0;
    goTo(hasDoubt ? "whiteboard" : "recap");
  };

  const resumeFromBreak = () => {
    const st = s();
    if (st.phase !== "break") return;
    const mins = st.config?.breakEveryMinutes ?? 10;
    nextBreakAtRef.current = Date.now() + mins * 60 * 1000;
    st.setBreakEndsAt(null);
    const rp = st.resumePoint ?? { phase: "recap", segmentIndex: st.segmentIndex };
    st.setResumePoint(null);
    st.setSegmentIndex(rp.segmentIndex);
    st.setPhase(rp.phase);
  };

  // ------------------------------------------------------------------
  // Doubt-safe participation:
  // hand raised → class pauses, teacher calls YOUR name and waits →
  // you ask → AI answers → "Is your doubt clear?" → yes: praise + classmate
  // reaction; no: re-explained differently → resume at the exact sentence.
  // ------------------------------------------------------------------
  useEffect(() => {
    const st = s();
    if (!lesson) return;
    const name = st.config?.userName ?? "dear";

    if (userHandRaised && !pendingDoubt && !["doubtWait", "doubt", "break", "paused", "immersive", "end", "attention", "sleepy"].includes(st.phase)) {
      saveSpot();
      cancelRef.current?.();
      stopSpeech();
      st.setPhase("doubtWait");
      speak([`Yes ${name}? What is your question, my dear?`], {
        ...teacherVoice(),
        speaker: st.config?.teacher?.name,
      });
    }

    if (!userHandRaised && st.phase === "doubtWait" && !pendingDoubt) {
      // student changed their mind
      cancelRef.current?.();
      stopSpeech();
      restoreSpot();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userHandRaised]);

  useEffect(() => {
    if (!pendingDoubt || !lesson) return;
    const st = s();
    if (st.phase === "doubt") return;
    if (!interruptSaveRef.current) saveSpot(); // doubt typed without hand-raise path

    cancelRef.current?.();
    stopSpeech();
    st.setPhase("doubt");
    doubtAttemptsRef.current = 0;
    lastDoubtRef.current = pendingDoubt;
    answerCurrentDoubt(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDoubt]);

  const answerCurrentDoubt = async (reexplain) => {
    const st = s();
    const teacher = st.config?.teacher?.name ?? "Teacher";
    const name = st.config?.userName ?? "dear";
    const topic = st.config?.topic ?? "our lesson";
    doubtAttemptsRef.current += 1;

    // ── Tier 1: Client-side instant content filter ───────────────────────────
    // Catches obvious bad words before any API call — instant response, no cost.
    const filterResult = clientSideCheck(lastDoubtRef.current);
    if (filterResult.flagged) {
      // Show classroom rules board immediately
      s().setBoard({
        title: "📋 Classroom Rules", lines: [
          "✦ Kind words only",
          "✦ Respect everyone",
          "✦ Questions about learning only",
          "✦ Be the best YOU!",
        ]
      });
      s().setBoardFocus(true);
      speak(filterResult.responses, {
        ...teacherVoice(),
        speaker: teacher,
        onDone: () => {
          const redirect = filterResult.returnLine || `Now, let us get back to our lesson on ${topic}!`;
          speak([redirect], {
            ...teacherVoice(),
            speaker: teacher,
            onDone: () => {
              s().setBoardFocus(false);
              s().setBoard({ title: "", lines: [] });
              finishDoubt();
            },
          });
        },
      });
      return; // Do NOT call the AI — don't expose bad content to the API
    }

    // Non-blocking evidence capture for Phase 06
    const learnerId = st.learnerId || "L_aarav_G3";
    submitEvidence({
      learnerId,
      conceptId: "C_SOLAR_01",
      type: reexplain ? "reexplanation_requested" : "doubt_asked",
      value: { attempt: doubtAttemptsRef.current },
      metadata: { doubtText: lastDoubtRef.current, reexplain: Boolean(reexplain) },
    });

    // Start AI fetch in parallel with acknowledgement line — reduces latency
    const answerPromise = askDoubt(lastDoubtRef.current, st.config, {
      studentName: name,
      reexplain,
    });

    speak([reexplain ? "Hmm, let me explain it another way!" : "That's a wonderful question! Let me think."], {
      ...teacherVoice(),
      speaker: teacher,
      onDone: async () => {
        try {
          const { data } = await answerPromise;
          const steps = data.boardSteps ?? [];
          const isOffTopic = Boolean(data.isOffTopic);
          const isInappropriate = isAIFlaggedInappropriate(data);
          const returnLine = (data.returnLine || "").trim();

          // ── Tier 2: AI-flagged inappropriate content ─────────────────────
          if (isInappropriate) {
            s().setBoard({
              title: "📋 Classroom Rules", lines: [
                "✦ Kind words only",
                "✦ Respect everyone",
                "✦ Questions about learning only",
                "✦ Be the best YOU!",
              ]
            });
            s().setBoardFocus(true);
            // AI already generated the teacher warning in data.spoken
            speak(data.spoken?.length ? data.spoken : [
              "Oh dear, that is not something we discuss in our classroom.",
              "We always use kind, respectful words here — that is our golden rule.",
              "I know you are a wonderful student — let us show that now!",
            ], {
              ...teacherVoice(),
              speaker: teacher,
              onDone: () => {
                const redirect = returnLine || `Now, let us get back to our exciting lesson on ${topic}!`;
                speak([redirect], {
                  ...teacherVoice(),
                  speaker: teacher,
                  onDone: () => {
                    s().setBoardFocus(false);
                    s().setBoard({ title: "", lines: [] });
                    finishDoubt();
                  },
                });
              },
            });
            return;
          }

          // ── Off-topic: information about the doubt + smooth return ────────
          if (isOffTopic) {
            const infoLine = data.spoken?.[0] || "Quick note on your question";
            s().setBoard({
              title: "📌 Quick Note",
              lines: [
                infoLine,
                `👉 Back to class: ${topic}`,
              ],
            });
            s().setBoardFocus(true);
            speak(data.spoken, {
              ...teacherVoice(),
              speaker: teacher,
              onDone: () => {
                const redirect = returnLine || `Now, let us get back to our lesson on ${topic}!`;
                speak([redirect], {
                  ...teacherVoice(),
                  speaker: teacher,
                  onDone: () => {
                    s().setBoardFocus(false);
                    s().setBoard({ title: "", lines: [] });
                    finishDoubt();
                  },
                });
              },
            });
            return;
          }

          // ── On-topic: full answer + board steps + clarity check ──────────
          if (steps.length) {
            s().setBoard({ title: `${name}'s question ✋`, lines: [] });
            s().setBoardFocus(true);
          }
          const per = Math.max(1, Math.ceil(data.spoken.length / Math.max(1, steps.length)));
          speak(data.spoken, {
            ...teacherVoice(),
            speaker: teacher,
            onLineStart: (line, i) => {
              const stepIdx = Math.floor(i / per);
              const revealed = s().board.lines.length;
              if (steps.length && stepIdx >= revealed && steps[revealed]) {
                s().addBoardLine(`${revealed + 1}. ${stripNum(steps[revealed])}`);
              }
            },
            onDone: () => {
              speak([`So ${name}, is your doubt clear now?`], {
                ...teacherVoice(),
                speaker: teacher,
                onDone: () => s().setDoubtCheck({ attempts: doubtAttemptsRef.current }),
              });
            },
          });
        } catch {
          speak(["Hmm, I could not hear that properly. Let us continue, and you can ask me again!"], {
            ...teacherVoice(),
            speaker: teacher,
            onDone: finishDoubt,
          });
        }
      },
    });
  };

  const answerDoubtCheck = (isClear) => {
    const st = s();
    st.setDoubtCheck(null);
    const teacher = st.config?.teacher?.name ?? "Teacher";
    const name = st.config?.userName ?? "dear";

    if (isClear) {
      speak([`Wonderful, ${name}! You understood it brilliantly. Never be afraid to ask questions!`], {
        ...teacherVoice(),
        speaker: teacher,
        onDone: finishDoubt,
      });
    } else if (doubtAttemptsRef.current < 2) {
      answerCurrentDoubt(true);
    } else {
      speak([`No problem, ${name}. Some ideas take time — we will explore this again after class, I promise!`], {
        ...teacherVoice(),
        speaker: teacher,
        onDone: finishDoubt,
      });
    }
  };

  const finishDoubt = () => {
    const st = s();
    st.setBoardFocus(false);
    st.setPendingDoubt(null);
    st.clearUserHand();
    st.setDoubtCheck(null);
    lastDoubtRef.current = "";
    restoreSpot();
  };

  // ------------------------------------------------------------------
  // User pause / resume (leave and come back later)
  // ------------------------------------------------------------------
  const pauseClass = () => {
    const st = s();
    if (!st.lesson || ["paused", "break", "end", "dashboard", "sleepy", "attention"].includes(st.phase)) return;
    saveSpot();
    cancelRef.current?.();
    stopSpeech();
    st.setPhase("paused");
    st.setCaption("Class paused. Come back whenever you are ready! ⏸", st.config?.teacher?.name);
  };

  const resumeClass = () => {
    if (s().phase !== "paused") return;
    restoreSpot();
  };

  // ------------------------------------------------------------------
  // Attention-aware teaching: if the webcam sees no face for a while
  // during teaching, the teacher stops and calls you by name.
  // ------------------------------------------------------------------
  useEffect(() => {
    const id = setInterval(() => {
      const st = s();
      if (!st.lesson || st.appMode !== "classroom") return;
      if (!["intro", "teaching", "peerQuestion", "recap", "quiz"].includes(st.phase)) return;
      if (!gestureState.enabled || !gestureState.lastFaceAt) return;
      const now = Date.now();
      if (now - gestureState.lastFaceAt < ATTENTION_AFTER_MS) return;
      if (now < attentionCooldownRef.current) return;
      attentionCooldownRef.current = now + ATTENTION_COOLDOWN_MS;

      const name = st.config?.userName ?? "dear";
      saveSpot();
      cancelRef.current?.();
      stopSpeech();
      st.setPhase("attention");
      speak([`${name}? Are you with me? Come back, we are learning something amazing!`], {
        speaker: st.config?.teacher?.name,
        onDone: restoreSpot,
      });
    }, 2500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------------
  // Sleepiness-aware pacing: if eyes are closed continuously for 3.5s+
  // during a speaking phase, pause and politely prompt the student by name.
  // ------------------------------------------------------------------
  const handleSleepinessAlert = () => {
    const st = s();
    if (!st.lesson || st.appMode !== "classroom") return;
    if (st.phase === "sleepy") return; // already speaking alert
    if (!["intro", "teaching", "peerQuestion", "recap", "quiz"].includes(st.phase)) return;
    const now = Date.now();
    if (now < sleepyCooldownRef.current) return;
    sleepyCooldownRef.current = now + SLEEPINESS_COOLDOWN_MS;

    const name = st.config?.userName || "Aarav";
    saveSpot();
    cancelRef.current?.();
    stopSpeech();
    st.setSpeaking(false);
    st.setPhase("sleepy");
    gestureState.isSleepy = false;

    speak([`${name}, are you feeling sleepy? Let's stay focused and learn together!`], {
      ...teacherVoice(),
      speaker: st.config?.teacher?.name ?? "Teacher",
      isCue: true,
      cueDescription: "Gentle sleepiness prompt",
      onDone: () => {
        gestureState.isSleepy = false;
        sleepyCooldownRef.current = Date.now() + 500;
        restoreSpot();
      },
    });
  };

  useEffect(() => {
    const onSleepy = () => {
      handleSleepinessAlert();
    };
    gestureEvents.addEventListener("sleepiness-detected", onSleepy);

    const pollId = setInterval(() => {
      if (gestureState.isSleepy) {
        handleSleepinessAlert();
      }
    }, 500);

    return () => {
      gestureEvents.removeEventListener("sleepiness-detected", onSleepy);
      clearInterval(pollId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------------
  // Immersive Study (solar module): pause on entry, resume on exit.
  // ------------------------------------------------------------------
  const solarSaveRef = useRef(null);
  useEffect(() => {
    const st = s();
    if (appMode === "solar") {
      if (!lesson) return;
      solarSaveRef.current = {
        phase: ["break", "doubt", "doubtWait", "paused", "attention", "sleepy", "immersive"].includes(st.phase)
          ? "teaching"
          : st.phase,
        segmentIndex: st.segmentIndex,
        line: lineProgressRef.current,
      };
      cancelRef.current?.();
      stopSpeech();
      st.setSpeaking(false);
      st.setCaption("", "");
      st.setPhase("immersive");
    } else if (appMode === "classroom" && solarSaveRef.current) {
      const saved = solarSaveRef.current;
      solarSaveRef.current = null;
      stopSpeech();
      lineProgressRef.current = saved.line;
      const seg = st.lesson?.segments?.[saved.segmentIndex];
      if (saved.phase === "teaching" && seg) st.setBoard({ title: seg.heading, lines: [] });
      st.setSegmentIndex(saved.segmentIndex);
      st.setPhase(saved.phase);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appMode]);

  // ------------------------------------------------------------------
  // E06: Voice-First Lesson Navigation Actions
  // ------------------------------------------------------------------
  const repeatLastExplanation = () => {
    const st = s();
    if (!st.lesson || ["paused", "break", "end", "dashboard"].includes(st.phase)) return;
    const teacher = st.config?.teacher?.name ?? "Teacher";

    if (st.phase === "teaching") {
      const seg = st.lesson.segments[st.segmentIndex];
      if (!seg) return;
      const curLine = lineProgressRef.current;
      const sentence = seg.sentences[curLine] || seg.sentences[0] || seg.heading;
      cancelRef.current?.();
      stopSpeech();
      speak([sentence], {
        speaker: teacher,
        onDone: () => {
          const remaining = seg.sentences.slice(curLine + 1);
          if (remaining.length > 0) {
            speak(remaining, {
              speaker: teacher,
              onLineStart: (line, i) => {
                lineProgressRef.current = curLine + 1 + i;
              },
              onDone: () => goTo("peerQuestion"),
            });
          } else {
            goTo("peerQuestion");
          }
        },
      });
    } else if (st.phase === "intro") {
      const curLine = lineProgressRef.current;
      const sentence = st.lesson.intro[curLine] || st.lesson.intro[0];
      cancelRef.current?.();
      stopSpeech();
      speak([sentence], {
        speaker: teacher,
        onDone: () => goTo("teaching", 0),
      });
    } else if (st.phase === "recap") {
      const curLine = lineProgressRef.current;
      const sentence = st.lesson.recap[curLine] || st.lesson.recap[0];
      cancelRef.current?.();
      stopSpeech();
      speak([sentence], {
        speaker: teacher,
        onDone: () => goTo("quiz"),
      });
    } else if (st.phase === "quiz" && st.mcq) {
      readQuizQuestionVoice();
    }
  };

  const setSpeechPace = (pace) => {
    const clamped = Math.min(1.4, Math.max(0.65, parseFloat(pace) || 0.85));
    const st = s();
    if (st.config) {
      st.setConfig({
        ...st.config,
        teacher: {
          ...st.config.teacher,
          rate: clamped,
        },
      });
    }
    const msg = `Speech pace set to ${clamped}x.`;
    st.setCaption(msg, st.config?.teacher?.name || "Teacher", { isCue: true, cueDescription: msg });
  };

  const explainMoreSimply = () => {
    const st = s();
    if (!st.lesson || ["paused", "break", "end", "dashboard"].includes(st.phase)) return;
    const teacher = st.config?.teacher?.name ?? "Teacher";
    const seg = st.lesson.segments?.[st.segmentIndex];
    const heading = seg?.heading || "Today's concept";
    const simpleSummary = seg?.boardPoints?.[0]?.text || seg?.sentences?.[0] || "Let's take it step by step!";

    cancelRef.current?.();
    stopSpeech();
    speak([`Let's make this extra simple: ${heading}. ${simpleSummary}`], {
      speaker: teacher,
      onDone: () => {
        if (st.phase === "teaching" && seg) {
          const remaining = seg.sentences.slice(lineProgressRef.current);
          if (remaining.length > 0) {
            speak(remaining, {
              speaker: teacher,
              onLineStart: (line, i) => {
                lineProgressRef.current += i;
              },
              onDone: () => goTo("peerQuestion"),
            });
          } else {
            goTo("peerQuestion");
          }
        }
      },
    });
  };

  const describeWhiteboardVoice = () => {
    const st = s();
    if (!st.lesson || ["paused", "break", "end", "dashboard"].includes(st.phase)) {
      return { hasData: false, text: "The classroom session is not currently active." };
    }
    const teacher = st.config?.teacher?.name ?? "Teacher";
    const seg = st.lesson.segments?.[st.segmentIndex];
    const descResult = describeWhiteboardData({
      board: st.board,
      boardAnim: st.boardAnim,
      boardSteps: st.lesson.doubtSolution?.boardSteps,
      phase: st.phase,
      segmentHeading: seg?.heading,
    });

    cancelRef.current?.();
    stopSpeech();
    speak([descResult.text], {
      speaker: teacher,
      onDone: () => {
        if (st.phase === "teaching" && seg) {
          const remaining = seg.sentences.slice(lineProgressRef.current);
          if (remaining.length > 0) {
            speak(remaining, {
              speaker: teacher,
              onLineStart: (line, i) => {
                lineProgressRef.current += i;
              },
              onDone: () => goTo("peerQuestion"),
            });
          }
        }
      },
    });

    return descResult;
  };

  const readQuizQuestionVoice = () => {
    const st = s();
    const teacher = st.config?.teacher?.name ?? "Teacher";
    if (st.phase !== "quiz" || !st.mcq) {
      speak(["We are not in a quiz right now."], { speaker: teacher });
      return;
    }
    const prompt = formatQuizSpokenPrompt(st.mcq.question, st.mcq.options);
    cancelRef.current?.();
    stopSpeech();
    speak([prompt], { speaker: teacher });
  };

  const selectQuizOptionVoice = (input) => {
    const st = s();
    const teacher = st.config?.teacher?.name ?? "Teacher";
    if (st.phase !== "quiz" || !st.mcq) {
      speak(["There is no quiz question active right now."], { speaker: teacher });
      return { success: false, reason: "No active quiz" };
    }

    const match = matchQuizOption(input, st.mcq.options);
    if (match.status === "MATCHED") {
      speak([`You chose Option ${match.optionLetter}: ${match.optionText}.`], {
        speaker: teacher,
        onDone: () => {
          st.answerMcq(match.selectedIndex);
        },
      });
      return { success: true, match };
    }

    if (match.status === "AMBIGUOUS") {
      const choices = st.mcq.options.map((opt, i) => `Option ${["A", "B", "C", "D"][i] || i + 1}: ${opt}`).join(". ");
      speak([`I heard that, but it matches multiple choices. Let me read them again: ${choices}. Please say Option A, Option B, Option C, or Option D.`], {
        speaker: teacher,
      });
      return { success: false, ambiguous: true, match };
    }

    const choices = st.mcq.options.map((opt, i) => `Option ${["A", "B", "C", "D"][i] || i + 1}: ${opt}`).join(". ");
    speak([`I didn't recognize that option. The choices are: ${choices}. Please say Option A, Option B, Option C, or Option D.`], {
      speaker: teacher,
    });
    return { success: false, reason: "No match", match };
  };

  // Cleanup on unmount
  useEffect(
    () => () => {
      cancelRef.current?.();
      stopSpeech();
    },
    []
  );

  return {
    resumeFromBreak,
    pauseClass,
    resumeClass,
    answerDoubtCheck,
    repeatLastExplanation,
    setSpeechPace,
    explainMoreSimply,
    describeWhiteboardVoice,
    readQuizQuestionVoice,
    selectQuizOptionVoice,
  };
}
