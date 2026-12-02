# 01 — Project Map: Folder Structure & Important File Index

> All entries verified by reading the actual files.

---

## Architecture in One Sentence

Vidhyadhirsti is a **browser-based 3D virtual classroom** for children aged 6–10.
- **React + Three.js frontend** (classroom, dashboard, gestures, TTS playback)
- **Node.js/Express backend** (`proxy-server/`) — AI orchestration proxy
- **Supabase** as cloud database (with full in-memory fallback for offline/dev)
- **Gemini / Claude / OpenAI** for lesson generation; **Sarvam AI** for Indian-language TTS/STT
- **MediaPipe** for real-time hand-gesture and eye-closure detection — 100% local, no frames sent anywhere

---

## Top-Level Folder Tree

```
Vidhyadhirsti/
├── src/                         React frontend (Vite)
│   ├── main.jsx                 App entry point
│   ├── App.jsx                  Root component (Dashboard ↔ Classroom switcher)
│   ├── router/AppRouter.jsx     Role-based routing (student / teacher)
│   ├── auth/AuthContext.jsx     Supabase auth context + hooks
│   ├── store/useLessonStore.js  Zustand global state (phase, captions, board)
│   ├── hooks/useLessonEngine.js Classroom conductor hook (ALL lesson logic)
│   ├── components/
│   │   ├── Experience.jsx       Three.js Canvas — loads all 3D objects
│   │   ├── world/               3D models: Classroom, Teacher, Students, Whiteboard, Camera
│   │   ├── gesture/             MediaPipe hand + face detection + eye-closure logic
│   │   ├── hud/                 Lesson HUD (captions, progress, MCQ, doubt button)
│   │   ├── solar/               Interactive 3D Solar System module
│   │   ├── whiteboard/          Excalidraw board + animated concept visuals
│   │   ├── intelligence/        Learner AI overlay cards
│   │   └── dashboard/           Student lesson setup dashboard
│   ├── pages/
│   │   ├── LandingPage.jsx      Public homepage
│   │   ├── LoginPage.jsx        Student/Teacher login
│   │   ├── SignupPage.jsx       Student/Teacher signup
│   │   └── teacher/             Full teacher portal (Overview, Students, Courses, Resources, Upload)
│   ├── data/
│   │   ├── curriculum.js        NCERT topic list, student names, voice presets
│   │   ├── solarData.js         Planet data for Solar System module
│   │   └── mockTeacherData.js   Realistic fallback data for teacher dashboard
│   └── lib/
│       ├── tts.js               TTS engine (Gemini → Orpheus → browser fallback)
│       ├── stt.js               STT (Sarvam via proxy, browser fallback)
│       ├── api.js               Frontend API helpers (askDoubt, submitEvidence, fetchLesson)
│       ├── gestureState.js      Shared gesture state singleton
│       ├── sleepinessDetector.js Eye-closure detection (MediaPipe landmarks + EAR)
│       └── boardBridge.js       Bridge between lesson engine and Excalidraw board
│
├── proxy-server/                Node.js Express backend
│   ├── proxy.js                 Server entry (1381 lines, all API routes)
│   ├── .env                     API keys — NEVER exposed to client
│   ├── middleware/
│   │   ├── security.js          Rate limiting, input validation, child-safe errors
│   │   └── performance.js       Lesson cache, timing metrics
│   ├── routes/
│   │   ├── auth.js              /api/auth/* (login, signup, /me)
│   │   ├── teacher.js           /api/teacher/* (courses, lessons, students, resources)
│   │   └── student.js           /api/student/* (learner data, progress)
│   ├── services/
│   │   ├── agnes.js             Agnes 3.0 Flash AI client (primary lesson AI)
│   │   ├── lessonComposer.js    Orchestrates lesson plan composition
│   │   ├── lessonSafetyValidator.js  Child-safety gate for every lesson
│   │   ├── learnerModel.js      Bayesian mastery tracking per concept
│   │   ├── evidenceEngine.js    Records quiz answers, doubts, timing as evidence
│   │   ├── gapDetector.js       Finds knowledge gaps from evidence
│   │   ├── predictor.js         Predicts future gaps using mastery + graph
│   │   ├── pathPlanner.js       Adaptive learning path planner
│   │   ├── conceptGraph.js      NCERT curriculum as directed prerequisite graph
│   │   ├── knowledgeTrustAgent.js  AI-powered fact extraction + conflict detection
│   │   ├── sarvamTTSProvider.js    Sarvam Bulbul TTS (Indian voices)
│   │   ├── sarvamSTTProvider.js    Sarvam Saaras STT (Indian-language speech input)
│   │   ├── voiceSetupAgent.js      Configures teacher voice per school/class
│   │   ├── resourceAnalyzer.js     PDF/DOCX content analysis via AI
│   │   └── educatorControl.js      Teacher lock/unlock/adjust-difficulty actions
│   ├── schemas/                 JSON schema definitions for AI inputs/outputs
│   ├── db/
│   │   ├── index.js             DB layer: Supabase + in-memory fallback
│   │   ├── migrate.js           Migration runner
│   │   └── migrations/          SQL files (001_initial, 002_auth_teacher, 003_resources)
│   └── package.json             Backend deps (express, anthropic, supabase, multer)
│
├── public/models/
│   ├── classroom.glb            3D classroom environment mesh
│   └── cop/scene.gltf           Male teacher 3D model
│
├── orpheus-server/              Optional local Python TTS server (Orpheus TTS)
│   ├── server.py                GPU TTS server
│   └── cpu_server.py            CPU fallback TTS server
│
├── frontend/                    Landing Page Showcase (React 19 + Tailwind, Port 5174)
├── tools/                       Acceptance test suites & automation tools (38 suites)
├── docs/                        Architecture, specs, codebase guides & judge prep
└── package.json                 Root: Vite + React + Three.js + MediaPipe + Zustand
```

---

## Important File Index (Top 25 Files)

| File | Purpose | Key Functions | Used By | Importance |
|---|---|---|---|---|
| `src/main.jsx` | App bootstrap | `ReactDOM.createRoot` | Browser | ⭐⭐⭐ Critical |
| `src/router/AppRouter.jsx` | Role-based routing | `AppRouter`, `RequireTeacher` | `main.jsx` | ⭐⭐⭐ Critical |
| `src/App.jsx` | Mode switcher | `App`, `ClassroomErrorBoundary` | `AppRouter` | ⭐⭐⭐ Critical |
| `src/auth/AuthContext.jsx` | Auth state + Supabase | `login`, `loginAsGuest`, `useAuth` | Every page | ⭐⭐⭐ Critical |
| `src/store/useLessonStore.js` | Global lesson state (Zustand) | `setPhase`, `setLesson`, `setCaption` | Engine + 3D | ⭐⭐⭐ Critical |
| `src/hooks/useLessonEngine.js` | Lesson conductor (1062 lines) | `speak`, `handleHandRaise`, `startDoubt` | `App.jsx` | ⭐⭐⭐ Critical |
| `src/components/Experience.jsx` | Three.js Canvas root | `Experience`, `TeacherModel` | `App.jsx` | ⭐⭐⭐ Critical |
| `src/components/gesture/GesturePanel.jsx` | MediaPipe detection | `GesturePanel`, `analyse()` | `App.jsx` | ⭐⭐⭐ Critical |
| `src/lib/sleepinessDetector.js` | Eye-closure detection | `SleepinessTracker`, `calculateEyeMetrics` | `GesturePanel` | ⭐⭐⭐ Critical |
| `src/lib/tts.js` | Speech engine | `speakLines`, `warmSpeechCache` | `useLessonEngine` | ⭐⭐⭐ Critical |
| `src/lib/api.js` | API helpers | `fetchLesson`, `askDoubt`, `submitEvidence` | `useLessonEngine` | ⭐⭐⭐ Critical |
| `proxy-server/proxy.js` | Backend entry (1381 lines) | All `/api/*` routes | Frontend fetch() | ⭐⭐⭐ Critical |
| `proxy-server/services/agnes.js` | Agnes 3.0 Flash AI | `AgnesClient.generate()` | `lessonComposer` | ⭐⭐⭐ Critical |
| `proxy-server/services/lessonComposer.js` | Lesson orchestrator | `composeLesson()` | `/api/lesson` | ⭐⭐⭐ Critical |
| `proxy-server/db/index.js` | DB layer | `learnerRepo`, `evidenceRepo` | All services | ⭐⭐⭐ Critical |
| `src/components/solar/SolarSystem.jsx` | 3D solar system | Planet meshes, hand-gesture zoom | `App.jsx` (solar) | ⭐⭐ |
| `src/components/whiteboard/ExcalidrawBoard.jsx` | Interactive whiteboard | `ExcalidrawBoard` | `App.jsx` | ⭐⭐ |
| `proxy-server/services/sarvamTTSProvider.js` | Indian-language TTS | `synthesize()` | `/api/tts` route | ⭐⭐ |
| `src/components/hud/LessonHUD.jsx` | In-class overlay | Captions, MCQ, doubt button | `App.jsx` | ⭐⭐ |
| `proxy-server/middleware/security.js` | Safety + rate-limit | `rateLimitMiddleware`, `validateLessonInput` | All routes | ⭐⭐ |
| `src/data/curriculum.js` | NCERT curriculum data | `TOPICS`, `studentVoice()` | Dashboard + Engine | ⭐⭐ |
| `src/pages/teacher/TeacherDashboard.jsx` | Teacher portal shell | Tab navigation | `AppRouter` | ⭐⭐ |
| `proxy-server/services/learnerModel.js` | Mastery tracking | `recordOutcome()`, `getLearnerModel()` | `/api/learners` | ⭐⭐ |
| `proxy-server/services/conceptGraph.js` | Curriculum graph | `getImmediatePrerequisites()` | `pathPlanner` | ⭐ |
| `orpheus-server/server.py` | Local TTS server | HTTP `/v1/audio/speech` | `/api/tts` optional | ⭐ |
