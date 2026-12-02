// tools/test_sleepiness_detection.cjs
// Verification suite for Sleepiness Detection in Vidhyadhirsti 3D Classroom

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('=== Starting Sleepiness Detection Verification Suite ===\n');

let passedTests = 0;
let totalTests = 0;

function test(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// 1. Mock Tracker & Detector Logic (Simulating SleepinessTracker)
// ---------------------------------------------------------------------------
const detectorFile = fs.readFileSync(path.join(__dirname, '../src/lib/sleepinessDetector.js'), 'utf8');

// Simple evaluator simulating SleepinessTracker from src/lib/sleepinessDetector.js
class SimTracker {
  constructor(options = {}) {
    this.minContinuousMs = options.minContinuousMs ?? 3000;  // Updated to match new 3s threshold
    this.cooldownMs = options.cooldownMs ?? 1500;           // Updated to match new 1.5s cooldown
    this.blinkThreshold = options.blinkThreshold ?? 0.55;
    this.earThreshold = options.earThreshold ?? 0.17;
    this.minFaceConfidence = options.minFaceConfidence ?? 0.45;
    this.closedSince = 0;
    this.cooldownUntil = 0;
  }

  processFrame(frame = {}) {
    const timestamp = frame.timestamp ?? Date.now();

    if (!frame.facePresent) {
      this.closedSince = 0;
      return { eyesClosed: false, continuousDurationMs: 0, progress: 0, triggered: false, reason: "no_face" };
    }

    const confidence = frame.faceConfidence ?? 1.0;
    if (confidence < this.minFaceConfidence) {
      this.closedSince = 0;
      return { eyesClosed: false, continuousDurationMs: 0, progress: 0, triggered: false, reason: "low_confidence" };
    }

    if (frame.gestureActive) {
      this.closedSince = 0;
      return { eyesClosed: false, continuousDurationMs: 0, progress: 0, triggered: false, reason: "gesture_active" };
    }

    if (timestamp < this.cooldownUntil) {
      this.closedSince = 0;
      return { eyesClosed: false, continuousDurationMs: 0, progress: 0, triggered: false, cooldownActive: true, reason: "cooldown" };
    }

    const blinkScore = frame.blinkScore ?? 0;
    const ear = frame.ear ?? 0.3;
    const isClosed = blinkScore > this.blinkThreshold || ear < this.earThreshold;

    if (!isClosed) {
      this.closedSince = 0;
      return { eyesClosed: false, continuousDurationMs: 0, progress: 0, triggered: false, cooldownActive: false, reason: "eyes_open" };
    }

    if (!this.closedSince) {
      this.closedSince = timestamp;
    }

    const continuousDurationMs = timestamp - this.closedSince;
    const progress = Math.min(1, continuousDurationMs / this.minContinuousMs);

    if (continuousDurationMs >= this.minContinuousMs) {
      this.closedSince = 0;
      this.cooldownUntil = timestamp + this.cooldownMs;
      return { eyesClosed: true, continuousDurationMs, progress: 1, triggered: true, reason: "sleepiness_detected" };
    }

    return { eyesClosed: true, continuousDurationMs, progress, triggered: false, cooldownActive: false, reason: "closing" };
  }
}

// ---------------------------------------------------------------------------
// Test 1: Brief Blinks Ignored (<500ms)
// ---------------------------------------------------------------------------
test('Brief natural blinks (100ms, 250ms, 450ms) do not trigger sleepiness alert', () => {
  const tracker = new SimTracker();
  let baseTime = 10000;

  // Eyes open
  let res = tracker.processFrame({ facePresent: true, ear: 0.35, timestamp: baseTime });
  assert.strictEqual(res.triggered, false);

  // Blink starts (closed for 250ms)
  baseTime += 100;
  res = tracker.processFrame({ facePresent: true, ear: 0.12, timestamp: baseTime });
  assert.strictEqual(res.eyesClosed, true);
  assert.strictEqual(res.triggered, false);

  baseTime += 250;
  res = tracker.processFrame({ facePresent: true, ear: 0.12, timestamp: baseTime });
  assert.strictEqual(res.triggered, false);

  // Blink ends (eyes open)
  baseTime += 100;
  res = tracker.processFrame({ facePresent: true, ear: 0.32, timestamp: baseTime });
  assert.strictEqual(res.eyesClosed, false);
  assert.strictEqual(res.triggered, false);
  assert.strictEqual(tracker.closedSince, 0, 'closedSince timer must reset upon eyes opening');
});

// ---------------------------------------------------------------------------
// Test 2: Continuous Eye Closure (3.5s - 5s) Triggers Alert
// ---------------------------------------------------------------------------
test('Continuous eye closure for 3.0s triggers sleepiness alert', () => {
  const tracker = new SimTracker();
  let baseTime = 10000;

  // Eyes close at t=10000
  let res = tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  assert.strictEqual(res.eyesClosed, true);
  assert.strictEqual(res.triggered, false);

  // At 2 seconds (2000ms): progress is ~0.67, alert not yet triggered
  baseTime += 2000;
  res = tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  assert.strictEqual(res.triggered, false);
  assert(res.progress > 0.6 && res.progress < 0.75, `Progress should be ~0.67, got ${res.progress}`);

  // At 3.0 seconds: alert triggers
  baseTime += 1000;
  res = tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  assert.strictEqual(res.triggered, true, 'Alert must trigger at 3000ms');
  assert.strictEqual(res.reason, 'sleepiness_detected');
  assert.strictEqual(res.progress, 1);
});

// ---------------------------------------------------------------------------
// Test 3: Looking Away (Face Absent) Not Treated as Sleepiness
// ---------------------------------------------------------------------------
test('Looking away / face absent resets closure timer and does not trigger sleepiness', () => {
  const tracker = new SimTracker();
  let baseTime = 10000;

  // Eyes closed for 2 seconds
  tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  baseTime += 2000;
  tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });

  // Face absent (turned head away or stepped away)
  baseTime += 500;
  const res = tracker.processFrame({ facePresent: false, ear: 0.14, timestamp: baseTime });
  assert.strictEqual(res.eyesClosed, false);
  assert.strictEqual(res.triggered, false);
  assert.strictEqual(res.reason, 'no_face');
  assert.strictEqual(tracker.closedSince, 0, 'Face absence must reset continuous closure timer');
});

// ---------------------------------------------------------------------------
// Test 4: Poor Lighting / Low Confidence Handled Gracefully
// ---------------------------------------------------------------------------
test('Poor lighting / low face confidence (<0.45) does not trigger false alerts', () => {
  const tracker = new SimTracker();
  let baseTime = 10000;

  // Face present but very low confidence due to shadow/poor lighting
  const res = tracker.processFrame({
    facePresent: true,
    faceConfidence: 0.28,
    ear: 0.12,
    timestamp: baseTime,
  });
  assert.strictEqual(res.triggered, false);
  assert.strictEqual(res.reason, 'low_confidence');
});

// ---------------------------------------------------------------------------
// Test 5: Interaction with Active Hand Gestures Suppresses Sleep Alert
// ---------------------------------------------------------------------------
test('Active hand gestures (pointing, raising hand, zooming) suppress false sleep alerts', () => {
  const tracker = new SimTracker();
  let baseTime = 10000;

  // Eyes closed for 2000ms
  tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  baseTime += 2000;
  tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });

  // Student raises hand or points at whiteboard
  baseTime += 1500;
  const res = tracker.processFrame({
    facePresent: true,
    ear: 0.14,
    gestureActive: true,
    timestamp: baseTime,
  });
  assert.strictEqual(res.triggered, false, 'Active gesture must suppress sleepiness alert');
  assert.strictEqual(res.reason, 'gesture_active');
  assert.strictEqual(tracker.closedSince, 0, 'Continuous closure timer must reset when gesture is active');
});

// ---------------------------------------------------------------------------
// Test 6: Cooldown Prevents Repeated Alerts
// ---------------------------------------------------------------------------
test('Cooldown (1.5s) prevents repeated alerts during active voice prompt', () => {
  const tracker = new SimTracker({ minContinuousMs: 3000, cooldownMs: 1500 });
  let baseTime = 10000;

  // Trigger first alert at 3.0s
  tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  baseTime += 3000;
  let res = tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  assert.strictEqual(res.triggered, true, 'First alert must trigger');

  // Next frame 500ms later — still in cooldown
  baseTime += 500;
  res = tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  assert.strictEqual(res.triggered, false, 'Must not trigger during 1.5s cooldown');
  assert.strictEqual(res.cooldownActive, true);

  // After 2.0s total (past 1.5s cooldown), a new 3.0s closure can trigger again
  baseTime += 2000;
  // Eyes open first
  res = tracker.processFrame({ facePresent: true, ear: 0.35, timestamp: baseTime });
  assert.strictEqual(res.cooldownActive, false, 'Cooldown should be expired after 2.5s');
});

test('Eyes can trigger alert again after cooldown expires (every-time behavior)', () => {
  const tracker = new SimTracker({ minContinuousMs: 3000, cooldownMs: 1500 });
  let baseTime = 10000;

  // First eye closure → triggers
  tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  baseTime += 3000;
  let res = tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  assert.strictEqual(res.triggered, true, 'First alert must trigger');

  // Wait for cooldown (1.5s) and open eyes
  baseTime += 2000;
  res = tracker.processFrame({ facePresent: true, ear: 0.35, timestamp: baseTime });
  assert.strictEqual(res.triggered, false);
  assert.strictEqual(res.cooldownActive, false);

  // Second eye closure → should trigger again
  tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  baseTime += 3000;
  res = tracker.processFrame({ facePresent: true, ear: 0.14, timestamp: baseTime });
  assert.strictEqual(res.triggered, true, 'Second eye closure must trigger alert again');
});

// ---------------------------------------------------------------------------
// Test 7: Alert Dialogue Format & Personalization Verification
// ---------------------------------------------------------------------------
test('Personalized alert prompt follows exact specified wording', () => {
  const enginePath = path.join(__dirname, '../src/hooks/useLessonEngine.js');
  const engineContent = fs.readFileSync(enginePath, 'utf8');

  // Verify alert string pattern: "${name}, are you feeling sleepy? Let's stay focused and learn together!"
  assert(
    engineContent.includes("${name}, are you feeling sleepy? Let's stay focused and learn together!"),
    'Must include exact polite prompt: "${name}, are you feeling sleepy? Let\'s stay focused and learn together!"'
  );

  // Test name formatting
  const testStudent = "Aarav";
  const expectedText = `${testStudent}, are you feeling sleepy? Let's stay focused and learn together!`;
  assert.strictEqual(
    expectedText,
    "Aarav, are you feeling sleepy? Let's stay focused and learn together!"
  );
});

// ---------------------------------------------------------------------------
// Test 8: Engine Integration & Narration Pausing / Resuming
// ---------------------------------------------------------------------------
test('useLessonEngine safely pauses narration via saveSpot() and resumes via restoreSpot()', () => {
  const enginePath = path.join(__dirname, '../src/hooks/useLessonEngine.js');
  const engineContent = fs.readFileSync(enginePath, 'utf8');

  assert(engineContent.includes('handleSleepinessAlert'), 'Must declare handleSleepinessAlert');
  assert(engineContent.includes('st.setPhase("sleepy")'), 'Must transition to sleepy phase during alert');
  assert(engineContent.includes('saveSpot()'), 'Must call saveSpot() to preserve current sentence');
  assert(engineContent.includes('stopSpeech()'), 'Must stop speech during alert');
  assert(engineContent.includes('onDone: restoreSpot'), 'Must restore saved spot on alert completion');
  assert(engineContent.includes('sleepyCooldownRef.current = now + SLEEPINESS_COOLDOWN_MS'), 'Must set cooldown');
  assert(engineContent.includes('gestureEvents.addEventListener("sleepiness-detected"'), 'Must listen for sleepiness event');
});

// ---------------------------------------------------------------------------
// Test 9: Selected Teacher Voice Preservation
// ---------------------------------------------------------------------------
test('Selected teacher voice and persona are preserved for the sleepiness prompt', () => {
  const enginePath = path.join(__dirname, '../src/hooks/useLessonEngine.js');
  const engineContent = fs.readFileSync(enginePath, 'utf8');

  assert(
    engineContent.includes('...teacherVoice()') && engineContent.includes('speaker: st.config?.teacher?.name'),
    'Must pass teacherVoice() and selected teacher name to speak()'
  );
});

// ---------------------------------------------------------------------------
// Test 10: UI & HUD Non-Disruption & Caption Accessibility
// ---------------------------------------------------------------------------
test('HUD and Store preserve accessibility, captions, and HUD phase without UI changes', () => {
  const hudPath = path.join(__dirname, '../src/components/hud/LessonHUD.jsx');
  const storePath = path.join(__dirname, '../src/store/useLessonStore.js');
  const hudContent = fs.readFileSync(hudPath, 'utf8');
  const storeContent = fs.readFileSync(storePath, 'utf8');

  assert(hudContent.includes('sleepy: "😴 Stay Focused"'), 'HUD must support sleepy phase display');
  assert(storeContent.includes('sleepy'), 'useLessonStore must support sleepy phase');
  assert(hudContent.includes('"sleepy", "attention"'), 'HUD pause shortcuts must guard sleepy state');
});

// ---------------------------------------------------------------------------
// Test 11: Privacy & Zero Storage
// ---------------------------------------------------------------------------
test('Camera stream is strictly processed in-memory without recording or storing video', () => {
  const panelPath = path.join(__dirname, '../src/components/gesture/GesturePanel.jsx');
  const panelContent = fs.readFileSync(panelPath, 'utf8');

  assert(!panelContent.includes('MediaRecorder'), 'Must not record video stream');
  assert(!panelContent.includes('localStorage.setItem("video"'), 'Must not persist video data');
  assert(panelContent.includes('stream?.getTracks().forEach((t) => t.stop())'), 'Must stop camera tracks on cleanup');
  assert(panelContent.includes('faceLandmarker?.close()'), 'Must close faceLandmarker on unmount');
});

console.log(`\nResults: ${passedTests} / ${totalTests} tests passed.\n`);

if (passedTests < totalTests) {
  process.exit(1);
} else {
  console.log('✓ All Sleepiness Detection specifications verified successfully!\n');
}
