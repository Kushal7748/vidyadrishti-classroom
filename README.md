<div align="center">

<img src="public/vidyadrishti_logo.jpg" alt="VidyaDrishti Logo" width="140" height="140" />

# विद्यादृष्टि · VidyaDrishti
### Inclusive Smart Education & Context-Aware 3D Classroom Assistant (Classes 1–4)

[![React](https://img.shields.io/badge/React-18.2-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Three.js](https://img.shields.io/badge/Three.js-r162-black?logo=threedotjs)](https://threejs.org)
[![Vite](https://img.shields.io/badge/Vite-5.2-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![Tests](https://img.shields.io/badge/Automated_Suites-38%2F38_Passing-10B981)](#7-testing--verification)
[![Lint](https://img.shields.io/badge/ESLint-0_Errors-10B981)](#7-testing--verification)
[![Repo Size](https://img.shields.io/badge/Repo_Size-%3C_5_MB-blue)](#5-efficiency--portability-under-10-mb)

</div>

---

## 1. Chosen Vertical

**Vertical:** **Smart Education / Inclusive Learning Assistant** (aligned with **PromptWars x ABC NMIET** and inclusive primary education for Classes 1–4, ages 6–10).

**Persona & Design Goal:**  
VidyaDrishti acts as a **patient, context-aware primary school teaching assistant** paired with an **inclusive 3D classroom simulator**. It serves young learners—including children with **hearing, mobility, visual, or speech/communication difficulties**—who learn from home or resource-constrained classrooms and need structured instruction, private help-request channels, and real-time adaptive pacing rather than passive recorded videos.

---

## 2. Approach and Logic

Rather than wrapping a generic chatbot in a static page, VidyaDrishti separates **AI content proposal** from **deterministic classroom control and validation**:

### 2.1 Context-Aware Decision Making
1. **Learner State & Concept DAG (`conceptGraph.js`, `learnerModel.js`, `evidenceEngine.js`)**  
   Every quiz answer, latency signal, doubt, and re-explanation event feeds into a concept mastery model backed by a directed acyclic prerequisite graph (DAG).
2. **Predictive Gap Detection & Proactive Replanning (`predictor.js`, `pathPlanner.js`, `pathValidator.js`)**  
   Before a student fails downstream topics, the predictor computes risk bands (`low`, `moderate`, `high`) from prerequisite decay and error streaks. When risk is high, `LearnerAdaptationAgent` inserts targeted `remediation` and `checkpoint` nodes—and **deterministic `PathValidator`** verifies prerequisite order and teacher locks before applying any AI path proposal.
3. **Multi-Source Conflict Resolution (`knowledgeTrustAgent.js`, `trustResolver.js`)**  
   When uploaded study resources conflict (e.g., an outdated 1998 textbook vs. a 2024 curriculum guide), a deterministic trust formula (`educator_approved`, `authority`, `recency`, `specificity`, `agreement`) resolves provenance and records an immutable Knowledge Snapshot.
4. **Deterministic Lesson State Machine (`useLessonEngine.js`, `useLessonStore.js`)**  
   Phases (`dashboard → intro → teaching → peerQuestion → doubtWait → doubt → whiteboard → recap → quiz → break → paused → end`) pause and resume cleanly at the exact spoken sentence whenever a student raises a hand, clicks a silent help preset, or triggers a break/attention cue.
5. **Dual-Tier Child Safety (`contentFilter.js`, `lessonSafetyValidator.js`)**  
   - **Client Tier 1:** Instant word-boundary profanity/self-harm pattern check (engineered to avoid false positives on school terms like *"land"*, *"Gandhi"*, or *"salamander"*) that responds in a warm, non-shaming teacher tone before any API call leaves the browser.
   - **Server Tier 2:** Strict schema-enforced AI classification (`isInappropriate`, `isOffTopic`, `returnLine`) + `LessonSafetyValidator` verifying grade-level vocabulary and source provenance.

---

## 3. How the Solution Works

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     STUDENT / TEACHER BROWSER (React + Vite)            │
│                                                                         │
│  ┌────────────────────┐  ┌─────────────────────┐  ┌──────────────────┐ │
│  │ Setup Dashboard &  │  │ Procedural Three.js │  │ Multimodal       │ │
│  │ Teacher Portal     │  │ 3D Classroom &      │  │ Accessibility    │ │
│  │ • Subject / Class  │  │ Solar System Lab    │  │ • 1-Tap Presets  │ │
│  │ • Resource Upload  │  │ • Instanced Desks   │  │ • Haptic + Glow  │ │
│  │ • Bloom's Report   │  │ • Animated Avatars  │  │ • Live Captions  │ │
│  └─────────┬──────────┘  │ • Live Whiteboard   │  │ • Blind Voice UI │ │
│            │             └──────────┬──────────┘  │ • Eye-Gaze Dwell │ │
│            └────────────────────────▼─────────────┴──────────────────┘ │
│                     useLessonEngine + Zustand Store                     │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ /api/* (Same-origin / Vite proxy)
┌────────────────────────────────────▼────────────────────────────────────┐
│                    NODE.JS AI & PORTAL PROXY (:3001)                    │
│                                                                         │
│  • Security Layer: RBAC Auth, Rate Limit, SSRF Guard, Security Headers │
│  • AI Providers: Gemma 4 / Gemini → Claude → OpenAI → Offline Fallback │
│  • Voice Stack: Sarvam Bulbul TTS & Saaras STT → Orpheus → Browser TTS │
│  • Adaptive Engine: Concept DAG, Predictor, PathPlanner, Trust Agent    │
│  • Storage: Supabase PostgreSQL + Automatic Local JSON/Memory Fallback │
└─────────────────────────────────────────────────────────────────────────┘
```

### Core User Flow
1. **Configure or Select Assigned Lesson (`Dashboard.jsx` / `TeacherDashboard.jsx`):**  
   Students choose Class (1–4), Subject, Topic, Accessibility Mode (*Standard*, *Blind Voice-First*, or *Eye-Gaze Dwell*), or launch a teacher-published lesson.
2. **Enter the Procedural 3D Classroom (`Experience.jsx`, `Classroom.jsx`, `ProceduralAvatar.jsx`):**  
   A lightweight procedural Three.js room renders immediately with zero heavy `.glb` downloads, subject-themed accents, instanced student desks, animated teacher/peer rigs, and a mirrored `Whiteboard.jsx` / `ExcalidrawBoard.jsx`.
3. **Interact via Voice, Touchless Gestures, Keyboard, or Silent 1-Tap Presets:**  
   - **Silent 1-Tap Assistance (`InclusiveAssistancePanel.jsx`, `hapticVisualNotification.js`):** Non-verbal presets (*Need Help*, *Repeat*, *Slow Down*, *Take Break*) assign a privacy-preserving pseudonymous code (`Learner-XXXX`), fire Web Vibration API pulses (`navigator.vibrate`), and show visual acknowledgement banners.
   - **Live Captions & Transcript (`LessonHUD.jsx`):** High-contrast/large-text captions, speaker labels, `aria-live` announcements, and full keyboard shortcuts (`Space`/`K`, `H`, `R`, `S`, `D`, `Q`, `C`, `T`, `1–4`/`A–D`, `Esc`).
   - **On-Device Webcam Vision (`GesturePanel.jsx`, `eyeGazeEngine.js`, `sleepinessDetector.js`):** MediaPipe runs 100% locally in WebAssembly—no raw video frames or audio recordings are stored or sent to the backend.
4. **Assessment & Bloom's Marksheet (`performanceReportEngine.js`, `StudentReportModal.jsx`):**  
   Tracks quiz accuracy, response speed, attention telemetry, and self-advocacy requests to generate a structured end-of-session performance report.

---

## 4. Security, Privacy & Responsible Implementation

- **Strict Role-Based Auth (`proxy-server/middleware/authMiddleware.js`):** Missing, `null`, `undefined`, or unrecognized Bearer tokens are rejected with `401 Unauthorized`. Demo tokens (`student_demo_token`, `teacher_demo_token`) can be disabled in production via `ALLOW_DEMO_AUTH=false`, and student tokens are strictly blocked (`403`) from teacher routes.
- **Input & SSRF Hardening (`proxy-server/middleware/security.js`, `routes/teacher.js`, `proxy.js`):**
  - `isSafeExternalUrl()` validates uploaded link resources, permitting only public `http:`/`https:` URLs and blocking loopback (`127.0.0.1`), cloud metadata (`169.254.169.254`), private networks, and `javascript:`/`file:` schemes.
  - WebRTC signaling uses a strict role allowlist (`host` | `client`) in a `Map` to prevent prototype pollution.
  - Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`), bounded rate-limiter maps, and child-safe error sanitization (stripping file paths, tokens, and API keys) are active on every endpoint.
  - External AI keys (`GEMINI_API_KEY`, `SARVAM_API_KEY`) stay strictly server-side in headers (`x-goog-api-key`)—never in URLs or client bundles.
- **Child Privacy:** Webcam MediaPipe processing runs locally in-browser; help signals display deterministic pseudonymous codes (`Learner-XXXX`).

---

## 5. Efficiency & Portability (< 10 MB)

- **Procedural Three.js 3D Pipeline:** Replaced ~84 MB of `.glb`/`.zip` assets and ~25 MB of unused media with native procedural Three.js classroom geometry, instanced desks (`THREE.InstancedMesh`), animated avatar rigs (`ProceduralAvatar.jsx`), WebP hero assets, and explicit `.dispose()` cleanup on unmount.
- **Bundle Code Splitting (`vite.config.js`):** Separates `vendor-three`, `vendor-excalidraw`, `vendor-mediapipe`, and `vendor-react` chunks for fast caching.
- **Resilient Caching & Concurrency (`performance.js`):** Content-hash source claim cache, TTL lesson cache, bounded TTS cache, and max-concurrency AI queue keep latency and token costs low.

---

## 6. Accessibility Features

| Need | Implemented Support | Primary Files |
|---|---|---|
| **Hearing Difficulty** | Live captions (size, placement, WCAG AAA high-contrast), searchable transcript, visual edge alerts, Web Vibration haptic patterns | `LessonHUD.jsx`, `hapticVisualNotification.js` |
| **Mobility Difficulty** | 48px+ 1-tap presets, single-key keyboard shortcuts, MediaPipe hand gestures, calibrated Eye-Gaze dwell cursor | `EyeGazeCursor.jsx`, `InclusiveAssistancePanel.jsx`, `GesturePanel.jsx` |
| **Communication / Speech Difficulty** | Silent non-verbal preset cards (*Need Help*, *Repeat*, *Slow Down*, *Take Break*) + pseudonymous teacher acknowledgement loop | `InclusiveAssistancePanel.jsx`, `hapticVisualNotification.js` |
| **Visual Impairment** | Continuous voice-first Blind Mode navigation, audio cues, ARIA live regions, whiteboard verbal descriptions | `BlindStudentAssistant.jsx`, `lessonVoiceNavigator.js` |
| **Sensory Sensitivity** | Calm sensory break mode + `@media (prefers-reduced-motion: reduce)` CSS support | `Hud.css`, `useLessonEngine.js` |

---

## 7. Testing & Verification

Run linting, all 38 automated test suites, and production builds locally:

```bash
# 1. Lint root app & backend (0 errors, 0 warnings)
npm run lint

# 2. Run all 38 unit, safety, security, accessibility & integration suites
npm test

# 3. Build production bundles
npm run build
npm --prefix frontend run build
```

All 38 suites in `tools/test_*.cjs` run deterministically in offline test mode (`NODE_ENV=test`, `DISABLE_REMOTE_DB=true`), covering:
- **Security & Auth:** `test_security_and_inclusive_assistance.cjs` (30 checks), `test_auth_and_teacher_portal.cjs` (11 integration checks), `test_security_performance_p23_p24.cjs` (60 checks).
- **AI Safety & Agents:** `test_lesson_safety_p22.cjs`, `test_knowledge_trust_agent.cjs`, `test_replanning_loop_e2e.cjs`, `test_voice_action_agent.cjs`.
- **Accessibility & Offline:** `test_e01`–`test_e13`, `test_sleepiness_detection.cjs`, `test_phase25_acceptance_suite.cjs` (104 checks).

---

## 8. Running Locally & Deployment

### Local Development
```bash
# Install dependencies
npm install
npm --prefix proxy-server install

# Configure optional AI / DB keys (never commit .env)
cp proxy-server/.env.example proxy-server/.env

# Start backend AI proxy (:3001) + 3D classroom (:5173)
npm run dev:ai
npm run dev:web
```

### Single-Service Deployment (Render)
`render.yaml` configures a single Node web service that builds the Vite bundle (`dist/`) and serves both the static 3D frontend and `/api/*` endpoints from `proxy-server/proxy.js` (`SERVE_STATIC=true`).

### Full-Stack Deployment (Vercel)
`vercel.json` and [`api/index.js`](api/index.js) deploy both the static Vite bundle (`dist/`) and the Express AI/Portal API (`/api/*`) on Vercel Functions (`https://vidyadrishti-classroom.vercel.app`), with deterministic offline fallbacks when optional cloud API keys are omitted.

---

## 9. Assumptions Made

1. **Optional Cloud AI & Offline Degradation:** Full generative lesson/doubt synthesis uses `GEMINI_API_KEY` (or Claude/OpenAI) and Sarvam Indian voices (`SARVAM_API_KEY`). When keys or internet connectivity are absent, deterministic curriculum fallbacks, local JSON storage (`portalStore.js`), and browser `speechSynthesis` keep core flows functional.
2. **Browser Hardware APIs:** Webcam gestures, eye gaze, speech-to-text, and Web Vibration (`navigator.vibrate`) rely on standard modern browser permissions; desktop and iOS browsers without vibration hardware automatically fall back to visual alerts and ARIA status cues.
3. **Procedural 3D Representation:** To keep the repository well under the 10 MB limit and ensure instant startup on low-bandwidth connections, the 3D classroom and character avatars use procedural Three.js geometry instead of external binary `.glb` asset packs.
4. **Demo Mode Configuration:** Demo login tokens (`student_demo_token`, `teacher_demo_token`) are enabled by default for hackathon evaluation and can be turned off in production by setting `ALLOW_DEMO_AUTH=false` alongside Supabase credentials.
5. **Classroom Scope:** Curriculum presets and safety rules are tuned specifically for primary school learners (Classes 1–4, ages 6–10).
