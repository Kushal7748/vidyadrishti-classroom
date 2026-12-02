import { useEffect, useRef, useState, useCallback } from "react";
import { useLessonStore } from "../../store/useLessonStore";
import { startListening, sttSupported } from "../../lib/stt";
import { stopSpeech, registerExternalAudio, unregisterExternalAudio, pickVoice } from "../../lib/tts";
import { clientSideCheck } from "../../lib/contentFilter";

/**
 * Audio earcons synthesized using AudioContext (no external mp3 files required)
 */
function playTone(type = "wake") {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === "wake") {
      // Pleasant rising chime (C5 -> E5 -> G5)
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === "doubtCaptured") {
      // Confirmation double chime
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.setValueAtTime(880.0, now + 0.12);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.38);
    } else if (type === "listening") {
      // Low discreet radar ping
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === "bell") {
      // Classic resonant school bell (E5 -> C5)
      osc.type = "sine";
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.setValueAtTime(523.25, now + 0.25);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
      osc.start(now);
      osc.stop(now + 0.85);
    }
  } catch { /* audio context blocked before user gesture */ }
}

// Intent patterns for doubts and questions inside the classroom
const DOUBT_TRIGGER_PATTERNS = [
  /hi\b/i,
  /hello\b/i,
  /hey\b/i,
  /excuse\s+me/i,
  /doubt/i,
  /question/i,
  /ask/i,
  /explain/i,
  /clarif/i,
  /confused/i,
  /wait/i,
  /stop/i,
  /hold\s+on/i,
  /one\s+sec/i,
  /understand/i,
  /repeat/i,
  /teacher/i,
  /ma'?am/i,
  /sir\b/i,
  /miss\s+anaya/i,
  /miss\b/i,
  /what\s+/i,
  /why\s+/i,
  /how\s+/i,
  /who\s+/i,
  /where\s+/i,
  /when\s+/i,
  /which\s+/i,
  /can\s+you/i,
  /can\s+i/i,
  /could\s+you/i,
  /tell\s+/i,
  /help/i,
  /listen/i,
  /pause/i,
  /i\s+want\s+to/i,
  /i\s+have/i,
  /meaning/i,
  /know/i,
];

function containsDoubtTrigger(text) {
  if (!text) return false;
  return DOUBT_TRIGGER_PATTERNS.some((pattern) => pattern.test(text));
}

function cleanQuestionText(raw) {
  if (!raw) return "";
  const cleaned = raw
    .replace(
      /^(hi|hello|hey|yes|please)?\s*(ma'?am|teacher|sir|miss anaya)?\s*(my\s+question\s+is|my\s+doubt\s+is|i\s+have\s+a\s+doubt|i\s+have\s+a\s+question|can\s+i\s+ask|i\s+want\s+to\s+ask|please\s+explain|can\s+you\s+tell\s+me|tell\s+me)?\s*(about|on|that)?/gi,
      ""
    )
    .replace(/^[,.\s]+|[,.\s]+$/g, "")
    .trim();
  return cleaned.length >= 2 ? cleaned : raw.trim();
}

/**
 * Convert PCM base64 from /api/tts to playable WAV Object URL
 */
function pcmToWavUrl(base64Pcm, sampleRate = 24000) {
  try {
    const binary = atob(base64Pcm);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const header = new ArrayBuffer(44);
    const view = new DataView(header);
    const writeString = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeString(0, "RIFF");
    view.setUint32(4, 36 + bytes.length, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, bytes.length, true);
    return URL.createObjectURL(new Blob([header, bytes], { type: "audio/wav" }));
  } catch (_) {
    return null;
  }
}

/**
 * BlindStudentAssistant:
 * Voice-first accessibility companion for visually impaired / blind students.
 * - Active on Dashboard: Greets student with audio, asks what class they want, accepts voice commands
 * - Opens the classroom upon ANY natural voice command ("open", "start", "enter", "classroom")
 * - In Classroom: Provides vivid, sensory, realistic spatial descriptions of the room
 * - Echo-immune doubt listening (debounced speech pause, ignores speaker audio when teacher talks)
 * - Guaranteed non-blocking speech: safety timeouts ensure mic never gets locked
 */
export function BlindStudentAssistant() {
  const isBlindMode = useLessonStore((s) => s.isBlindMode);
  const toggleBlindMode = useLessonStore((s) => s.toggleBlindMode);
  const phase = useLessonStore((s) => s.phase);
  const speaking = useLessonStore((s) => s.speaking);
  const raiseUserHand = useLessonStore((s) => s.raiseUserHand);
  const setPendingDoubt = useLessonStore((s) => s.setPendingDoubt);
  const startLessonSession = useLessonStore((s) => s.startLessonSession);

  const [selectedClass, setSelectedClass] = useState(3);
  const [selectedSubject, setSelectedSubject] = useState("Science");
  const [isMicActive, setIsMicActive] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [statusMessage, setStatusMessage] = useState("Voice Active · Listening to you…");
  const [hasInteracted, setHasInteracted] = useState(false);

  const stopListeningRef = useRef(null);
  const restartTimeoutRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const isAnnouncingRef = useRef(false);
  const announceSafetyTimerRef = useRef(null);
  const currentAudioRef = useRef(null);
  const isSubmittingDoubtRef = useRef(false);
  const hasWelcomedRef = useRef(false);
  const hasNarratedClassroomRef = useRef(false);

  // Announce text out loud using Sarvam AI Neural TTS (priya, bulbul:v3) or Web SpeechSynthesis
  const announceAccessible = useCallback((text, callback = null) => {
    // Stop any existing playback across the app to prevent two voices speaking together
    stopSpeech();
    if (currentAudioRef.current) {
      try {
        unregisterExternalAudio(currentAudioRef.current);
        currentAudioRef.current.pause();
        currentAudioRef.current = null;
      } catch { /* ignore already stopped audio */ }
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch { /* ignore speech synthesis cancel error */ }
    }

    isAnnouncingRef.current = true;
    if (announceSafetyTimerRef.current) clearTimeout(announceSafetyTimerRef.current);

    // SAFETY GUARANTEE: Never stay in isAnnouncingRef forever
    const maxDurationMs = Math.min(10000, Math.max(3000, text.length * 75 + 1200));
    announceSafetyTimerRef.current = setTimeout(() => {
      isAnnouncingRef.current = false;
      if (callback) {
        callback();
        callback = null;
      }
    }, maxDurationMs);

    const finishAnnouncement = () => {
      if (currentAudioRef.current) unregisterExternalAudio(currentAudioRef.current);
      if (announceSafetyTimerRef.current) clearTimeout(announceSafetyTimerRef.current);
      setTimeout(() => {
        isAnnouncingRef.current = false;
        if (callback) {
          callback();
          callback = null;
        }
      }, 300);
    };

    // Try Sarvam Bulbul TTS via /api/tts using single canonical voice (priya, bulbul:v3)
    fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        useSarvam: true,
        sarvamVoice: "priya",
        sarvamModel: "bulbul:v3",
        sarvamLanguage: "en-IN",
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error("TTS proxy error");
        return res.json();
      })
      .then((data) => {
        if (data.audio) {
          const wavUrl = pcmToWavUrl(data.audio, data.rate || 24000);
          if (wavUrl) {
            const audio = new Audio(wavUrl);
            currentAudioRef.current = audio;
            registerExternalAudio(audio);
            audio.onended = finishAnnouncement;
            audio.onerror = () => {
              unregisterExternalAudio(audio);
              fallbackBrowserTTS(text, finishAnnouncement);
            };
            audio.play().catch(() => {
              unregisterExternalAudio(audio);
              fallbackBrowserTTS(text, finishAnnouncement);
            });
            return;
          }
        }
        fallbackBrowserTTS(text, finishAnnouncement);
      })
      .catch(() => {
        fallbackBrowserTTS(text, finishAnnouncement);
      });
  }, []);

  function fallbackBrowserTTS(text, onFinish) {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 0.95;
        u.pitch = 1.1;
        u.lang = "en-IN";
        const v = pickVoice("female");
        if (v) u.voice = v;
        u.onend = onFinish;
        u.onerror = onFinish;
        window.speechSynthesis.speak(u);
      } catch (_) {
        onFinish();
      }
    } else {
      onFinish();
    }
  }

  // 1. Initial warm greeting when on Dashboard in Blind Mode
  useEffect(() => {
    if (!isBlindMode) return;

    if (phase === "dashboard" && !hasWelcomedRef.current) {
      hasWelcomedRef.current = true;
      const timer = setTimeout(() => {
        playTone("wake");
        announceAccessible(
          "Namaste! Welcome to your 3D Virtual Classroom. I am your voice companion. What class are you interested in learning today? Say Class 1, Class 2, Class 3, or Class 4, or say Open Classroom!"
        );
        setStatusMessage("Listening: Say 'Class 1', 'Class 2', 'Class 3', 'Class 4', or 'Open Classroom'");
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [isBlindMode, phase, announceAccessible]);

  // When switching between dashboard and classroom or entering doubtWait, reset live transcript
  useEffect(() => {
    setLiveTranscript("");
    if (!isBlindMode) return;

    if (phase === "dashboard") {
      hasNarratedClassroomRef.current = false;
    }
  }, [isBlindMode, phase]);

  // Handle classroom opening
  const handleOpenClassroom = useCallback(() => {
    playTone("bell");
    setStatusMessage(`Opening Class ${selectedClass} ${selectedSubject}…`);
    isAnnouncingRef.current = false;
    stopSpeech();
    stopListeningRef.current?.reset?.();

    // Trigger lesson session right away
    startLessonSession({ classLevel: selectedClass, subject: selectedSubject });
  }, [selectedClass, selectedSubject, startLessonSession]);

  // 3. Central voice interpretation router
  const handleRecognizedVoice = useCallback(
    (fullTranscript, isFinal, latestSentence) => {
      // Don't intercept while assistant is speaking its initial welcome audio on dashboard
      const currentPhase = useLessonStore.getState().phase;
      if (isAnnouncingRef.current && (currentPhase === "dashboard" || currentPhase === "loading")) {
        return;
      }

      const clean = (latestSentence || fullTranscript || "").trim();
      if (!clean) return;

      const lower = clean.toLowerCase();

      // Echo suppression:
      // If the teacher is speaking in the classroom, only allow voice through if it matches a doubt trigger (to interrupt)!
      // In doubtWait phase, the student is actively speaking their question, so never drop.
      if (speaking) {
        if (currentPhase === "doubtWait") {
          // Student is actively speaking their question while teacher prompt finishes; let it through!
        } else if (currentPhase !== "dashboard" && currentPhase !== "loading") {
          // Only allow doubt interruption words through so the teacher's lesson narration echo is filtered
          if (!containsDoubtTrigger(clean)) {
            return;
          }
        } else {
          return;
        }
      }

      setLiveTranscript(clean);

      // ─── DASHBOARD MODE: Navigation & Setup ───
      if (currentPhase === "dashboard" || currentPhase === "loading") {
        // A. OPEN CLASSROOM intent: broad and robust matching
        if (
          lower.includes("open") ||
          lower.includes("start") ||
          lower.includes("enter") ||
          lower.includes("begin") ||
          lower.includes("classroom") ||
          lower.includes("class room") ||
          lower.includes("take me in") ||
          lower.includes("let's go") ||
          lower.includes("lets go") ||
          lower.includes("launch") ||
          lower.includes("study") ||
          lower.includes("teach") ||
          lower.includes("ready")
        ) {
          handleOpenClassroom();
          return;
        }

        // B. CLASS SELECTION (1 to 4)
        if (
          lower.includes("class 1") ||
          lower.includes("grade 1") ||
          lower.includes("first") ||
          lower.includes("1st") ||
          lower === "1" ||
          lower === "one"
        ) {
          setSelectedClass(1);
          playTone("doubtCaptured");
          stopListeningRef.current?.reset?.();
          setStatusMessage("Class 1 selected. Say 'Open Classroom' or pick a subject.");
          announceAccessible("Class 1 selected! Say 'Open Classroom' whenever you are ready to begin!");
          return;
        }
        if (
          lower.includes("class 2") ||
          lower.includes("grade 2") ||
          lower.includes("second") ||
          lower.includes("2nd") ||
          lower === "2" ||
          lower === "two"
        ) {
          setSelectedClass(2);
          playTone("doubtCaptured");
          stopListeningRef.current?.reset?.();
          setStatusMessage("Class 2 selected. Say 'Open Classroom' or pick a subject.");
          announceAccessible("Class 2 selected! Say 'Open Classroom' whenever you are ready to begin!");
          return;
        }
        if (
          lower.includes("class 3") ||
          lower.includes("grade 3") ||
          lower.includes("third") ||
          lower.includes("3rd") ||
          lower === "3" ||
          lower === "three"
        ) {
          setSelectedClass(3);
          playTone("doubtCaptured");
          stopListeningRef.current?.reset?.();
          setStatusMessage("Class 3 selected. Say 'Open Classroom' or pick a subject.");
          announceAccessible("Class 3 selected! Say 'Open Classroom' to step inside!");
          return;
        }
        if (
          lower.includes("class 4") ||
          lower.includes("grade 4") ||
          lower.includes("fourth") ||
          lower.includes("4th") ||
          lower === "4" ||
          lower === "four"
        ) {
          setSelectedClass(4);
          playTone("doubtCaptured");
          stopListeningRef.current?.reset?.();
          setStatusMessage("Class 4 selected. Say 'Open Classroom' or pick a subject.");
          announceAccessible("Class 4 selected! Say 'Open Classroom' whenever you are ready!");
          return;
        }

        // C. SUBJECT SELECTION
        if (lower.includes("science") || lower.includes("space") || lower.includes("solar")) {
          setSelectedSubject("Science");
          playTone("doubtCaptured");
          stopListeningRef.current?.reset?.();
          setStatusMessage("Science selected. Say 'Open Classroom' to enter.");
          announceAccessible(`Science selected for Class ${selectedClass}! Say 'Open Classroom' to begin.`);
          return;
        }
        if (lower.includes("math") || lower.includes("number") || lower.includes("addition")) {
          setSelectedSubject("Math");
          playTone("doubtCaptured");
          stopListeningRef.current?.reset?.();
          setStatusMessage("Math selected. Say 'Open Classroom' to enter.");
          announceAccessible(`Math selected for Class ${selectedClass}! Say 'Open Classroom' to begin.`);
          return;
        }
        if (lower.includes("english") || lower.includes("reading") || lower.includes("words")) {
          setSelectedSubject("English");
          playTone("doubtCaptured");
          stopListeningRef.current?.reset?.();
          setStatusMessage("English selected. Say 'Open Classroom' to enter.");
          announceAccessible(`English selected for Class ${selectedClass}! Say 'Open Classroom' to begin.`);
          return;
        }
        if (lower.includes("social") || lower.includes("history") || lower.includes("india")) {
          setSelectedSubject("Social Studies");
          playTone("doubtCaptured");
          stopListeningRef.current?.reset?.();
          setStatusMessage("Social Studies selected. Say 'Open Classroom' to enter.");
          announceAccessible(`Social Studies selected for Class ${selectedClass}! Say 'Open Classroom' to begin.`);
          return;
        }

        // D. HELP QUERY
        if (lower.includes("help") || lower.includes("what can i say") || lower.includes("options")) {
          stopListeningRef.current?.reset?.();
          announceAccessible(
            "You can choose Class 1, Class 2, Class 3, or Class 4. Or simply say: Open Classroom to start learning right away!"
          );
          return;
        }

        return;
      }

      // ─── CLASSROOM ACTIVE MODE: Accurate Doubt Handling ───

      // 1. Student speaks while in classroom
      if (!["doubtWait", "doubt", "break", "paused", "end"].includes(currentPhase)) {
        const isTrigger = containsDoubtTrigger(clean);
        // If teacher is silent, any speech >= 3 chars is accepted; if teacher is currently speaking, require a trigger
        if (isTrigger || (!speaking && clean.length >= 3)) {
          // Immediately silence the teacher
          stopSpeech();
          playTone("wake");

          const isJustCallout = /^(teacher|ma'?am|sir|miss\s+anaya|miss|doubt|question|hello|hi|hey|excuse\s+me|wait|stop|please)$/i.test(
            clean.replace(/[.,!?]/g, "").trim()
          );

          if (isJustCallout) {
            // Student called out to get teacher's attention
            setStatusMessage("Teacher pausing for your doubt…");
            raiseUserHand();
            return;
          }

          // Student asked a question right away ("Who is Virat Kohli?", "Teacher, what is gravity?")
          const extracted = cleanQuestionText(clean) || clean;
          if (extracted && extracted.length >= 3) {
            if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = setTimeout(() => {
              // Tier 1 content filter — never submit inappropriate content to AI
              const filterResult = clientSideCheck(extracted);
              if (filterResult.flagged) {
                playTone("wake");
                setStatusMessage("Let us keep our classroom kind and respectful!");
                const synth = window.speechSynthesis;
                if (synth) {
                  synth.cancel();
                  filterResult.responses.forEach((line) => {
                    const u = new SpeechSynthesisUtterance(line);
                    u.rate = 0.95; u.pitch = 1.1; u.lang = "en-IN";
                    synth.speak(u);
                  });
                }
                return;
              }
              playTone("doubtCaptured");
              setStatusMessage(`Asking teacher: "${extracted}"`);
              setPendingDoubt(extracted);
            }, isFinal ? 400 : 700);
          }
          return;
        }
      }

      // 2. Teacher prompted: "Yes dear, what is your question?" (doubtWait phase)
      if (currentPhase === "doubtWait") {
        // Echo filter: ignore if the mic picked up the teacher's own invitation prompt
        const isTeacherEcho = /yes\s+(dear|explorer)|what\s+is\s+your\s+question|my\s+dear/i.test(clean);
        if (isTeacherEcho) return;

        // Cut any lingering teacher speech immediately so student's voice takes priority
        stopSpeech();
        const question = cleanQuestionText(clean) || clean;

        if (question.length >= 2) {
          setStatusMessage(`Listening: "${question}"…`);

          // Debounce: wait for student to finish their sentence
          if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = setTimeout(() => {
            if (isSubmittingDoubtRef.current) return;
            isSubmittingDoubtRef.current = true;

            // Tier 1 content filter — never submit inappropriate content to AI
            const filterResult = clientSideCheck(question);
            if (filterResult.flagged) {
              playTone("wake");
              setStatusMessage("Let us keep our classroom kind and respectful!");
              // Speak warning via browser TTS immediately (no cloud needed)
              const synth = window.speechSynthesis;
              if (synth) {
                synth.cancel();
                filterResult.responses.forEach((line) => {
                  const u = new SpeechSynthesisUtterance(line);
                  u.rate = 0.95; u.pitch = 1.1; u.lang = "en-IN";
                  synth.speak(u);
                });
              }
              setTimeout(() => { isSubmittingDoubtRef.current = false; }, 3000);
              return;
            }

            playTone("doubtCaptured");
            setStatusMessage(`Teacher answering: "${question}"`);
            setPendingDoubt(question);

            setTimeout(() => {
              isSubmittingDoubtRef.current = false;
            }, 2000);
          }, isFinal ? 400 : 700);
        }
        return;
      }

      // 3. Clarification check response by voice ("Is your doubt clear now?")
      const currentDoubtCheck = useLessonStore.getState().doubtCheck;
      if (currentDoubtCheck) {
        if (lower.includes("yes") || lower.includes("clear") || lower.includes("got it") || lower.includes("understood")) {
          playTone("doubtCaptured");
          setStatusMessage("Doubt resolved! Resuming lesson…");
          useLessonStore.getState().setDoubtCheck(null);
          return;
        }
      }
    },
    [selectedClass, speaking, announceAccessible, handleOpenClassroom, raiseUserHand, setPendingDoubt]
  );

  // Keep a stable ref to handleRecognizedVoice so the speech recognition instance NEVER restarts unnecessarily
  const handleRecognizedVoiceRef = useRef(handleRecognizedVoice);
  useEffect(() => {
    handleRecognizedVoiceRef.current = handleRecognizedVoice;
  });

  // Background speech recognition continuous loop with robust restart guards
  useEffect(() => {
    if (!isBlindMode || !sttSupported) return;

    let unmounted = false;
    let isStarting = false;

    function restartListening() {
      if (unmounted || isStarting) return;
      isStarting = true;

      try {
        if (stopListeningRef.current) {
          try {
            stopListeningRef.current();
          } catch { /* ignore recognition already stopped */ }
          stopListeningRef.current = null;
        }

        stopListeningRef.current = startListening({
          language: "en-IN",
          onTranscript: (fullText, isFinal, latestSentence) => {
            if (unmounted) return;
            handleRecognizedVoiceRef.current?.(fullText, isFinal, latestSentence);
          },
          onEnd: (final) => {
            isStarting = false;
            if (unmounted) return;
            if (final) handleRecognizedVoiceRef.current?.(final, true, final);
            if (restartTimeoutRef.current) clearTimeout(restartTimeoutRef.current);
            restartTimeoutRef.current = setTimeout(restartListening, 250);
          },
          onError: () => {
            isStarting = false;
            if (unmounted) return;
            if (restartTimeoutRef.current) clearTimeout(restartTimeoutRef.current);
            restartTimeoutRef.current = setTimeout(restartListening, 600);
          },
        });
        setIsMicActive(true);
      } catch (err) {
        setIsMicActive(false);
      } finally {
        setTimeout(() => {
          isStarting = false;
        }, 300);
      }
    }

    restartListening();

    return () => {
      unmounted = true;
      if (restartTimeoutRef.current) clearTimeout(restartTimeoutRef.current);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (announceSafetyTimerRef.current) clearTimeout(announceSafetyTimerRef.current);
      if (currentAudioRef.current) {
        try {
          currentAudioRef.current.pause();
        } catch { /* ignore audio cleanup error */ }
      }
      if (stopListeningRef.current) {
        try {
          stopListeningRef.current(true);
        } catch { /* ignore recognition cleanup error */ }
        stopListeningRef.current = null;
      }
      setIsMicActive(false);
    };
  }, [isBlindMode]);

  // User gesture unlock for audio Autoplay policies
  useEffect(() => {
    if (!isBlindMode) return;

    const handleUnlock = () => {
      if (!hasInteracted) {
        setHasInteracted(true);
        playTone("wake");
      }
    };

    window.addEventListener("pointerdown", handleUnlock, { once: true });
    window.addEventListener("keydown", handleUnlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", handleUnlock);
      window.removeEventListener("keydown", handleUnlock);
    };
  }, [isBlindMode, hasInteracted]);

  if (!isBlindMode) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Blind Student Accessible Voice Assistant Status"
      style={{
        position: "fixed",
        top: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 99999,
        background: "rgba(2, 44, 34, 0.98)",
        border: "2px solid #34d399",
        color: "#f0fdf4",
        padding: "14px 24px",
        borderRadius: "18px",
        display: "flex",
        alignItems: "center",
        gap: "18px",
        boxShadow: "0 12px 35px rgba(0, 0, 0, 0.75)",
        fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
        maxWidth: "92vw",
        backdropFilter: "blur(14px)",
      }}
    >
      {/* Mic pulsing indicator */}
      <div
        style={{
          width: "16px",
          height: "16px",
          borderRadius: "50%",
          background: isMicActive ? "#10b981" : "#ef4444",
          boxShadow: isMicActive ? "0 0 16px #34d399" : "none",
          animation: isMicActive ? "pulse 1.2s infinite" : "none",
          flexShrink: 0,
        }}
      />
      <div>
        <div style={{ fontSize: "14px", fontWeight: "800", color: "#34d399", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span>🦯 BLIND STUDENT ASSISTANT</span>
          <span style={{ fontSize: "11px", fontWeight: "600", color: "#a7f3d0", background: "rgba(16, 185, 129, 0.25)", padding: "2px 8px", borderRadius: "99px" }}>
            VOICE ACTIVE
          </span>
          <span style={{ fontSize: "11px", color: "#fef08a", fontWeight: "700" }}>
            Class {selectedClass} · {selectedSubject}
          </span>
        </div>
        <div style={{ fontSize: "12px", color: "#e2e8f0", marginTop: "3px" }}>
          {statusMessage}
        </div>
        {liveTranscript && (
          <div style={{ fontSize: "11px", color: "#93c5fd", marginTop: "2px", fontStyle: "italic" }}>
            Heard you say: &quot;{liveTranscript}&quot;
          </div>
        )}
      </div>

      {/* Direct Open Classroom Action Button */}
      <button
        onClick={handleOpenClassroom}
        style={{
          background: "linear-gradient(135deg, #10b981, #059669)",
          color: "#fff",
          border: "none",
          padding: "10px 18px",
          borderRadius: "10px",
          fontWeight: "800",
          fontSize: "13px",
          cursor: "pointer",
          whiteSpace: "nowrap",
          boxShadow: "0 4px 12px rgba(16, 185, 129, 0.4)",
          display: "flex",
          alignItems: "center",
          gap: "6px",
        }}
        title="Open Classroom"
      >
        🚪 Open Classroom
      </button>

      {/* Mode Exit */}
      <button
        onClick={toggleBlindMode}
        style={{
          background: "rgba(255,255,255,0.12)",
          color: "#cbd5e1",
          border: "none",
          padding: "8px 12px",
          borderRadius: "8px",
          fontSize: "12px",
          cursor: "pointer",
        }}
        title="Exit Blind Student Mode"
      >
        ✕
      </button>
    </div>
  );
}
