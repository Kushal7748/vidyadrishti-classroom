import { useState, useEffect, useRef, useCallback } from "react";
import { useLessonStore } from "../../store/useLessonStore";
import { gestureState } from "../../lib/gestureState";
import { eyeGazeEngine } from "../../lib/eyeGazeEngine";
import { pickVoice } from "../../lib/tts";

const CALIBRATION_POINTS = [
  { id: "top-left",     x: 0.10, y: 0.10, label: "Look Here (1/5)" },
  { id: "top-right",   x: 0.90, y: 0.10, label: "Look Here (2/5)" },
  { id: "center",      x: 0.50, y: 0.50, label: "Look Here (3/5)" },
  { id: "bottom-left", x: 0.10, y: 0.90, label: "Look Here (4/5)" },
  { id: "bottom-right",x: 0.90, y: 0.90, label: "Look Here (5/5)" },
];

// FIX: How long the student must hold their gaze on each calibration dot.
// 2.5 seconds gives enough time for the iris vector to stabilise.
const CALIBRATION_HOLD_MS = 2500;

export function EyeGazeCalibrationModal({ onComplete, onCancel }) {
  const [pointIndex, setPointIndex] = useState(0);
  // FIX: countdown now ticks from 2.5s down to 0 (matches CALIBRATION_HOLD_MS)
  const [countdown, setCountdown] = useState(CALIBRATION_HOLD_MS / 1000);
  const collectedPointsRef = useRef([]);
  // FIX: accumulate multiple iris samples per point, average them, for better accuracy
  const sampleBufferRef = useRef([]);

  const currentTarget = CALIBRATION_POINTS[pointIndex];

  useEffect(() => {
    // Spoken prompt for accessible navigation
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(
        `Calibration point ${pointIndex + 1} of 5. Please keep your eyes on the pulsing target dot until it turns green.`
      );
      u.rate = 0.95;
      u.pitch = 1.1;
      u.lang = "en-IN";
      const v = pickVoice("female");
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    }

    setCountdown(CALIBRATION_HOLD_MS / 1000);
    sampleBufferRef.current = [];

    // Tick countdown display every 100ms
    const interval = setInterval(() => {
      setCountdown((prev) => Math.max(0, parseFloat((prev - 0.1).toFixed(1))));
      // FIX: continuously sample the gaze while student holds on the dot
      const gx = gestureState.gazeX;
      const gy = gestureState.gazeY;
      // Only record if gazeX/Y have been written (not still at default 0.5/0.5 before engine starts)
      if (gx !== undefined) {
        sampleBufferRef.current.push({ gx, gy });
      }
    }, 100);

    // After CALIBRATION_HOLD_MS, record this point and move on
    const timer = setTimeout(() => {
      clearInterval(interval);

      // FIX: Average all samples collected during the hold period for this point.
      // This is far more accurate than a single snapshot.
      const samples = sampleBufferRef.current;
      const avgGazeX = samples.length > 0
        ? samples.reduce((s, p) => s + p.gx, 0) / samples.length
        : gestureState.gazeX || 0.5;
      const avgGazeY = samples.length > 0
        ? samples.reduce((s, p) => s + p.gy, 0) / samples.length
        : gestureState.gazeY || 0.5;

      collectedPointsRef.current.push({
        screenX: currentTarget.x,
        screenY: currentTarget.y,
        // The engine already does mirror correction in extractPupilVector.
        // Pass the averaged gazeX/Y (which are already in screen space after EMA).
        pupilX: avgGazeX,
        pupilY: avgGazeY,
      });

      if (pointIndex < CALIBRATION_POINTS.length - 1) {
        setPointIndex((prev) => prev + 1);
      } else {
        // Finished calibration!
        eyeGazeEngine.setCalibrationPoints(collectedPointsRef.current);
        useLessonStore.getState().setGazeCalibrated(true);
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          const u = new SpeechSynthesisUtterance(
            "Eye gaze calibration completed successfully. Look at any button for 2 and a half seconds to click it."
          );
          u.rate = 0.95;
          u.pitch = 1.1;
          u.lang = "en-IN";
          const v = pickVoice("female");
          if (v) u.voice = v;
          window.speechSynthesis.speak(u);
        }
        onComplete();
      }
    }, CALIBRATION_HOLD_MS);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [pointIndex, currentTarget, onComplete]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 999999,
        background: "rgba(5, 10, 30, 0.97)",
        backdropFilter: "blur(18px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
        color: "#ffffff",
      }}
    >
      {/* Header */}
      <div style={{ position: "absolute", top: "28px", textAlign: "center" }}>
        <h2 style={{ fontSize: "24px", fontWeight: "800", color: "#818cf8", margin: "0 0 6px 0" }}>
          👁️ Eye-Gaze Calibration
        </h2>
        <p style={{ fontSize: "14px", color: "#cbd5e1", margin: "0 0 4px 0" }}>
          Fix your eyes <strong>exactly</strong> on the pulsing dot. Keep still until it turns green.
        </p>
        <p style={{ fontSize: "12px", color: "#94a3b8", margin: 0 }}>
          Point {pointIndex + 1} of {CALIBRATION_POINTS.length} — Hold for 2.5 seconds
        </p>
      </div>

      {/* Calibration dot with countdown ring */}
      <div
        style={{
          position: "absolute",
          left: `${currentTarget.x * 100}%`,
          top: `${currentTarget.y * 100}%`,
          transform: "translate(-50%, -50%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "10px",
        }}
      >
        {/* SVG countdown ring around the dot */}
        <div style={{ position: "relative", width: "72px", height: "72px" }}>
          <svg
            width="72"
            height="72"
            style={{ position: "absolute", top: 0, left: 0, transform: "rotate(-90deg)" }}
          >
            {/* Track ring */}
            <circle cx="36" cy="36" r="32" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
            {/* FIX: Progress ring shrinks from full to 0 as countdown ticks down */}
            <circle
              cx="36"
              cy="36"
              r="32"
              fill="none"
              stroke={countdown <= 0.3 ? "#22c55e" : "#818cf8"}
              strokeWidth="4"
              strokeDasharray={2 * Math.PI * 32}
              strokeDashoffset={2 * Math.PI * 32 * (1 - countdown / (CALIBRATION_HOLD_MS / 1000))}
              strokeLinecap="round"
              style={{ transition: "stroke-dashoffset 0.1s linear, stroke 0.2s ease" }}
            />
          </svg>
          {/* The dot itself */}
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              background: countdown <= 0.3
                ? "radial-gradient(circle, #22c55e 20%, #16a34a 100%)"
                : "radial-gradient(circle, #a855f7 20%, #6366f1 100%)",
              boxShadow: countdown <= 0.3 ? "0 0 35px #22c55e" : "0 0 35px #818cf8",
              border: "3px solid #ffffff",
              animation: "pulse 1.0s infinite",
              display: "grid",
              placeItems: "center",
              fontWeight: "800",
              fontSize: "15px",
              transition: "background 0.2s ease, box-shadow 0.2s ease",
            }}
          >
            {pointIndex + 1}
          </div>
        </div>

        <span
          style={{
            fontSize: "13px",
            fontWeight: "700",
            background: "rgba(0,0,0,0.7)",
            padding: "4px 12px",
            borderRadius: "99px",
            color: countdown <= 0.3 ? "#4ade80" : "#e2e8f0",
          }}
        >
          {countdown <= 0.3 ? "✓ Captured!" : `${countdown.toFixed(1)}s — ${currentTarget.label}`}
        </span>
      </div>

      {/* Progress bar at bottom */}
      <div
        style={{
          position: "absolute",
          bottom: "80px",
          left: "50%",
          transform: "translateX(-50%)",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: "13px", color: "#94a3b8", marginBottom: "10px" }}>
          Calibration Progress
        </div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          {CALIBRATION_POINTS.map((_, i) => (
            <div
              key={i}
              style={{
                width: "14px",
                height: "14px",
                borderRadius: "50%",
                background: i < pointIndex
                  ? "#22c55e"
                  : i === pointIndex
                  ? "#818cf8"
                  : "rgba(255,255,255,0.15)",
                boxShadow: i === pointIndex ? "0 0 10px #818cf8" : "none",
                transition: "background 0.3s ease",
              }}
            />
          ))}
        </div>
      </div>

      {/* Cancel button */}
      <button
        onClick={onCancel}
        style={{
          position: "absolute",
          bottom: "32px",
          background: "rgba(255, 255, 255, 0.08)",
          color: "#94a3b8",
          border: "1px solid rgba(255, 255, 255, 0.2)",
          padding: "8px 20px",
          borderRadius: "10px",
          cursor: "pointer",
          fontWeight: "600",
          fontSize: "13px",
        }}
      >
        Skip Calibration
      </button>
    </div>
  );
}

/**
 * EyeGazeCursor:
 * Renders the glowing gaze cursor on screen and visualizes dwell progress circle
 */
export function EyeGazeCursor() {
  const isEyeGazeMode = useLessonStore((s) => s.isEyeGazeMode);
  const gazeCalibrated = useLessonStore((s) => s.gazeCalibrated);
  const setGazeCalibrated = useLessonStore((s) => s.setGazeCalibrated);

  const [showCalibration, setShowCalibration] = useState(false);
  const cursorRef = useRef(null);
  const progressCircleRef = useRef(null);
  const labelRef = useRef(null);

  useEffect(() => {
    if (isEyeGazeMode && !gazeCalibrated) {
      setShowCalibration(true);
    }
  }, [isEyeGazeMode, gazeCalibrated]);

  useEffect(() => {
    if (!isEyeGazeMode) return;

    let raf;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!cursorRef.current) return;

      const x = (gestureState.gazeX || 0.5) * window.innerWidth;
      const y = (gestureState.gazeY || 0.5) * window.innerHeight;
      const progress = gestureState.dwellProgress || 0;
      const targetText = gestureState.dwellTargetText || "";

      cursorRef.current.style.transform = `translate(${x - 20}px, ${y - 20}px)`;

      if (progressCircleRef.current) {
        // SVG circle stroke-dashoffset for circular progress fill
        const circumference = 2 * Math.PI * 18; // radius 18
        const offset = circumference - progress * circumference;
        progressCircleRef.current.style.strokeDashoffset = offset;
        progressCircleRef.current.style.stroke = progress >= 0.95 ? "#22c55e" : "#818cf8";
      }

      if (labelRef.current) {
        if (progress > 0.05 && targetText) {
          const remaining = ((1 - progress) * 2.5).toFixed(1);
          labelRef.current.innerText = `${targetText} — ${remaining}s`;
          labelRef.current.style.opacity = "1";
        } else {
          labelRef.current.style.opacity = "0";
        }
      }
    };

    tick();
    return () => cancelAnimationFrame(raf);
  }, [isEyeGazeMode]);

  if (!isEyeGazeMode) return null;

  return (
    <>
      {showCalibration && (
        <EyeGazeCalibrationModal
          onComplete={() => {
            setShowCalibration(false);
            setGazeCalibrated(true);
          }}
          onCancel={() => setShowCalibration(false)}
        />
      )}

      {/* Floating Eye Gaze Cursor with Circular Dwell Ring */}
      <div
        ref={cursorRef}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "40px",
          height: "40px",
          pointerEvents: "none",
          zIndex: 9999999,
          willChange: "transform",
        }}
      >
        <svg width="40" height="40" style={{ transform: "rotate(-90deg)" }}>
          {/* Background Ring */}
          <circle
            cx="20"
            cy="20"
            r="18"
            fill="rgba(49, 46, 129, 0.45)"
            stroke="rgba(255, 255, 255, 0.3)"
            strokeWidth="3"
          />
          {/* Active Dwell Progress Arc */}
          <circle
            ref={progressCircleRef}
            cx="20"
            cy="20"
            r="18"
            fill="none"
            stroke="#818cf8"
            strokeWidth="3.5"
            strokeDasharray={2 * Math.PI * 18}
            strokeDashoffset={2 * Math.PI * 18}
            strokeLinecap="round"
          />
        </svg>

        {/* Center Iris Dot */}
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: "8px",
            height: "8px",
            borderRadius: "50%",
            background: "#ffffff",
            boxShadow: "0 0 8px #6366f1",
          }}
        />

        {/* Dwell Action Label */}
        <div
          ref={labelRef}
          style={{
            position: "absolute",
            top: "44px",
            left: "50%",
            transform: "translateX(-50%)",
            background: "rgba(15, 23, 42, 0.9)",
            color: "#ffffff",
            padding: "2px 8px",
            borderRadius: "6px",
            fontSize: "11px",
            fontWeight: "700",
            whiteSpace: "nowrap",
            boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
            border: "1px solid #818cf8",
            opacity: 0,
            transition: "opacity 0.15s ease",
          }}
        />
      </div>

      {/* Recalibrate helper pill */}
      <button
        onClick={() => setShowCalibration(true)}
        style={{
          position: "fixed",
          bottom: "16px",
          right: "130px",
          zIndex: 99999,
          background: "rgba(30, 27, 75, 0.9)",
          color: "#c7d2fe",
          border: "1px solid #818cf8",
          padding: "6px 12px",
          borderRadius: "99px",
          fontSize: "11px",
          fontWeight: 700,
          cursor: "pointer",
          backdropFilter: "blur(6px)",
          boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
        }}
        title="Recalibrate eye tracking targets"
      >
        👁️ Recalibrate Eyes
      </button>
    </>
  );
}
