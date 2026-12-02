import { create } from "zustand";
import { boardBridge } from "../lib/boardBridge";
import { fetchLesson } from "../lib/api";
import { normalizeLessonPlan } from "../lib/lessonNormalizer";
import { CURRICULUM, TEACHER_PRESETS, STUDENT_NAMES } from "../data/curriculum";

const getStored = (key, fallback) => {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const v = window.localStorage.getItem(key);
      return v !== null ? v : fallback;
    }
  } catch {
    // localStorage unavailable (private mode or SSR)
  }
  return fallback;
};

const setStored = (key, val) => {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, val);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

// Central lesson state. The engine (useLessonEngine) is the only writer of
// phase transitions; UI + 3D components read from here.
export const useLessonStore = create((set, get) => ({
  // ---- setup ----
  config: null, // { classLevel, subject, topic, teacher, studentNames, customDoubt, sessionMinutes, breakEveryMinutes }
  lesson: null, // AI lesson plan JSON
  error: null,

  // ---- learner intelligence (HR26-AI-01) ----
  learnerId: "L_aarav_G3",
  learnerModel: null,
  currentPath: null,
  pathVersion: 1,
  prediction: null,
  adaptationReason: null,
  knowledgeSnapshotId: null,

  setLearnerId: (learnerId) => set({ learnerId }),
  setLearnerModel: (learnerModel) => set({ learnerModel }),
  setCurrentPath: (currentPath) => set({ currentPath }),
  setPathVersion: (pathVersion) => set({ pathVersion }),
  setPrediction: (prediction) => set({ prediction }),
  setAdaptationReason: (adaptationReason) => set({ adaptationReason }),
  setKnowledgeSnapshotId: (knowledgeSnapshotId) => set({ knowledgeSnapshotId }),

  // ---- flow ----
  phase: "dashboard", // dashboard | loading | error | intro | teaching | peerQuestion | doubt | whiteboard | recap | quiz | break | end | attention | sleepy
  segmentIndex: 0,
  resumePoint: null, // saved {phase, segmentIndex} while in break/doubt

  // ---- live presentation state ----
  progress: 0, // exact lesson completion 0..1 (spoken lines done / planned)
  caption: "", // sentence currently being spoken
  captionSpeaker: "", // who is speaking (teacher or a classmate)
  speaking: false, // TTS active → drives teacher animation

  // ---- E03: Captions & Hearing-Access mode ----
  captionsEnabled: getStored("vidhyadrishti_captions_enabled", "true") !== "false",
  captionFontSize: getStored("vidhyadrishti_caption_font_size", "md"), // "sm" | "md" | "lg"
  captionContrast: getStored("vidhyadrishti_caption_contrast", "standard"), // "standard" | "high"
  captionPlacement: getStored("vidhyadrishti_caption_placement", "bottom"), // "bottom" | "top"
  hearingAccessMode: getStored("vidhyadrishti_hearing_access", "false") === "true",
  isBlindMode: false, // Default to false so standard/dwell sessions are never hijacked
  setBlindMode: (isBlindMode) => {
    setStored("vidhyadrishti_blind_mode", String(isBlindMode));
    if (isBlindMode) {
      setStored("vidhyadrishti_eyegaze_mode", "false");
      set({ isBlindMode: true, isEyeGazeMode: false });
    } else {
      set({ isBlindMode: false });
    }
  },
  toggleBlindMode: () =>
    set((s) => {
      const next = !s.isBlindMode;
      setStored("vidhyadrishti_blind_mode", String(next));
      if (next) {
        setStored("vidhyadrishti_eyegaze_mode", "false");
        return { isBlindMode: true, isEyeGazeMode: false };
      }
      return { isBlindMode: false };
    }),
  // Mobility Accessible Eye-Gaze Mode (Quadriplegia / Hand Immobility)
  isEyeGazeMode: getStored("vidhyadrishti_eyegaze_mode", "false") === "true",
  setEyeGazeMode: (isEyeGazeMode) => {
    setStored("vidhyadrishti_eyegaze_mode", String(isEyeGazeMode));
    if (isEyeGazeMode) {
      setStored("vidhyadrishti_blind_mode", "false");
      set({ isEyeGazeMode: true, isBlindMode: false });
    } else {
      set({ isEyeGazeMode: false });
    }
  },
  toggleEyeGazeMode: () =>
    set((s) => {
      const next = !s.isEyeGazeMode;
      setStored("vidhyadrishti_eyegaze_mode", String(next));
      if (next) {
        setStored("vidhyadrishti_blind_mode", "false");
        return { isEyeGazeMode: true, isBlindMode: false };
      }
      return { isEyeGazeMode: false };
    }),
  setLearningMode: (mode) => {
    if (mode === "blind") {
      setStored("vidhyadrishti_blind_mode", "true");
      setStored("vidhyadrishti_eyegaze_mode", "false");
      set({ isBlindMode: true, isEyeGazeMode: false });
    } else if (mode === "eyegaze") {
      setStored("vidhyadrishti_blind_mode", "false");
      setStored("vidhyadrishti_eyegaze_mode", "true");
      set({ isBlindMode: false, isEyeGazeMode: true });
    } else {
      setStored("vidhyadrishti_blind_mode", "false");
      setStored("vidhyadrishti_eyegaze_mode", "false");
      set({ isBlindMode: false, isEyeGazeMode: false });
    }
  },
  gazeCalibrated: getStored("vidhyadrishti_gaze_calibrated", "false") === "true",
  setGazeCalibrated: (gazeCalibrated) => {
    setStored("vidhyadrishti_gaze_calibrated", String(gazeCalibrated));
    set({ gazeCalibrated });
  },
  currentCaptionEvent: null, // { utteranceId, text, speaker, language, chunkIndex, totalChunks, phase, startMs, isCue, cueDescription }
  captionHistory: [], // array of CaptionEvent objects (ordered chronological lesson transcript)
  transcriptOpen: false,
  visualAlert: null, // { id, title, message, type: "break"|"quiz"|"info"|"warning" }

  board: { title: "", lines: [] }, // whiteboard content (current page)
  boardPages: [], // every finished page of this lesson — "My Whiteboard" notes
  boardAnim: null, // current segment's animated concept visual {kind, items, caption}
  raisedHandStudent: -1, // classmate index with hand up (peer question)
  boardFocus: false, // camera should frame the whiteboard
  boardOpen: false, // interactive (Excalidraw) whiteboard overlay is showing
  mcq: null, // live quiz question { question, options, correct, picked, index }

  // ---- immersive study (solar system module) ----
  appMode: "classroom", // classroom | solar
  solarMode: "choose", // choose | interact | tour
  selectedBody: null, // planet id for the info card
  tour: null, // AI-generated narration {stops:[{id,title,spoken,board}]}
  tourStep: 0,
  solarBoard: { title: "", lines: [] }, // teacher's floating text board in the tour
  solarEye: false, // 👁 AR mode: your webcam replaces space — touch the planets

  enterSolar: () => set({ appMode: "solar", solarMode: "choose", selectedBody: null, tourStep: 0 }),
  exitSolar: () => set({ appMode: "classroom", selectedBody: null, solarEye: false }),
  toggleSolarEye: () => set((s) => ({ solarEye: !s.solarEye })),
  setSolarMode: (solarMode) => set({ solarMode }),
  setSelectedBody: (selectedBody) => set({ selectedBody }),
  setTour: (tour) => set({ tour }),
  setTourStep: (tourStep) => set({ tourStep }),
  setSolarBoard: (solarBoard) => set({ solarBoard }),
  addSolarBoardLine: (line) =>
    set((s) => ({ solarBoard: { ...s.solarBoard, lines: [...s.solarBoard.lines, line] } })),

  // ---- doubt-safe participation ----
  doubtCheck: null, // {attempts} while "is your doubt clear?" popup is showing
  setDoubtCheck: (doubtCheck) => set({ doubtCheck }),

  // ---- student performance report engine ----
  activeReport: null,
  reportModalOpen: false,
  setActiveReport: (activeReport) => set({ activeReport }),
  setReportModalOpen: (reportModalOpen) => set({ reportModalOpen }),

  // ---- actions ----
  setConfig: (config) => set({ config }),
  setLesson: (lesson) => set({ lesson }),
  setPhase: (phase) => set({ phase }),
  startLessonSession: async ({ classLevel = 3, subject = "Science", topic = null, userName = "Explorer" } = {}) => {
    const chosenTopic = topic || CURRICULUM[subject]?.topics?.[classLevel]?.[0] || "The Solar System 🪐";
    const config = {
      userName,
      classLevel,
      subject,
      topic: chosenTopic,
      teacher: TEACHER_PRESETS[0],
      studentNames: STUDENT_NAMES.slice(0, 4),
      customDoubt: "",
      sessionMinutes: 20,
      breakEveryMinutes: 10,
    };
    set({ config, phase: "loading" });
    try {
      const { data } = await fetchLesson(config);
      set({ lesson: normalizeLessonPlan(data, chosenTopic), phase: "intro" });
    } catch (err) {
      console.warn("API lesson fetch failed, using fallback:", err.message);
      set({ lesson: normalizeLessonPlan(null, chosenTopic), phase: "intro" });
    }
  },
  setError: (error) => set({ error, phase: "error" }),
  setSegmentIndex: (segmentIndex) => set({ segmentIndex }),
  setCaption: (caption, captionSpeaker = "", meta = {}) =>
    set((s) => {
      const text = typeof caption === "string" ? caption : String(caption || "");
      const trimmed = text.trim();
      if (!trimmed) {
        return { caption: "", captionSpeaker: "", currentCaptionEvent: null };
      }
      const speaker = captionSpeaker || s.config?.teacher?.name || "Teacher";
      const phase = meta.phase || s.phase;
      const utteranceId = meta.utteranceId || `utt-${phase}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const evt = {
        utteranceId,
        text: trimmed,
        speaker,
        language: meta.language || s.config?.language || "en-IN",
        chunkIndex: meta.chunkIndex ?? 0,
        totalChunks: meta.totalChunks ?? 1,
        phase,
        startMs: Date.now(),
        isCue: !!meta.isCue,
        cueDescription: meta.cueDescription || "",
      };
      return {
        caption: trimmed,
        captionSpeaker: speaker,
        currentCaptionEvent: evt,
        captionHistory: [...s.captionHistory.slice(-99), evt],
      };
    }),
  clearCaption: () => set({ caption: "", captionSpeaker: "", currentCaptionEvent: null }),
  setCaptionsEnabled: (captionsEnabled) => {
    setStored("vidhyadrishti_captions_enabled", String(captionsEnabled));
    set({ captionsEnabled });
  },
  toggleCaptions: () =>
    set((s) => {
      const next = !s.captionsEnabled;
      setStored("vidhyadrishti_captions_enabled", String(next));
      return { captionsEnabled: next };
    }),
  setCaptionFontSize: (captionFontSize) => {
    setStored("vidhyadrishti_caption_font_size", captionFontSize);
    set({ captionFontSize });
  },
  setCaptionContrast: (captionContrast) => {
    setStored("vidhyadrishti_caption_contrast", captionContrast);
    set({ captionContrast });
  },
  setCaptionPlacement: (captionPlacement) => {
    setStored("vidhyadrishti_caption_placement", captionPlacement);
    set({ captionPlacement });
  },
  toggleHearingAccessMode: () =>
    set((s) => {
      const next = !s.hearingAccessMode;
      setStored("vidhyadrishti_hearing_access", String(next));
      return { hearingAccessMode: next };
    }),
  setTranscriptOpen: (transcriptOpen) => set({ transcriptOpen }),
  triggerVisualAlert: (visualAlert) => set({ visualAlert }),
  clearVisualAlert: () => set({ visualAlert: null }),
  setProgress: (progress) => set({ progress }),
  setSpeaking: (speaking) => set({ speaking }),
  // Starting a new page archives the finished one into boardPages, so the
  // child's "My Whiteboard" keeps everything taught so far. Re-teaching a
  // page (resume after doubt/break) replaces its archived copy.
  setBoard: (board) =>
    set((s) => {
      const prev = s.board;
      let boardPages = s.boardPages;
      if (prev.lines.length > 0) {
        boardPages = [...boardPages.filter((p) => p.title !== prev.title), { ...prev }];
      }
      return { board, boardPages };
    }),
  addBoardLine: (line) =>
    set((s) => ({ board: { ...s.board, lines: [...s.board.lines, line] } })),
  setBoardAnim: (boardAnim) => set({ boardAnim }),
  setRaisedHandStudent: (raisedHandStudent) => set({ raisedHandStudent }),
  setBoardFocus: (boardFocus) => set({ boardFocus }),
  setBoardOpen: (boardOpen) => set({ boardOpen }),
  setMcq: (mcq) => set({ mcq }),
  answerMcq: (i) =>
    set((s) => (s.mcq && s.mcq.picked == null ? { mcq: { ...s.mcq, picked: i } } : {})),
  raiseUserHand: () => {
    const s = get();
    if (["teaching", "peerQuestion", "recap", "quiz", "intro"].includes(s.phase)) {
      set({ userHandRaised: true });
    }
  },
  clearUserHand: () => set({ userHandRaised: false }),
  setPendingDoubt: (pendingDoubt) => set({ pendingDoubt }),
  clearPendingDoubt: () => set({ pendingDoubt: null }),
  setResumePoint: (resumePoint) => set({ resumePoint }),
  setBreakEndsAt: (breakEndsAt) => set({ breakEndsAt }),
  setSessionEndsAt: (sessionEndsAt) => set({ sessionEndsAt }),

  reset: () => {
    boardBridge.clear(); // wipe the interactive board between lessons
    set({
      appMode: "classroom",
      solarMode: "choose",
      selectedBody: null,
      tour: null,
      tourStep: 0,
      solarBoard: { title: "", lines: [] },
      solarEye: false,
      config: null,
      lesson: null,
      error: null,
      phase: "dashboard",
      segmentIndex: 0,
      resumePoint: null,
      progress: 0,
      caption: "",
      captionSpeaker: "",
      currentCaptionEvent: null,
      captionHistory: [],
      transcriptOpen: false,
      visualAlert: null,
      speaking: false,
      board: { title: "", lines: [] },
      boardPages: [],
      boardAnim: null,
      raisedHandStudent: -1,
      boardFocus: false,
      boardOpen: false,
      mcq: null,
      userHandRaised: false,
      pendingDoubt: null,
      breakEndsAt: null,
      sessionEndsAt: null,
    });
  },
}));
