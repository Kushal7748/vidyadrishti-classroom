# 05 — 3D Classroom, Voice, Gestures & Computer Vision

---

## 3D Classroom

### Technology
- **Three.js** via `@react-three/fiber` (React wrapper) and `@react-three/drei` (helpers)
- Classroom mesh: `public/models/classroom.glb` (loaded with `useGLTF`)
- Teacher model: `public/models/cop/scene.gltf` (male) or a female GLTF (female)

### Scene Setup

File: `src/components/Experience.jsx`

```
Canvas (Three.js root, camera at position [0, 1.1, 4.6], fov 50)
  ├─ FPVCamera         — first-person head movement (reads gestureState)
  ├─ Environment       — "sunset" HDRI lighting preset
  ├─ ambientLight + directionalLight
  ├─ Classroom         — loads classroom.glb
  ├─ TeacherModel      — male or female GLTF, position [-12, -7.95, -14]
  ├─ Students          — animated classmate avatars
  └─ Whiteboard        — 3D surface for lesson content
```

### Teacher Model Selection

```javascript
// Experience.jsx:67
function TeacherModel() {
  const model3d = useLessonStore(s => s.config?.teacher?.model3d);
  const isMale = model3d === "male";
  return isMale
    ? <Teacher position={[-12,-7.95,-14]} rotation={[0,1,0]} />
    : <FemaleTeacher position={[-12,-7.95,-14]} rotation={[0,1,0]} />;
}
```
If `config.teacher.model3d` is `"male"` → loads cop GLTF. Default → female model.

### Animation States

The teacher's animation is driven by the `speaking` flag in Zustand:
```javascript
// Simplified from FemaleTeacher.jsx / Teacher.jsx
const speaking = useLessonStore(s => s.speaking);
// speaking = true → "Talk" animation clip
// speaking = false → "Idle" animation clip
```
Student classmates play their animations based on `raisedHandStudent` (which classmate is asking a question).

### VR Mode

Add `?vr=true` to the URL to activate `StereoRenderer` which splits the viewport into two eyes (left + right) with 64mm inter-pupillary distance separation. The phone sends gyroscope data via WebRTC to rotate the laptop's camera, completing the "budget VR" effect.

---

## Solar System Module

Files: `src/components/solar/SolarSystem.jsx`, `SolarHUD.jsx`, `EyeBackground.jsx`

Activated from the student dashboard by selecting "Solar System" topic and clicking the 🪐 button.

```
useLessonStore.enterSolar()
  → appMode = "solar"
  → App.jsx renders <SolarSystem> instead of <Experience>
```

**Features:**
- All 8 planets + Sun rendered as Three.js spheres with real textures from `src/components/solar/textures.js`
- Planets orbit in real-time
- Click any planet → shows info card
- 🙌 Two-hand zoom gesture → zooms the solar system camera
- "Eye mode" (`solarEye: true`) → webcam feed replaces space background (AR effect using `EyeBackground.jsx`)
- "Guided Tour" → AI narrates stops at each planet using the same TTS engine

**Planet data:** `src/data/solarData.js` — diameter, distance, orbital period, facts for each body.

---

## Hand Gesture Detection

File: `src/components/gesture/GesturePanel.jsx`

### How It Works

1. **MediaPipe HandLandmarker** runs on every animation frame via `requestAnimationFrame`
2. Returns 21 hand landmark points per hand (wrist, finger joints, fingertips)
3. The `analyse(landmarks)` function classifies each frame:

```javascript
function analyse(lm) {
  // Extended finger = tip further from wrist than its pip joint
  const ext = {};
  for (const [name, tip, pip] of [["index",8,6], ["middle",12,10], ...]) {
    ext[name] = dist(lm[tip], wrist) > dist(lm[pip], wrist) * 1.15;
  }
  return {
    palmOpen: extended >= 4,      // ✋ hand raise channel
    pointing: ext.index && !ext.middle && !ext.ring && !ext.pinky,  // ☝️ cursor
    clickPose: ext.index && ext.middle && !ext.ring && !ext.pinky,  // ✌️ click
    clickDist: dist(lm[8], lm[12]) / handSize,   // pinch distance for click
    ix: lm[8].x, iy: lm[8].y,    // index tip (cursor position)
    px: lm[9].x, py: lm[9].y,    // palm centre (look-around)
  };
}
```

### Gesture Map

| Gesture | Detection | Effect |
|---|---|---|
| ✋ Open palm held 3s in upper half | `palmOpen && y < 0.55` for 3000ms | Fires `"hand-raised"` event → triggers doubt flow |
| 🖐 Palm move (look around) | Palm centre position → `gestureState.lookX/Y` | Rotates FPV camera |
| ☝️ One finger pointing | `pointing = true` | Moves virtual cursor on screen |
| ✌️ Two fingers close together | `clickDist < 0.55` | Fires `.click()` on element under cursor |
| 🙌 Two hands — spread/contract | Index tip distance between hands | Zooms camera/solar system |

### Anti-Jitter System

```javascript
const CURSOR_DEADZONE = 0.01;    // ignore cursor movements < 1% screen
const LOOK_DEADZONE  = 0.015;    // ignore look-around < 1.5%
const PINCH_DEADBAND = 0.03;     // ignore tiny pinch tremor
const SMOOTHENING    = 5;        // cursor position easing divisor
```
Without these, natural hand tremor causes the cursor to shake. These thresholds make the cursor feel stable.

### Shared State

File: `src/lib/gestureState.js` — a plain JavaScript singleton object:
```javascript
export const gestureState = {
  enabled: false, present: false, palmOpen: false,
  pointing: false, clickPose: false,
  x: 0.5, y: 0.5,          // cursor position (0..1)
  lookX: 0.5, lookY: 0.5,  // look-around direction
  zoomK: 0.5,               // zoom level
  facePresent: false,       // for sleepiness check
  eyesClosed: false,        // eye closure detected
  isSleepy: false,          // alert triggered
};
export const gestureEvents = new EventTarget();
```
The `FPVCamera` reads `gestureState.lookX/Y` every frame. `useLessonEngine` listens to `gestureEvents`.

---

## Eye Closure (Sleepiness) Detection

File: `src/lib/sleepinessDetector.js`

### How It Works (Step by Step)

1. **MediaPipe FaceLandmarker** runs every 250ms (4× per second) — lighter than every frame
2. Returns 468 facial landmark points + blendshape scores
3. `calculateEyeMetrics(faceResult)` extracts:
   - **Blendshape score**: `eyeBlinkLeft` and `eyeBlinkRight` (average) — score 0–1, `>0.55` = closed
   - **EAR (Eye Aspect Ratio)**: calculated from 6 landmark points per eye — `<0.17` = closed

```javascript
// EAR formula — standard from computer vision literature
const ear = (verticalDist1 + verticalDist2) / (2 * horizontalDist);
// < 0.17 = eye closed
```

4. `SleepinessTracker.processFrame(metrics)` runs state machine:
   - Natural blink (<500ms) → ignored
   - Eyes closed **>3 seconds continuously** → triggers alert
   - **Suppressed if:** no face present, low confidence, OR student is actively gesturing
   - After alert: **1.5s cooldown** before next alert (configurable, currently responds frequently)
   - Triggers `gestureEvents.dispatchEvent(new Event("sleepiness-detected"))`

5. `useLessonEngine` listens for `"sleepiness-detected"`:
   - Pauses lesson
   - Teacher says "Hey! Are you still with me?"
   - Sets phase `"sleepy"` on store
   - After cooldown, resumes from saved position

### Why EAR + Blendshapes Together?

Using both methods makes detection more robust:
- Blendshapes work best when MediaPipe has high face confidence
- EAR works from raw geometry, more reliable in varied lighting
- Either crossing threshold = closure

---

## Voice System

### TTS Flow

File: `src/lib/tts.js`

```
speakLines(lines, opts)
  → speakViaServer() [primary]
      → fetchLineAudio(text, opts)
          → POST /api/tts
          → Server: Sarvam → Orpheus → Gemini chain
          → Returns base64 PCM audio
          → pcmBase64ToWavUrl() converts to WAV blob URL
          → new Audio(url).play()
  → On failure: speakOneBrowser() [per-line fallback]
      → window.speechSynthesis.speak(utterance)
  → 4+ consecutive failures: mark serverTTSBroken, all future lines use browser
```

**Pre-warming:** `warmSpeechCache(tasks)` runs immediately after the lesson plan arrives — fetches TTS audio for the ENTIRE lesson (concurrency 2 requests at a time) so speech plays instantly from cache when each line is reached.

### STT Flow

File: `src/lib/stt.js`

```
Student presses microphone button
  → navigator.mediaDevices.getUserMedia({ audio: true })
  → MediaRecorder records audio
  → On stop: sends base64 audio to POST /api/stt/transcribe
  → Sarvam Saaras transcribes → returns text
  → Text becomes the doubt question
  → POST /api/doubt → AI answer → spoken aloud
```

Browser `SpeechRecognition` API is used as fallback when Sarvam is not configured.

### Teacher Voice Configuration

Each teacher preset in `src/data/curriculum.js` includes:
```javascript
{
  name: "Miss Anaya",
  voiceGender: "female",
  voiceName: "Kore",         // Gemini TTS voice name
  orpheusVoice: "tara",      // Orpheus TTS voice name
  sarvamVoice: "priya",      // Sarvam TTS voice ID
  styleNote: "a warm encouraging Indian primary school teacher"
}
```
The lesson engine passes these to `speakLines()` → `/api/tts` → correct provider uses the matching voice.
