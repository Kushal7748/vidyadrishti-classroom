# Baseline Architecture Audit — Vidhyadhirsti HR26-AI-01

**Date:** 9 October 2026  
**Phase:** Phase 00 — Baseline Audit and Safety Freeze  
**Target:** Hackathon Problem Statement HR26-AI-01 (Learning Experiences)

---

## 1. Executive Summary

Vidhyadhirsti is an interactive "Desktop VR" classroom simulator targeted at children aged 6–10 (Classes 1–4). It renders a 3D classroom using Three.js / React Three Fiber, choreographs an animated teacher and virtual classmates, updates a synchronized whiteboard, and captures learner gestures via MediaPipe webcam tracking. 

The purpose of the HR26-AI-01 upgrade is **not** to replace this visual product, but to fine-tune and augment it into a genuine predictive adaptive learning system powered by Agnes.ai (`agnes-3.0-flash`), persistent learner state, conflict-resolving knowledge trust, and proactive gap prediction.

---

## 2. Baseline Component & Route Audit

### 2.1 Frontend Routing & Top-Level Architecture
- **Single Page Application (SPA):** Driven by React 18, Vite 5.2, and Zustand (`src/store/useLessonStore.js`).
- **Modes:**
  - `phase === "dashboard" | "loading" | "error"`: Renders `<Dashboard />` (`src/components/dashboard/Dashboard.jsx`).
  - `phase` in active classroom (`intro`, `teaching`, `peerQuestion`, `doubt`, `whiteboard`, `recap`, `quiz`, `break`, `end`):
    - When `appMode === "classroom"`: Renders `<Experience />`, `<LessonHUD />`, `<ExcalidrawBoard />`, `<GesturePanel />`, `<GestureCursor />`.
    - When `appMode === "solar"`: Renders `<EyeBackground />`, `<SolarSystem />`, `<SolarHUD />`.
  - Client / Mirror Mode (`?role=client`): Renders WebRTC streaming receiver for phone-in-VR frame viewing with gyroscope transmission.
- **Separate Marketing App (`/frontend`):**
  - Standalone Vite + React 19 + TypeScript + Tailwind CSS landing page on port 5173. Completely independent from the main 3D classroom app on port 5174.

### 2.2 3D Scene Components (`src/components/world/`)
- `<Classroom />`: Loads `public/models/classroom.glb` (31.2 MB) containing classroom geometry, walls, floor, desks, chairs, and windows.
- `<Teacher />`: Loads avatar (`public/models/emilian.glb` / `emilian-avatar.glb`) with Mixamo "Breathing Idle" animation, morph targets, and speaking state oscillation.
- `<Students />`: Renders animated classmate avatars seated at student desks (`public/models/peasant/scene.gltf` and procedural fallback meshes). Handles raising hands during peer questions.
- `<Whiteboard />`: 3D canvas mesh in the classroom for displaying lesson titles and synchronized sentence points.
- `<FPVCamera />`: First-person perspective camera with subtle breathing motion, mouse look, headbob, and optional WebRTC remote gyroscope input.

---

## 3. Data Flow Architecture

The baseline data flow traverses:
```text
User Setup in Dashboard
      ↓
useLessonStore.setConfig()
      ↓
API Call: POST /api/lesson
      ↓
Proxy Server (proxy.js): Provider Waterfall (Gemini → Claude → OpenAI)
      ↓
Structured Lesson Plan JSON
      ↓
useLessonStore.setLesson() & useLessonEngine.startLesson()
      ↓
Lesson State Machine Loop:
  intro → teaching → peerQuestion → teaching → doubt → whiteboard → recap → quiz → break → end
      ↓
Audio & Visual Delivery:
  - TTS: Orpheus / Gemini / Web Speech API
  - Whiteboard: sentence-synchronized bullet points & Excalidraw overlay
  - 3D Avatars: teacher speaking animation & student hand-raise
      ↓
Interactions & Interruptions:
  - Hand raise (MediaPipe gesture / UI button)
  - Spoken doubt (Web Speech STT) / typed doubt
  - Break timer triggers
      ↓
Live Store State Updates (progress, caption, board, mcq)
```

---

## 4. Subsystem Audits

### 4.1 Lesson State Machine (`src/hooks/useLessonEngine.js`)
- **Phases:** `dashboard` → `loading` → `intro` → `teaching` → `peerQuestion` → `whiteboard/doubt` → `recap` → `quiz` → `break` → `end`.
- **Execution Model:** Speech-driven. Transitions occur upon TTS sentence completion rather than arbitrary timers.
- **Interruption Handling:** Safely pauses speech and saves `resumePoint` (`{ phase, segmentIndex, lineIndex }`) during user doubts, manual pauses, or scheduled break triggers.

### 4.2 AI Provider Orchestration (`proxy-server/proxy.js`)
- **Provider Order:** Google Gemini (`gemini-3-flash-preview`, `gemini-3.1-flash-lite`) $\rightarrow$ Anthropic Claude (`claude-opus-4-8`) $\rightarrow$ OpenAI (`gpt-4o-mini`).
- **Enforcement:** Structured JSON Schema validation via OpenAPI schemas (`lessonSchema`, `doubtSchema`, `tourSchema`).
- **Child-Safety Prompt:** Enforces 6–10 age suitability, gentle vocabulary, short sentences, Indian cultural context, and zero AI identity self-reference.

### 4.3 Audio & Voice Pipeline (`src/lib/tts.js`, `src/lib/stt.js`, `proxy-server/proxy.js`)
- **TTS Tier 1:** Local Orpheus Neural TTS server (`http://localhost:5005`) streaming raw PCM audio.
- **TTS Tier 2:** Gemini Cloud TTS (`responseModalities: ["AUDIO"]`).
- **TTS Tier 3:** Native browser `window.speechSynthesis`.
- **STT:** Browser `webkitSpeechRecognition` for student voice doubts.

### 4.4 Gesture & Attention Tracking (`src/components/gesture/GesturePanel.jsx`)
- **Library:** MediaPipe `@mediapipe/tasks-vision` (HandLandmarker & FaceDetector).
- **Recognized Gestures:** Hand Raise (`wrist.y - middle_tip.y > 0.25`), Pointing (`index_tip`), Pinch (`thumb_tip` to `index_tip`), Swipe (`wrist.x` velocity).
- **Attention Monitoring:** Face absence detection triggering polite re-engagement prompts.

### 4.5 Interactive Whiteboard (`src/components/whiteboard/`)
- Synchronized bullet point reveal aligned with spoken sentence indices (`afterSentence`).
- Animated concept visualizer (`ConceptPlayer.jsx`): supports `count`, `cycle`, `compare`, `spotlight`.
- Full-screen `<ExcalidrawBoard />` overlay for freehand sketching and MCQ selection.

### 4.6 Persistence & State
- **Current State:** Completely in-memory via Zustand (`src/store/useLessonStore.js`).
- **Persistence Gap:** No persistent database, no historical learner memory, no multi-session tracking. (Addressed in upcoming phases via Supabase).

---

## 5. API Routes Baseline (`proxy-server/proxy.js`)

| Method | Route | Description |
|---|---|---|
| `GET` | `/api/health` | Returns active AI providers status |
| `POST` | `/api/lesson` | Generates full structured lesson plan JSON |
| `POST` | `/api/doubt` | Generates child-safe spoken answer + whiteboard steps |
| `POST` | `/api/tts` | Orpheus / Gemini audio synthesis |
| `POST` | `/api/tour` | Narration stops for Solar System tour |
| `POST` | `/api/chatgpt` | Legacy chat fallback |
| `POST` | `/api/webrtc/signal` | WebRTC signaling offer/answer/candidate exchange |
| `GET` | `/api/webrtc/signal/:role` | Polls WebRTC signal for role (`host` / `client`) |
| `POST` | `/api/webrtc/clear` | Clears WebRTC signaling cache |

---

## 6. Build, Test & Asset Verification

- **Production Build (`npm run build`):**  
  - Exit Code: `0` (Success).
  - Time: `9.47s`.
  - Output: `dist/` with optimized bundles.
- **Lint Check (`npm run lint`):**  
  - 47 problems (42 missing `react/prop-types`, 5 fast-refresh warnings).
  - Code compiles cleanly; existing codebase uses implicit prop contracts.
- **Test Suite:** No test runner currently configured (`npm test` missing). Will be introduced in Phase 25.
- **3D Assets Verified:**
  - `public/models/classroom.glb` (31.2 MB)
  - `public/models/emilian.glb` (4.69 MB)
  - `public/models/emilian-avatar.glb` (4.93 MB)
  - `public/models/cop/` (scene.bin 11.7 MB, scene.gltf 1.0 MB)
  - `public/models/peasant/` (scene.bin 171 KB, scene.gltf 53 KB)

---

## 7. Protected Surfaces & Marketing Claims Analysis

- **Protected Visual Surfaces:** All visual elements identified in `docs/antigravity/PROTECTED_SURFACES.md` must not be redesigned.
- **Marketing Claims in `/frontend`:**
  - The marketing landing page mentions "AI Virtual Classroom", "Webcam Gesture Control", "Autonomous Adaptive Learning".
  - Currently, "Autonomous Adaptive Learning" and "Predictive Learning Gaps" are marketing aspirations not backed by backend state in the baseline.
  - The HR26-AI-01 build phases will turn these claims into verified, judge-proof capabilities.
