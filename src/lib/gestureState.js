// Shared, frame-rate mutable gesture state. Written by GesturePanel every
// video frame; read inside useFrame loops (no React re-renders per frame).
export const gestureState = {
  enabled: false,
  present: false, // a hand is visible
  palmOpen: false, // >= 4 fingers extended → look-around mode
  pointing: false, // index only → cursor mode
  clickPose: false, // index + middle up → click pose
  x: 0.5, // smoothed CURSOR position (index fingertip), mirrored
  y: 0.5,
  lookX: 0.5, // palm centre — steering channel for look-around (separate from cursor)
  lookY: 0.5,
  pinch: 1, // thumb-index distance / hand size (legacy, no longer drives zoom)
  pinching: false, // legacy — zoom is now two-handed
  twoHands: false, // both hands visible → zoom mode
  zoomK: 0, // accumulated zoom level 0..1 (two hands apart = in, together = out)
  zoomVel: 0, // per-update change in two-hand spread (consumed by the solar rig)
  raiseProgress: 0, // 0..1 toward the 3s hand-raise trigger
  facePresent: false, // attention-aware teaching signal
  lastFaceAt: 0, // timestamp of last face detection (0 = face tracking off)
  eyesClosed: false, // true when eyes are closed
  sleepyProgress: 0, // 0..1 toward the 3.5s sleepiness trigger
  isSleepy: false, // true when continuous eye closure triggers alert
  // ---- Eye Gaze & Dwell Selection for Mobility-Impaired Students ----
  eyeGazeEnabled: false,
  gazeX: 0.5, // 0..1 normalized screen X
  gazeY: 0.5, // 0..1 normalized screen Y
  dwellProgress: 0, // 0..1 dwell progress towards click
  dwellTargetText: "", // button or element currently being dwelled on
};

// Discrete gesture events: "pinch-select" ({detail:{x,y}}), "hand-raised"
export const gestureEvents = new EventTarget();
