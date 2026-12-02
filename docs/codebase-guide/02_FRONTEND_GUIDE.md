# 02 — Frontend Architecture & Execution Flow

---

## How the App Starts

```
index.html
  └─ src/main.jsx
       ├─ ReactDOM.createRoot("#root")
       ├─ Wraps <AppRouter>
       └─ In DEV: exposes window.lessonStore (debug shortcut)
```

**`main.jsx`** is the single entry point. It mounts `<AppRouter>` inside `React.StrictMode`.

---

## Routing

File: `src/router/AppRouter.jsx`

```
BrowserRouter
  └─ AuthProvider          ← wraps EVERYTHING with auth context
       └─ RouterInner
            ├─ /           → <App>   (student classroom + setup dashboard)
            ├─ /classroom  → <App>   (same app, alternate URL)
            ├─ /login      → <LoginPage>
            ├─ /signup     → <SignupPage>
            ├─ /home       → <RoleRedirect>   (sends to /teacher if teacher, else /)
            └─ /teacher/*  → <RequireTeacher> → <TeacherDashboard>
```

**Key guard: `RequireTeacher`** — if not logged in, redirects to `/login`. If logged in but not a teacher, redirects to `/`.

**`RoleRedirect`** — called after login to send teachers to `/teacher` and students to `/`.

---

## App.jsx — The Mode Switcher

File: `src/App.jsx`

This is the student-facing root. It reads `phase` and `appMode` from the Zustand store and decides what to render:

```
phase === "dashboard" / "loading" / "error"
  → <Dashboard />   (setup form)

phase === "intro" / "teaching" / "doubt" / etc.
  appMode === "solar"
    → <EyeBackground> + <SolarSystem> + <SolarHUD>
  appMode === "classroom" (default)
    → <Experience> (3D room) + <LessonHUD> + <ExcalidrawBoard>

Always rendered (overlay layer):
  → <GesturePanel> + <GestureCursor>
```

Also handles **VR / phone gyroscope mode**: if URL has `?role=client`, the app turns the phone into a VR viewer that streams gyroscope data to the laptop via WebRTC.

---

## Global State — Zustand Store

File: `src/store/useLessonStore.js`

Think of this as the "single source of truth" for the whole classroom session.

| State field | What it holds |
|---|---|
| `phase` | Current lesson phase: `dashboard / loading / intro / teaching / peerQuestion / doubt / whiteboard / recap / quiz / break / end / sleepy / attention` |
| `config` | Teacher, subject, topic, student names, session length |
| `lesson` | Full AI lesson plan JSON (received from `/api/lesson`) |
| `caption` | Text being spoken right now (drives the caption overlay) |
| `speaking` | Boolean — true while TTS is playing (drives teacher mouth/body animation) |
| `board` | Current whiteboard content `{ title, lines }` |
| `mcq` | Active quiz question `{ question, options, correct, picked }` |
| `userHandRaised` | True when student raised hand (triggers doubt flow) |
| `appMode` | `"classroom"` or `"solar"` — switches the whole visual |
| `solarMode` | Sub-mode of solar: `choose / interact / tour` |

**All 3D components and the HUD read from this store.** The lesson engine is the only thing that writes to it.

---

## The Lesson Engine (Most Important Hook)

File: `src/hooks/useLessonEngine.js` (1062 lines)

This is the "conductor" of the entire lesson. Think of it like a movie director — it decides what happens next.

**What it does:**
1. Calls `/api/lesson` to get the AI lesson plan
2. Pre-warms the TTS audio cache for the whole lesson
3. Plays each phase in order: `intro → teaching → peerQuestion → doubt → whiteboard → recap → quiz → end`
4. Pauses for breaks at set intervals
5. Listens for gesture events (hand raised → doubt flow)
6. Detects sleepiness (`sleepiness-detected` event) and attention drops
7. Updates the Zustand store at every step (caption, board, phase, progress)

**Key execution chain when a student raises their hand:**

```
GesturePanel detects palm open for 3 seconds
  → fires gestureEvents "hand-raised" event
  → useLessonStore.raiseUserHand()
  → useLessonEngine: userHandRaised watcher fires
  → cancelRef.current() — stops current speech
  → stores resumePoint { phase, segmentIndex, lineIndex }
  → setPhase("doubt")
  → speaks: "Great question! What would you like to ask?"
  → starts STT (microphone input) or shows text input
  → user speaks/types doubt
  → POST /api/doubt → AI answers → speaks answer → writes steps to whiteboard
  → resumes lesson from saved resumePoint
```

---

## Dashboard — Setup Form

File: `src/components/dashboard/Dashboard.jsx`

The student sees this first. They pick:
- Class level (1–4)
- Subject (Math, Science, English…)
- Topic (from curriculum.js NCERT list)
- Teacher (preset personalities with different voices and models)
- Session duration + break interval
- Optional custom doubt question

When "Start Lesson" is clicked:
```
Dashboard.handleStart()
  → useLessonStore.setConfig(config)
  → useLessonStore.setPhase("loading")
  → fetchLesson(config) [src/lib/api.js]
      → POST /api/lesson
      → receives AI lesson JSON
  → useLessonStore.setLesson(lesson)
  → useLessonStore.setPhase("intro")
  → useLessonEngine watcher fires → starts speaking
```

---

## 3D Classroom — Experience.jsx

File: `src/components/Experience.jsx`

Creates the Three.js Canvas with:
- `<FPVCamera>` — first-person camera that responds to gesture look-around
- `<Classroom>` — loads `public/models/classroom.glb`
- `<TeacherModel>` — picks male (`Teacher.jsx`) or female (`FemaleTeacher.jsx`) based on `config.teacher.model3d`
- `<Students>` — renders virtual classmates with animations
- `<Whiteboard>` — the 3D whiteboard surface

Optional modes:
- `?vr=true` → activates `StereoRenderer` (dual-eye VR split-screen)
- `?debugcam` → top-down survey camera for development

---

## Teacher Dashboard

Files: `src/pages/teacher/TeacherDashboard.jsx` (shell), then tabs:
- `TeacherOverview.jsx` — stats + recent activity feed
- `TeacherStudents.jsx` — student roster with learning gaps
- `TeacherCourses.jsx` — course + lesson management
- `TeacherResources.jsx` — uploaded file management
- `TeacherUpload.jsx` — PDF/DOCX upload with AI analysis

**All teacher components fetch from `/api/teacher/*` and fall back to `MOCK_*` data from `src/data/mockTeacherData.js` when the API returns empty.**

---

## Authentication Flow

```
LoginPage
  → useAuth().login(email, password)
  → POST /api/auth/login
  → proxy validates with Supabase, returns { user, session }
  → AuthContext stores user + session
  → supabase.auth.setSession(session)  ← persists to localStorage
  → navigate("/home") → RoleRedirect
      → if isTeacher → navigate("/teacher")
      → if student  → navigate("/")
```

**Guest login** (for demos): `loginAsGuest("teacher")` or `loginAsGuest("student")` — creates a fake user object entirely in the browser, no API call needed.

---

## API Communication Pattern

Every API call from the frontend goes to `/api/*`, which Vite proxies to `localhost:3001` (the proxy-server).

```javascript
// Example from src/lib/api.js
export async function fetchLesson(config) {
  const res = await fetch('/api/lesson', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  });
  return res.json();
}
```

**Bearer tokens** are sent for protected routes (teacher dashboard calls):
```javascript
headers: { Authorization: `Bearer ${getAccessToken()}` }
```

---

## Error Handling

| Layer | How errors are handled |
|---|---|
| 3D Classroom | `ClassroomErrorBoundary` in `App.jsx` — shows a friendly "Classroom Re-centering" screen |
| API calls in `useLessonEngine` | If lesson fetch fails → `setPhase("error")` → Dashboard shows error |
| TTS failure | Falls back: Gemini TTS → browser `speechSynthesis` → timer-paced silence |
| Gesture camera error | `setStatus("error")` → shows "⚠️ Camera unavailable" badge |
| Teacher dashboard API | Falls back to `MOCK_*` data — dashboard never shows blank |
