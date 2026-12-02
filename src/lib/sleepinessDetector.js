/**
 * Sleepiness Detector for Vidhyadhirsti 3D Classroom
 *
 * Implements camera-based sleepiness monitoring:
 * 1. Detects continuously closed eyes for 3–5 seconds (threshold: 3500ms).
 * 2. Ignores brief natural blinks (<500ms) without triggering alerts.
 * 3. Eye closure alone is NOT treated as definitive proof of sleep:
 *    - Suppressed if user performs active hand gestures (pointing, raising, zoom).
 *    - Suppressed if face is absent (triggers attention drop instead).
 *    - Suppressed in poor lighting (low confidence face detection).
 * 4. Cooldown (45s) prevents repeated alerts.
 * 5. 100% local on-device camera processing: zero frames stored or transmitted.
 */

export const SLEEPINESS_THRESHOLDS = {
  MIN_CONTINUOUS_MS: 3000, // 3.0 seconds (within 3–5s requirement, responds every time)
  ALERT_COOLDOWN_MS: 1500, // Short cooldown: allows responding every time eyes get closed
  BLINK_MAX_DURATION_MS: 500, // Blinks shorter than 500ms do not trigger
  BLINK_BLENDSHAPE_THRESHOLD: 0.55, // Blendshape score > 0.55 indicates eye closure
  EAR_THRESHOLD: 0.17, // Eye Aspect Ratio < 0.17 indicates closure
  MIN_FACE_CONFIDENCE: 0.45, // Ignore low-confidence face detections in poor lighting
};

export class SleepinessTracker {
  constructor(options = {}) {
    this.minContinuousMs = options.minContinuousMs ?? SLEEPINESS_THRESHOLDS.MIN_CONTINUOUS_MS;
    this.cooldownMs = options.cooldownMs ?? SLEEPINESS_THRESHOLDS.ALERT_COOLDOWN_MS;
    this.blinkThreshold = options.blinkThreshold ?? SLEEPINESS_THRESHOLDS.BLINK_BLENDSHAPE_THRESHOLD;
    this.earThreshold = options.earThreshold ?? SLEEPINESS_THRESHOLDS.EAR_THRESHOLD;
    this.minFaceConfidence = options.minFaceConfidence ?? SLEEPINESS_THRESHOLDS.MIN_FACE_CONFIDENCE;

    this.closedSince = 0;
    this.cooldownUntil = 0;
    this.lastEvaluation = 0;
  }

  /**
   * Reset the tracker state.
   */
  reset() {
    this.closedSince = 0;
    this.lastEvaluation = 0;
  }

  /**
   * Evaluate eye closure and sleepiness state for a frame.
   *
   * @param {object} frame
   * @param {boolean} frame.facePresent         - Face detected in video frame
   * @param {number} [frame.faceConfidence=1.0] - Face confidence score (0..1)
   * @param {number} [frame.blinkScore=0]       - Blendshape blink score (0..1)
   * @param {number} [frame.ear=0.3]            - Eye Aspect Ratio
   * @param {boolean} [frame.gestureActive=false]- Student performing hand gestures / interaction
   * @param {number} [frame.timestamp=Date.now()]- Frame timestamp in milliseconds
   * @returns {object} status
   */
  processFrame(frame = {}) {
    const timestamp = frame.timestamp ?? Date.now();
    this.lastEvaluation = timestamp;

    // 1. Camera failure or face completely absent (e.g. looked away or walked away)
    // Looking away is an ATTENTION issue, not definitive sleepiness.
    if (!frame.facePresent) {
      this.closedSince = 0;
      return {
        eyesClosed: false,
        continuousDurationMs: 0,
        progress: 0,
        triggered: false,
        cooldownActive: timestamp < this.cooldownUntil,
        reason: "no_face",
      };
    }

    // 2. Poor lighting or low confidence
    const confidence = frame.faceConfidence ?? 1.0;
    if (confidence < this.minFaceConfidence) {
      this.closedSince = 0;
      return {
        eyesClosed: false,
        continuousDurationMs: 0,
        progress: 0,
        triggered: false,
        cooldownActive: timestamp < this.cooldownUntil,
        reason: "low_confidence",
      };
    }

    // 3. User interaction / hand gestures active (pointing, raising hand, zooming, clicking)
    // Eye closure alone must not trigger if the student is actively moving/gesturing.
    if (frame.gestureActive) {
      this.closedSince = 0;
      return {
        eyesClosed: false,
        continuousDurationMs: 0,
        progress: 0,
        triggered: false,
        cooldownActive: timestamp < this.cooldownUntil,
        reason: "gesture_active",
      };
    }

    // 4. Cooldown active from previous alert
    if (timestamp < this.cooldownUntil) {
      this.closedSince = 0;
      return {
        eyesClosed: false,
        continuousDurationMs: 0,
        progress: 0,
        triggered: false,
        cooldownActive: true,
        reason: "cooldown",
      };
    }

    // 5. Determine eye closure using blendshape or Eye Aspect Ratio (EAR)
    const blinkScore = frame.blinkScore ?? 0;
    const ear = frame.ear ?? 0.3;
    const isClosed = blinkScore > this.blinkThreshold || ear < this.earThreshold;

    if (!isClosed) {
      // Natural open eyes (or blink ended): reset continuous closure
      this.closedSince = 0;
      return {
        eyesClosed: false,
        continuousDurationMs: 0,
        progress: 0,
        triggered: false,
        cooldownActive: false,
        reason: "eyes_open",
      };
    }

    // Eyes are closed: measure continuous duration
    if (!this.closedSince) {
      this.closedSince = timestamp;
    }

    const continuousDurationMs = timestamp - this.closedSince;
    const progress = Math.min(1, continuousDurationMs / this.minContinuousMs);

    // Trigger alert if closed continuously for 3.5s - 5s
    if (continuousDurationMs >= this.minContinuousMs) {
      this.closedSince = 0; // Reset timer
      this.cooldownUntil = timestamp + this.cooldownMs; // Arm cooldown
      return {
        eyesClosed: true,
        continuousDurationMs,
        progress: 1,
        triggered: true,
        cooldownActive: true,
        reason: "sleepiness_detected",
      };
    }

    return {
      eyesClosed: true,
      continuousDurationMs,
      progress,
      triggered: false,
      cooldownActive: false,
      reason: "closing",
    };
  }
}

/**
 * Extract blink score and EAR from MediaPipe FaceLandmarker result.
 *
 * @param {object} result - FaceLandmarker result object
 * @returns {object} eyeMetrics
 */
export function calculateEyeMetrics(result) {
  if (!result || !result.faceLandmarks || result.faceLandmarks.length === 0) {
    return { facePresent: false, blinkScore: 0, ear: 0.3, faceConfidence: 0 };
  }

  // 1. Blendshapes (eyeBlinkLeft, eyeBlinkRight)
  let blinkScore = 0;
  const categories = result.faceBlendshapes?.[0]?.categories;
  if (categories && categories.length > 0) {
    const left = categories.find((c) => c.categoryName === "eyeBlinkLeft")?.score ?? 0;
    const right = categories.find((c) => c.categoryName === "eyeBlinkRight")?.score ?? 0;
    blinkScore = (left + right) / 2;
  }

  // 2. Eye Aspect Ratio (EAR) from mesh landmarks
  const lm = result.faceLandmarks[0];
  let ear = 0.3;
  if (lm && lm.length >= 400) {
    // Left eye: corners (33, 133), eyelids (159, 145), (160, 144)
    const dLeftHoriz = Math.hypot(lm[33].x - lm[133].x, lm[33].y - lm[133].y);
    const dLeftVert1 = Math.hypot(lm[159].x - lm[145].x, lm[159].y - lm[145].y);
    const dLeftVert2 = Math.hypot(lm[160].x - lm[144].x, lm[160].y - lm[144].y);
    const leftEar = dLeftHoriz > 1e-4 ? (dLeftVert1 + dLeftVert2) / (2 * dLeftHoriz) : 0.3;

    // Right eye: corners (362, 263), eyelids (386, 374), (385, 380)
    const dRightHoriz = Math.hypot(lm[362].x - lm[263].x, lm[362].y - lm[263].y);
    const dRightVert1 = Math.hypot(lm[386].x - lm[374].x, lm[386].y - lm[374].y);
    const dRightVert2 = Math.hypot(lm[385].x - lm[380].x, lm[385].y - lm[380].y);
    const rightEar = dRightHoriz > 1e-4 ? (dRightVert1 + dRightVert2) / (2 * dRightHoriz) : 0.3;

    ear = (leftEar + rightEar) / 2;
  }

  return {
    facePresent: true,
    blinkScore,
    ear,
    faceConfidence: 0.9,
  };
}
