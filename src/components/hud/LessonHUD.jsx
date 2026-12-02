import { useEffect, useRef, useState } from "react";
import { useLessonStore } from "../../store/useLessonStore";
import { startListening, sttSupported } from "../../lib/stt";
import { stopSpeech } from "../../lib/tts";
import { PS1IntelligenceOverlay } from "../intelligence/PS1IntelligenceOverlay";
import { InclusiveAssistancePanel } from "../accessibility/InclusiveAssistancePanel";
import "./Hud.css";

const PHASE_LABELS = {
  intro: "👋 Welcome",
  teaching: "📚 Lesson",
  peerQuestion: "🙋 Classmate asks",
  doubtWait: "✋ Your turn",
  doubt: "✋ Your question",
  whiteboard: "✏️ On the board",
  recap: "⭐ Recap",
  quiz: "🎉 Quiz",
  break: "🧘 Break",
  paused: "⏸ Paused",
  attention: "👀 Attention",
  sleepy: "😴 Stay Focused",
  end: "🏁 Class over",
};

function useCountdown(target) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!target) return;
    const id = setInterval(() => setLeft(Math.max(0, target - Date.now())), 500);
    return () => clearInterval(id);
  }, [target]);
  if (!target) return "";
  const sec = Math.floor(left / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function LessonHUD({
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
}) {
  const phase = useLessonStore((s) => s.phase);
  const config = useLessonStore((s) => s.config);
  const caption = useLessonStore((s) => s.caption);
  const captionSpeaker = useLessonStore((s) => s.captionSpeaker);
  const raiseUserHand = useLessonStore((s) => s.raiseUserHand);
  const clearUserHand = useLessonStore((s) => s.clearUserHand);
  const setPendingDoubt = useLessonStore((s) => s.setPendingDoubt);
  const doubtCheck = useLessonStore((s) => s.doubtCheck);
  const progress = useLessonStore((s) => s.progress);
  const breakEndsAt = useLessonStore((s) => s.breakEndsAt);
  const enterSolar = useLessonStore((s) => s.enterSolar);
  const reset = useLessonStore((s) => s.reset);
  const boardOpen = useLessonStore((s) => s.boardOpen);
  const setBoardOpen = useLessonStore((s) => s.setBoardOpen);

  // E03 Captions & Hearing-Access state
  const captionsEnabled = useLessonStore((s) => s.captionsEnabled);
  const captionFontSize = useLessonStore((s) => s.captionFontSize);
  const captionContrast = useLessonStore((s) => s.captionContrast);
  const captionPlacement = useLessonStore((s) => s.captionPlacement);
  const hearingAccessMode = useLessonStore((s) => s.hearingAccessMode);
  const currentCaptionEvent = useLessonStore((s) => s.currentCaptionEvent);
  const captionHistory = useLessonStore((s) => s.captionHistory);
  const transcriptOpen = useLessonStore((s) => s.transcriptOpen);
  const visualAlert = useLessonStore((s) => s.visualAlert);
  const mcq = useLessonStore((s) => s.mcq);

  const toggleCaptions = useLessonStore((s) => s.toggleCaptions);
  const setCaptionFontSize = useLessonStore((s) => s.setCaptionFontSize);
  const setCaptionContrast = useLessonStore((s) => s.setCaptionContrast);
  const setCaptionPlacement = useLessonStore((s) => s.setCaptionPlacement);
  const toggleHearingAccessMode = useLessonStore((s) => s.toggleHearingAccessMode);
  const setTranscriptOpen = useLessonStore((s) => s.setTranscriptOpen);
  const triggerVisualAlert = useLessonStore((s) => s.triggerVisualAlert);
  const clearVisualAlert = useLessonStore((s) => s.clearVisualAlert);

  const [captionSettingsOpen, setCaptionSettingsOpen] = useState(false);
  const [transcriptFilter, setTranscriptFilter] = useState("");

  const breakLeft = useCountdown(breakEndsAt);
  const pct = Math.round(progress * 100);

  const immersiveAvailable = /solar|planet|space/i.test(config?.topic ?? "");
  const quit = () => {
    stopSpeech();
    reset();
  };

  // ---- doubt input state ----
  const [doubtText, setDoubtText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceNavListening, setVoiceNavListening] = useState(false);
  const [ps1Open, setPs1Open] = useState(false);
  const [keyboardHelpOpen, setKeyboardHelpOpen] = useState(false);
  const [controlsDropdownOpen, setControlsDropdownOpen] = useState(false);
  const [srAnnouncement, setSrAnnouncement] = useState("");
  const stopRef = useRef(null);
  const navStopRef = useRef(null);
  const controlsMenuRef = useRef(null);

  // Guarantee that doubtText is cleanly reset whenever phase changes or doubtWait is opened
  useEffect(() => {
    setDoubtText("");
    if (phase !== "doubtWait") {
      setListening(false);
      try { stopRef.current?.(); } catch { /* ignore cleanup error */ }
    }
  }, [phase]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (controlsMenuRef.current && !controlsMenuRef.current.contains(e.target)) {
        setControlsDropdownOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === "Escape" && controlsDropdownOpen) {
        setControlsDropdownOpen(false);
      }
    }
    if (controlsDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [controlsDropdownOpen]);

  const announce = (msg) => {
    setSrAnnouncement(msg);
    setTimeout(() => setSrAnnouncement(""), 3000);
  };

  const toggleDoubtListening = () => {
    if (listening) {
      stopRef.current?.();
      setListening(false);
      announce("Microphone turned off.");
    } else {
      setListening(true);
      announce("Listening. Speak your question now.");
      stopRef.current = startListening({
        onTranscript: (t) => {
          if (t) setDoubtText(t);
        },
        onEnd: (final) => {
          if (final) setDoubtText(final);
          setListening(false);
        },
        onError: () => setListening(false),
      });
    }
  };

  const holdStart = () => {
    if (listening) return;
    setListening(true);
    announce("Microphone active. Speak your question.");
    stopRef.current = startListening({
      onTranscript: (t) => {
        if (t) setDoubtText(t);
      },
      onEnd: (final) => {
        if (final) setDoubtText(final);
        setListening(false);
      },
      onError: () => setListening(false),
    });
  };
  const holdEnd = () => {
    stopRef.current?.();
    setListening(false);
  };

  const handleVoiceNavCommand = (transcript) => {
    const text = (transcript || "").toLowerCase().trim();
    if (!text) return;

    if (text.includes("pause") || text.includes("wait")) {
      pauseClass?.();
      announce("Class paused.");
    } else if (text.includes("resume") || text.includes("continue")) {
      resumeClass?.();
      announce("Class resumed.");
    } else if (text.includes("repeat") || text.includes("again")) {
      repeatLastExplanation?.();
      announce("Repeating last explanation.");
    } else if (text.includes("slower") || text.includes("slow down")) {
      setSpeechPace?.(0.75);
      announce("Speech pace set to 0.75x.");
    } else if (text.includes("faster") || text.includes("speed up")) {
      setSpeechPace?.(1.15);
      announce("Speech pace set to 1.15x.");
    } else if (text.includes("simpler") || text.includes("simplify") || text.includes("easier")) {
      explainMoreSimply?.();
      announce("Explaining concept in simpler steps.");
    } else if (text.includes("board") || text.includes("diagram") || text.includes("describe")) {
      const res = describeWhiteboardVoice?.();
      if (res?.text) announce(res.text);
    } else if (text.includes("question") || text.includes("quiz")) {
      readQuizQuestionVoice?.();
      announce("Reading quiz question and choices.");
    } else if (phase === "quiz" && mcq) {
      selectQuizOptionVoice?.(text);
    }
  };

  const startVoiceNav = () => {
    setVoiceNavListening(true);
    announce("Voice command listening active. Say Pause, Resume, Repeat, Simplify, Describe board, or Option A/B.");
    navStopRef.current = startListening({
      onTranscript: (t) => {
        handleVoiceNavCommand(t);
      },
      onEnd: () => setVoiceNavListening(false),
      onError: () => setVoiceNavListening(false),
    });
  };

  const stopVoiceNav = () => navStopRef.current?.();

  // E07: Global Accessible Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't intercept if user is typing in a text field or editable element
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable) {
        if (e.key === "Escape") {
          e.target.blur();
        }
        return;
      }

      if (e.key === "Escape") {
        setCaptionSettingsOpen(false);
        setTranscriptOpen(false);
        setPs1Open(false);
        setKeyboardHelpOpen(false);
        announce("Closed dialog.");
        return;
      }

      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setKeyboardHelpOpen((prev) => !prev);
        return;
      }

      if (e.key === " " || e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (phase === "paused") {
          resumeClass?.();
          announce("Class resumed.");
        } else if (!["break", "end", "doubt", "doubtWait", "dashboard", "sleepy", "attention"].includes(phase)) {
          pauseClass?.();
          announce("Class paused.");
        }
      } else if (e.key.toLowerCase() === "r" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        repeatLastExplanation?.();
        announce("Repeating last explanation.");
      } else if (e.key.toLowerCase() === "s" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        explainMoreSimply?.();
        announce("Simplifying concept.");
      } else if (e.key.toLowerCase() === "d" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const res = describeWhiteboardVoice?.();
        if (res?.text) announce(res.text);
      } else if (e.key.toLowerCase() === "q" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        readQuizQuestionVoice?.();
      } else if (e.key.toLowerCase() === "c" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleCaptions();
        announce(captionsEnabled ? "Closed captions turned off." : "Closed captions turned on.");
      } else if (e.key.toLowerCase() === "t" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setTranscriptOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === "h" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        raiseUserHand();
        announce("Raised hand to ask a doubt.");
      } else if (phase === "quiz" && mcq && mcq.picked == null) {
        // Quiz answer hotkeys
        if (["1", "2", "3", "4"].includes(e.key)) {
          const idx = parseInt(e.key, 10) - 1;
          if (idx < mcq.options.length) {
            selectQuizOptionVoice?.(`Option ${["A", "B", "C", "D"][idx]}`);
          }
        } else if (["a", "b", "c", "d"].includes(e.key.toLowerCase())) {
          selectQuizOptionVoice?.(`Option ${e.key.toUpperCase()}`);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, mcq, captionsEnabled, resumeClass, pauseClass, repeatLastExplanation, explainMoreSimply, describeWhiteboardVoice, readQuizQuestionVoice, selectQuizOptionVoice, toggleCaptions, raiseUserHand, setTranscriptOpen]);

  const submitDoubt = () => {
    const q = doubtText.trim();
    if (!q) return;
    setDoubtText("");
    setPendingDoubt(q);
  };

  return (
    <div className="hud">
      {/* top bar */}
      <div className="hud-top">
        <span className="hud-topic">
          {config?.subject}: {config?.topic}
        </span>
        <span className="hud-chip">{PHASE_LABELS[phase] ?? phase}</span>
        <span className="hud-timer hud-progress" title="How much of today's lesson is done">
          <span className="hud-progress-bar">
            <span className="hud-progress-fill" style={{ width: `${pct}%` }} />
          </span>
          {pct}%
        </span>
        <button
          type="button"
          className="ps1-hud-trigger-btn"
          onClick={() => setPs1Open(true)}
          title="Live PS-1 Learner Intelligence & Trust Audit"
        >
          🧠 PS-1 Audit
        </button>
      </div>

      {/* Visual alert for hearing-access mode (breaks, transitions, sound cues) */}
      {visualAlert && (
        <div className={`hud-visual-alert ${visualAlert.type || "info"}`} role="alert">
          <div className="alert-content">
            <strong>{visualAlert.title}</strong>
            <span>{visualAlert.message}</span>
          </div>
          <button
            type="button"
            className="alert-close"
            onClick={clearVisualAlert}
            aria-label="Dismiss alert"
          >
            ✕
          </button>
        </div>
      )}

      {/* captions */}
      {captionsEnabled && caption && !["paused"].includes(phase) && (
        <div
          className={`hud-caption ${captionPlacement} ${captionContrast === "high" ? "high-contrast" : ""} font-${captionFontSize} ${mcq ? "mcq-offset" : ""}`}
          role="status"
          aria-live="polite"
        >
          <span className="hud-speaker">
            {captionSpeaker}
            {currentCaptionEvent?.isCue && <span className="cue-badge">CUE</span>}
          </span>
          <span className="hud-caption-text">{caption}</span>
        </div>
      )}

      {/* side controls & dropdown */}
      <div className="hud-controls" ref={controlsMenuRef}>
        <button
          type="button"
          className={`hud-dropdown-trigger ${controlsDropdownOpen ? "active" : ""}`}
          onClick={() => setControlsDropdownOpen(!controlsDropdownOpen)}
          aria-expanded={controlsDropdownOpen}
          aria-label="Classroom Controls & Actions Menu"
          title="Classroom Actions & Controls Menu"
        >
          <span>{controlsDropdownOpen ? "✕ Close Menu" : "⚡ Controls ▾"}</span>
        </button>

        {controlsDropdownOpen && (
          <div className="hud-dropdown-menu" role="menu">
            <button
              className="hud-btn raise"
              onClick={() => {
                raiseUserHand();
                setControlsDropdownOpen(false);
              }}
              disabled={["break", "end", "doubt", "doubtWait", "paused"].includes(phase)}
              title="Raise your hand to ask a question"
              aria-label="Raise your hand to ask a question"
            >
              ✋ Ask
            </button>

            {/* Voice Action button */}
            {sttSupported && (
              <button
                className={`hud-btn mic ${voiceNavListening ? "on active" : ""}`}
                onMouseDown={startVoiceNav}
                onMouseUp={stopVoiceNav}
                onTouchStart={startVoiceNav}
                onTouchEnd={stopVoiceNav}
                disabled={["break", "end", "paused"].includes(phase)}
                title="Hold to speak voice action (Pause, Repeat, Simplify, Describe board, Option A/B)"
                aria-label="Voice navigation control: hold to speak command"
              >
                🎤 {voiceNavListening ? "Listening…" : "Voice Command"}
              </button>
            )}

            <button
              className="hud-btn"
              onClick={() => { repeatLastExplanation(); setControlsDropdownOpen(false); }}
              disabled={["break", "end", "paused", "dashboard"].includes(phase)}
              title="Repeat the last sentence or explanation"
              aria-label="Repeat last explanation"
            >
              🔁 Repeat
            </button>

            <button
              className="hud-btn"
              onClick={() => { explainMoreSimply(); setControlsDropdownOpen(false); }}
              disabled={["break", "end", "paused", "dashboard"].includes(phase)}
              title="Explain this concept in simpler steps"
              aria-label="Explain more simply"
            >
              💡 Simplify
            </button>

            <button
              className="hud-btn"
              onClick={() => { describeWhiteboardVoice(); setControlsDropdownOpen(false); }}
              disabled={["break", "end", "paused", "dashboard"].includes(phase)}
              title="Verbal description of current whiteboard and diagram notes"
              aria-label="Describe whiteboard and diagram"
            >
              📋 Describe Board
            </button>

            {phase === "quiz" && mcq && (
              <button
                className="hud-btn"
                onClick={() => { readQuizQuestionVoice(); setControlsDropdownOpen(false); }}
                title="Read out quiz question and choices"
                aria-label="Read quiz question and choices"
              >
                🔊 Read Quiz
              </button>
            )}

            {immersiveAvailable && (
              <button
                className="hud-btn immersive"
                onClick={() => { enterSolar(); setControlsDropdownOpen(false); }}
                disabled={["break", "end", "paused"].includes(phase)}
                title="Turn the classroom into a 3D solar system!"
              >
                🪐 Immersive Study
              </button>
            )}

            <button
              className="hud-btn"
              onClick={() => { setBoardOpen(!boardOpen); setControlsDropdownOpen(false); }}
              disabled={["break", "end", "paused"].includes(phase)}
              title="All the notes your teacher has written so far, live"
            >
              📖 {boardOpen ? "Close board" : "My Whiteboard"}
            </button>

            <button
              className={`hud-btn cc ${captionsEnabled ? "active" : ""}`}
              onClick={() => { setCaptionSettingsOpen(true); setControlsDropdownOpen(false); }}
              title="Captions & Hearing-Access Settings (CC)"
              aria-label="Captions and hearing access settings"
              aria-expanded={captionSettingsOpen}
              aria-pressed={captionsEnabled}
            >
              💬 CC
            </button>

            <button
              className="hud-btn transcript"
              onClick={() => { setTranscriptOpen(true); setControlsDropdownOpen(false); }}
              title="Lesson Transcript & Dialogue History"
              aria-label="View lesson transcript"
              aria-expanded={transcriptOpen}
            >
              📜 Transcript
            </button>

            <button
              type="button"
              className="hud-btn"
              onClick={() => { setKeyboardHelpOpen(true); setControlsDropdownOpen(false); }}
              title="Keyboard & Screen Reader Shortcuts (?)"
              aria-label="View keyboard and accessibility shortcuts"
              aria-expanded={keyboardHelpOpen}
            >
              ⌨️ Shortcuts
            </button>

            <button
              className="hud-btn"
              onClick={() => { pauseClass(); setControlsDropdownOpen(false); }}
              disabled={["break", "end", "paused", "doubt", "doubtWait"].includes(phase)}
              title="Pause the class — come back later"
            >
              ⏸ Pause class
            </button>

            <button
              className="hud-btn exit"
              onClick={() => { quit(); setControlsDropdownOpen(false); }}
              title="Leave the classroom"
            >
              🚪 Quit
            </button>
          </div>
        )}
      </div>

      {/* doubt modal — teacher has called your name and is waiting */}
      {phase === "doubtWait" && (
        <div className="hud-modal-backdrop">
          <div className="hud-modal">
            <h2>
              ✋ Yes {config?.userName ?? ""}? The class is waiting for your question!
            </h2>
            <input
              autoFocus
              type="text"
              value={doubtText}
              placeholder="Type your question…"
              onChange={(e) => setDoubtText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitDoubt()}
            />
            <div className="hud-modal-row">
              {sttSupported && (
                <button
                  type="button"
                  className={listening ? "hud-btn mic on" : "hud-btn mic"}
                  onClick={toggleDoubtListening}
                  onMouseDown={holdStart}
                  onMouseUp={holdEnd}
                  onTouchStart={holdStart}
                  onTouchEnd={holdEnd}
                  title={listening ? "Click or release to finish speaking" : "Click or hold to speak your question"}
                >
                  🎤 {listening ? "Listening… (Click when done)" : "Speak Question"}
                </button>
              )}
              <button className="hud-btn primary" onClick={submitDoubt} disabled={!doubtText.trim()}>
                Ask Teacher
              </button>
              <button
                className="hud-btn"
                onClick={() => {
                  setDoubtText("");
                  clearUserHand();
                }}
              >
                Never mind
              </button>
            </div>
          </div>
        </div>
      )}

      {/* "is your doubt clear?" check */}
      {doubtCheck && (
        <div className="hud-modal-backdrop">
          <div className="hud-modal doubt-check">
            <h2>🧑‍🏫 Is your doubt clear now?</h2>
            <div className="hud-modal-row center">
              <button
                className="hud-btn primary big"
                onClick={() => {
                  setDoubtText("");
                  setListening(false);
                  try { stopRef.current?.(); } catch { /* ignore cleanup error */ }
                  answerDoubtCheck(true);
                }}
              >
                😊 Yes, I got it!
              </button>
              <button
                className="hud-btn big"
                onClick={() => {
                  setDoubtText("");
                  setListening(false);
                  try { stopRef.current?.(); } catch { /* ignore cleanup error */ }
                  answerDoubtCheck(false);
                }}
              >
                🤔 Not yet…
              </button>
            </div>
          </div>
        </div>
      )}

      {/* break overlay */}
      {phase === "break" && (
        <div className="hud-break">
          <div className="hud-break-card">
            <h1>🧘 Break Time</h1>
            <p>Stand up, stretch, blink your eyes, and drink some water!</p>
            <div className="hud-break-timer">{breakLeft}</div>
            <button className="hud-btn primary" onClick={resumeFromBreak}>
              I&apos;m ready — back to class!
            </button>
          </div>
        </div>
      )}

      {/* user-paused overlay */}
      {phase === "paused" && (
        <div className="hud-break">
          <div className="hud-break-card">
            <h1>⏸ Class Paused</h1>
            <p>Your teacher is waiting patiently. Come back whenever you are ready!</p>
            <div className="hud-modal-row center">
              <button className="hud-btn primary big" onClick={resumeClass}>
                ▶ Resume class
              </button>
              <button className="hud-btn big" onClick={quit}>
                🚪 Quit for today
              </button>
            </div>
          </div>
        </div>
      )}

      {/* end card */}
      {phase === "end" && (
        <div className="hud-break">
          <div className="hud-break-card">
            <h1>🌟 Great job today, {config?.userName}!</h1>
            <p>
              You finished the lesson on <strong>{config?.topic}</strong>.
            </p>
            <button className="hud-btn primary" onClick={quit}>
              🏫 Back to my dashboard
            </button>
          </div>
        </div>
      )}

      {/* Additive PS-1 Intelligence Overlay */}
      <PS1IntelligenceOverlay
        isOpen={ps1Open}
        onClose={() => setPs1Open(false)}
        learnerId={config?.userName || "Explorer"}
      />

      {/* E03: Caption Settings Modal */}
      {captionSettingsOpen && (
        <div className="hud-modal-backdrop" onClick={() => setCaptionSettingsOpen(false)}>
          <div className="hud-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2>💬 Caption & Hearing-Access Settings</h2>
            <div className="caption-settings-grid">
              <div className="caption-setting-row">
                <span className="caption-setting-label">Closed Captions</span>
                <div className="caption-btn-group">
                  <button
                    type="button"
                    className={captionsEnabled ? "active" : ""}
                    onClick={toggleCaptions}
                  >
                    {captionsEnabled ? "On" : "Off"}
                  </button>
                </div>
              </div>

              <div className="caption-setting-row">
                <span className="caption-setting-label">Font Size</span>
                <div className="caption-btn-group">
                  <button
                    type="button"
                    className={captionFontSize === "sm" ? "active" : ""}
                    onClick={() => setCaptionFontSize("sm")}
                  >
                    Small
                  </button>
                  <button
                    type="button"
                    className={captionFontSize === "md" ? "active" : ""}
                    onClick={() => setCaptionFontSize("md")}
                  >
                    Medium
                  </button>
                  <button
                    type="button"
                    className={captionFontSize === "lg" ? "active" : ""}
                    onClick={() => setCaptionFontSize("lg")}
                  >
                    Large
                  </button>
                </div>
              </div>

              <div className="caption-setting-row">
                <span className="caption-setting-label">Contrast Mode</span>
                <div className="caption-btn-group">
                  <button
                    type="button"
                    className={captionContrast === "standard" ? "active" : ""}
                    onClick={() => setCaptionContrast("standard")}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    className={captionContrast === "high" ? "active" : ""}
                    onClick={() => setCaptionContrast("high")}
                  >
                    High Contrast
                  </button>
                </div>
              </div>

              <div className="caption-setting-row">
                <span className="caption-setting-label">Placement</span>
                <div className="caption-btn-group">
                  <button
                    type="button"
                    className={captionPlacement === "bottom" ? "active" : ""}
                    onClick={() => setCaptionPlacement("bottom")}
                  >
                    Bottom
                  </button>
                  <button
                    type="button"
                    className={captionPlacement === "top" ? "active" : ""}
                    onClick={() => setCaptionPlacement("top")}
                  >
                    Top
                  </button>
                </div>
              </div>

              <div className="caption-setting-row">
                <span className="caption-setting-label">Hearing-Access Cues</span>
                <div className="caption-btn-group">
                  <button
                    type="button"
                    className={hearingAccessMode ? "active" : ""}
                    onClick={toggleHearingAccessMode}
                  >
                    {hearingAccessMode ? "Active" : "Disabled"}
                  </button>
                </div>
              </div>
            </div>

            <div className="hud-modal-actions" style={{ marginTop: "20px" }}>
              <button
                type="button"
                className="hud-btn primary"
                onClick={() => setCaptionSettingsOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* E03: Transcript Drawer / Modal */}
      {transcriptOpen && (
        <div className="hud-modal-backdrop" onClick={() => setTranscriptOpen(false)}>
          <div className="hud-modal" style={{ maxWidth: "680px" }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2>📜 Lesson Transcript</h2>
            <p style={{ color: "#64748b", fontSize: "0.86rem", marginBottom: "8px" }}>
              Full chronological dialogue recorded directly from lesson source text events.
            </p>
            <input
              type="text"
              placeholder="Search transcript..."
              value={transcriptFilter}
              onChange={(e) => setTranscriptFilter(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 14px",
                borderRadius: "10px",
                border: "1px solid #cbd5e1",
                marginBottom: "12px",
                fontSize: "0.9rem",
              }}
            />
            <div className="transcript-modal-body">
              {captionHistory.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8" }}>
                  No spoken lines recorded yet in this lesson.
                </div>
              ) : (
                captionHistory
                  .filter((item) =>
                    !transcriptFilter.trim() ||
                    item.text.toLowerCase().includes(transcriptFilter.toLowerCase()) ||
                    item.speaker.toLowerCase().includes(transcriptFilter.toLowerCase())
                  )
                  .map((item, idx) => (
                    <div key={item.utteranceId || idx} className="transcript-entry">
                      <div className="transcript-entry-header">
                        <span className="transcript-entry-speaker">
                          {item.speaker}
                          {item.isCue && <span className="cue-badge">CUE</span>}
                        </span>
                        <span className="transcript-entry-phase">{item.phase}</span>
                      </div>
                      <div className="transcript-entry-text">{item.text}</div>
                    </div>
                  ))
              )}
            </div>
            <div className="hud-modal-actions" style={{ marginTop: "16px" }}>
              <button
                type="button"
                className="hud-btn primary"
                onClick={() => setTranscriptOpen(false)}
              >
                Close Transcript
              </button>
            </div>
          </div>
        </div>
      )}

      {/* E07: Accessible Keyboard & Screen-Reader Shortcuts Help Modal */}
      {keyboardHelpOpen && (
        <div className="hud-modal-backdrop" onClick={() => setKeyboardHelpOpen(false)}>
          <div
            className="hud-modal"
            style={{ maxWidth: "580px" }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="accessibility-help-title"
          >
            <h2 id="accessibility-help-title">⌨️ Keyboard & Accessibility Shortcuts</h2>
            <p style={{ color: "#64748b", fontSize: "0.86rem", marginBottom: "14px" }}>
              Full single-key navigation for screen reader and keyboard-only learners.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", textAlign: "left", fontSize: "0.88rem" }}>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>Space</kbd> / <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>K</kbd> — Pause / Resume
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>R</kbd> — Repeat last sentence
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>S</kbd> — Explain simply
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>D</kbd> — Describe whiteboard
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>Q</kbd> — Read quiz choices
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>1..4</kbd> / <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>A..D</kbd> — Pick quiz option
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>C</kbd> — Toggle Captions (CC)
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>T</kbd> — Toggle Transcript
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>H</kbd> — Raise / Lower Hand
              </div>
              <div style={{ padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <kbd style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: "4px", fontWeight: 700 }}>Esc</kbd> — Close any dialog
              </div>
            </div>
            <p style={{ color: "#64748b", fontSize: "0.8rem", marginTop: "14px" }}>
              Tactile/Braille note: External refreshable Braille displays require system screen reader (e.g. TalkBack, VoiceOver, NVDA) to route ARIA live text announcements.
            </p>
            <div className="hud-modal-actions" style={{ marginTop: "16px" }}>
              <button
                type="button"
                className="hud-btn primary"
                onClick={() => setKeyboardHelpOpen(false)}
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screen Reader Live Region for Dynamic Announcements */}
      <div className="sr-announcer sr-only" role="status" aria-live="polite" aria-atomic="true">
        {srAnnouncement}
      </div>

      {/* Silent 1-Tap Inclusive Assistance & Visual/Haptic Loop */}
      <InclusiveAssistancePanel
        studentName={config?.userName || "Explorer"}
        topic={config?.topic || ""}
        phase={phase}
        onRepeat={repeatLastExplanation}
        onSlowDown={setSpeechPace}
        onPauseBreak={pauseClass}
        onRaiseHand={raiseUserHand}
        onVisualAlert={triggerVisualAlert}
        onAnnounce={announce}
      />
    </div>
  );
}
