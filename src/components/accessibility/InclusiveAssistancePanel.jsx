import { useEffect, useRef, useState } from "react";
import {
  ASSISTANCE_PRESETS,
  buildPseudonymousCode,
  createAssistanceSignal,
  triggerHaptic,
} from "../../lib/hapticVisualNotification";
import { performanceEngine } from "../../lib/performanceReportEngine";

/**
 * Silent 1-Tap Inclusive Assistance Drawer
 * Lets students with communication, hearing, or mobility challenges request
 * help, slow down, repeat, or take a sensory break without speaking aloud.
 */
export function InclusiveAssistancePanel({
  studentName = "Explorer",
  topic = "",
  phase = "teaching",
  onRepeat,
  onSlowDown,
  onPauseBreak,
  onRaiseHand,
  onVisualAlert,
  onAnnounce,
}) {
  const [open, setOpen] = useState(false);
  const [lastAck, setLastAck] = useState(null);
  const ackTimerRef = useRef(null);
  const clearTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (ackTimerRef.current) clearTimeout(ackTimerRef.current);
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    };
  }, []);

  const disabledPhase = ["break", "end", "dashboard"].includes(phase);
  const pseudonym = buildPseudonymousCode(studentName);

  const handlePresetClick = (preset) => {
    const signal = createAssistanceSignal({
      presetId: preset.id,
      studentIdentity: studentName,
      topic,
    });

    triggerHaptic("requestSent");
    performanceEngine.recordAssistanceEvent?.(preset.id);

    setLastAck({
      status: "pending",
      code: signal.pseudonym,
      text: `Private signal sent (${signal.pseudonym})`,
    });

    onVisualAlert?.({
      id: signal.id,
      title: `${preset.emoji} ${preset.label} Sent (${signal.pseudonym})`,
      message: "Your private assistance request has been delivered to your teacher.",
      type: preset.alertType,
    });
    onAnnounce?.(`${preset.label} request sent silently.`);

    if (preset.id === "repeat") {
      onRepeat?.();
    } else if (preset.id === "slow") {
      onSlowDown?.(0.75);
    } else if (preset.id === "break") {
      onPauseBreak?.();
    } else if (preset.id === "help") {
      onRaiseHand?.();
    }

    if (ackTimerRef.current) clearTimeout(ackTimerRef.current);
    ackTimerRef.current = setTimeout(() => {
      triggerHaptic("teacherAcknowledged");
      setLastAck({
        status: "acknowledged",
        code: signal.pseudonym,
        text: `${preset.ackTitle}: ${preset.ackMessage}`,
      });
      onVisualAlert?.({
        id: `${signal.id}-ack`,
        title: `✅ ${preset.ackTitle}`,
        message: preset.ackMessage,
        type: "info",
      });
      onAnnounce?.(`${preset.ackTitle}. ${preset.ackMessage}`);

      if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
      clearTimerRef.current = setTimeout(() => {
        setLastAck(null);
      }, 6000);
    }, 850);
  };

  return (
    <div className="inclusive-assist-dock" aria-label="Silent Inclusive Assistance">
      <button
        type="button"
        className={`assist-pill-btn ${open ? "active" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="inclusive-assist-drawer"
        title="Silent 1-tap assistance & sensory controls"
      >
        <span>🤝 Quick Help</span>
        <span className="assist-code-badge" title="Privacy-preserving student code">
          {pseudonym}
        </span>
      </button>

      {lastAck && (
        <div
          className={`assist-ack-banner ${lastAck.status}`}
          role="status"
          aria-live="polite"
        >
          {lastAck.text}
        </div>
      )}

      {open && (
        <div id="inclusive-assist-drawer" className="assist-drawer" role="region" aria-label="1-tap assistance presets">
          <div className="assist-drawer-header">
            <span>Silent Requests · Private Mode</span>
            <button
              type="button"
              className="assist-close-btn"
              onClick={() => setOpen(false)}
              aria-label="Close assistance drawer"
            >
              ✕
            </button>
          </div>
          <div className="assist-preset-grid">
            {ASSISTANCE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="assist-preset-btn"
                disabled={disabledPhase && preset.id !== "break"}
                onClick={() => handlePresetClick(preset)}
                aria-label={preset.ariaLabel}
              >
                <span className="assist-preset-emoji" aria-hidden="true">{preset.emoji}</span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
