/**
 * eyeGazeEngine.js
 *
 * Implements calibration, iris tracking, and dwell selection for
 * students with quadriplegia, ALS, cerebral palsy, or severe hand immobility.
 *
 * 1. 5-Point Calibration Protocol (Top-Left, Top-Right, Center, Bottom-Left, Bottom-Right)
 * 2. Real-time Iris-To-Screen Mapping via Linear Regression / Bilinear Transform
 * 3. Exponential Moving Average (EMA) micro-saccade smoothing
 * 4. Dwell Time Selection (1.2s gaze hold on buttons triggers synthetic click)
 */

import { gestureState } from "./gestureState";

// Audio chime when dwell click succeeds
function playDwellChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.exponentialRampToValueAtTime(880.0, now + 0.12); // A5
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
    osc.start(now);
    osc.stop(now + 0.28);
  } catch { /* ignore blocked audio cue */ }
}

export class EyeGazeEngine {
  constructor(options = {}) {
    // FIX: Increased dwell time to 2.5 seconds so student must hold gaze
    // intentionally before a click fires. Eliminates accidental activations.
    this.dwellTimeMs = options.dwellTimeMs || 2500;
    this.cooldownMs = options.cooldownMs || 1200; // prevent double clicks after dwell
    // FIX: Lower EMA alpha = heavier smoothing = much less tremor/buffering.
    // 0.07 means only 7% of each new raw frame bleeds through per tick.
    this.smoothingAlpha = 0.07;
    // FIX: Dead-zone threshold — if gaze moves less than 1.5% of screen
    // width/height from its last position, do NOT update. Eliminates
    // flicker while the eye is actually still / stable.
    this.deadZoneThreshold = 0.015;

    // Default affine transform mapping [normalized iris vector] to [0..1 screen]
    this.transform = {
      xOffset: -0.42,
      xScale: 4.8,
      yOffset: -0.38,
      yScale: 5.2,
    };

    this.smoothX = 0.5;
    this.smoothY = 0.5;

    // Dwell tracking
    this.currentDwellTarget = null;
    this.dwellStartTime = 0;
    this.dwellCooldownUntil = 0;
  }

  /**
   * Calculate normalized iris vector from 478 MediaPipe landmarks
   * Left Iris: 468, Eye corners: 33, 133
   * Right Iris: 473, Eye corners: 362, 263
   *
   * IMPORTANT: Webcam video is rendered MIRRORED (like a mirror). This means
   * when the person looks LEFT, the iris landmark X increases (moves right in
   * the mirrored frame). We must invert X with (1 - normX) so that gaze LEFT
   * maps to screen LEFT correctly.
   */
  extractPupilVector(landmarks) {
    if (!landmarks || landmarks.length < 475) {
      return null;
    }

    // Left eye calculations
    const leftIris = landmarks[468];
    const leftInner = landmarks[133];
    const leftOuter = landmarks[33];
    const leftTop = landmarks[159];
    const leftBottom = landmarks[145];

    const leftWidth = Math.hypot(leftInner.x - leftOuter.x, leftInner.y - leftOuter.y);
    const leftHeight = Math.hypot(leftTop.x - leftBottom.x, leftTop.y - leftBottom.y);

    if (leftWidth < 1e-4 || leftHeight < 1e-4) return null;

    // Normalized position within the left eye bounding box (0 = outer, 1 = inner)
    const leftNormX = (leftIris.x - leftOuter.x) / leftWidth;
    const leftNormY = (leftIris.y - leftTop.y) / leftHeight;

    // Right eye calculations
    const rightIris = landmarks[473];
    const rightInner = landmarks[362];
    const rightOuter = landmarks[263];
    const rightTop = landmarks[386];
    const rightBottom = landmarks[374];

    const rightWidth = Math.hypot(rightOuter.x - rightInner.x, rightOuter.y - rightInner.y);
    const rightHeight = Math.hypot(rightTop.x - rightBottom.x, rightTop.y - rightBottom.y);

    if (rightWidth < 1e-4 || rightHeight < 1e-4) return null;

    const rightNormX = (rightIris.x - rightInner.x) / rightWidth;
    const rightNormY = (rightIris.y - rightTop.y) / rightHeight;

    // Average both eyes
    const avgX = (leftNormX + rightNormX) / 2;
    const avgY = (leftNormY + rightNormY) / 2;

    // FIX: Mirror correction — webcam video is horizontally flipped.
    // Invert X so looking LEFT moves cursor LEFT on screen.
    return { x: 1 - avgX, y: avgY };
  }

  /**
   * Apply calibration transform, dead-zone filter, and EMA smoothing
   * to project gaze onto screen.
   *
   * Dead-zone: if raw gaze barely moved (< 1.5% screen), skip the update
   * entirely so the cursor stays rock-steady when the eye is actually still.
   * EMA smoothing alpha = 0.07 (very heavy) to absorb natural saccade tremor.
   */
  updateGaze(pupil) {
    if (!pupil) return null;

    // Raw mapped screen coordinates
    const rawX = (pupil.x + this.transform.xOffset) * this.transform.xScale;
    const rawY = (pupil.y + this.transform.yOffset) * this.transform.yScale;

    // Clamp 0..1
    const clampedX = Math.max(0.02, Math.min(0.98, rawX));
    const clampedY = Math.max(0.02, Math.min(0.98, rawY));

    // FIX: Dead-zone — if the movement is smaller than the threshold, do NOT
    // update the EMA at all. This eliminates tremor when the eye is stable.
    const dx = Math.abs(clampedX - this.smoothX);
    const dy = Math.abs(clampedY - this.smoothY);
    if (dx < this.deadZoneThreshold && dy < this.deadZoneThreshold) {
      // Eye is essentially still — hold position, just run dwell check
      gestureState.gazeX = this.smoothX;
      gestureState.gazeY = this.smoothY;
      this.checkDwell(this.smoothX, this.smoothY);
      return { x: this.smoothX, y: this.smoothY };
    }

    // EMA smoothing to eliminate micro-saccade tremor
    this.smoothX = this.smoothX * (1 - this.smoothingAlpha) + clampedX * this.smoothingAlpha;
    this.smoothY = this.smoothY * (1 - this.smoothingAlpha) + clampedY * this.smoothingAlpha;

    gestureState.gazeX = this.smoothX;
    gestureState.gazeY = this.smoothY;

    this.checkDwell(this.smoothX, this.smoothY);

    return { x: this.smoothX, y: this.smoothY };
  }

  /**
   * Hit-test underlying element and handle dwell countdown.
   *
   * FIX: Added an "abandon threshold" — if the smoothed gaze wanders more
   * than 4% of screen away from where the dwell started, reset the dwell
   * timer. Prevents partial-progress accumulating across accidental glances.
   */
  checkDwell(normX, normY) {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const now = performance.now();
    if (now < this.dwellCooldownUntil) {
      gestureState.dwellProgress = 0;
      return;
    }

    const screenX = normX * window.innerWidth;
    const screenY = normY * window.innerHeight;

    // Find the element at current gaze point
    const el = document.elementFromPoint(screenX, screenY);
    const clickable = el ? el.closest("button, a, input, [role='button'], .hud-btn, .clickable") : null;

    if (!clickable) {
      this.currentDwellTarget = null;
      this.dwellStartTime = 0;
      this.dwellStartX = null;
      this.dwellStartY = null;
      gestureState.dwellProgress = 0;
      gestureState.dwellTargetText = "";
      return;
    }

    // Starting to look at a new element — record anchor position
    if (this.currentDwellTarget !== clickable) {
      this.currentDwellTarget = clickable;
      this.dwellStartTime = now;
      this.dwellStartX = normX;
      this.dwellStartY = normY;
      gestureState.dwellProgress = 0;
      gestureState.dwellTargetText = (clickable.innerText || clickable.getAttribute("aria-label") || "Action").slice(0, 24);
      return;
    }

    // FIX: Abandon check — if gaze drifted > 4% from where dwell started, reset.
    // This prevents the ring from filling while the eye is actually wandering.
    if (this.dwellStartX !== null) {
      const driftX = Math.abs(normX - this.dwellStartX);
      const driftY = Math.abs(normY - this.dwellStartY);
      if (driftX > 0.04 || driftY > 0.04) {
        this.dwellStartTime = now;
        this.dwellStartX = normX;
        this.dwellStartY = normY;
        gestureState.dwellProgress = 0;
        return;
      }
    }

    // Progressing on same element
    const elapsed = now - this.dwellStartTime;
    const progress = Math.min(1.0, elapsed / this.dwellTimeMs);
    gestureState.dwellProgress = progress;

    if (progress >= 1.0) {
      // Trigger click!
      playDwellChime();
      try {
        clickable.click();
      } catch (err) {
        console.warn("[EyeGaze] Synthetic dwell click:", err);
      }
      this.dwellCooldownUntil = now + this.cooldownMs;
      this.currentDwellTarget = null;
      this.dwellStartTime = 0;
      this.dwellStartX = null;
      this.dwellStartY = null;
      gestureState.dwellProgress = 0;
    }
  }

  /**
   * Set calibration values from the 5-point calibration screen
   */
  setCalibrationPoints(points) {
    // points: Array of { screenX, screenY, pupilX, pupilY }
    if (!points || points.length < 3) return;

    // Calculate bounding box in pupil space vs screen space
    const minPupilX = Math.min(...points.map((p) => p.pupilX));
    const maxPupilX = Math.max(...points.map((p) => p.pupilX));
    const minPupilY = Math.min(...points.map((p) => p.pupilY));
    const maxPupilY = Math.max(...points.map((p) => p.pupilY));

    const spanX = Math.max(0.04, maxPupilX - minPupilX);
    const spanY = Math.max(0.04, maxPupilY - minPupilY);

    this.transform.xScale = 0.8 / spanX;
    this.transform.xOffset = -minPupilX;

    this.transform.yScale = 0.8 / spanY;
    this.transform.yOffset = -minPupilY;
  }
}

export const eyeGazeEngine = new EyeGazeEngine();
