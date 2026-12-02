# 06 — End-to-End User Workflows

> Status: ✅ Implemented & verified | ⚠️ Implemented, needs key/config | 🔶 Partial | ❌ Not implemented

---

## Workflow A: Application Startup

**Status: ✅ Implemented**

```
Browser opens localhost:5173
  → index.html loads
  → src/main.jsx: ReactDOM.createRoot → mounts <AppRouter>
  → AuthProvider initializes:
      → supabase.auth.getSession() checks for saved session
      → If session found → fetchProfile(token) → POST /api/auth/me → sets user
      → If no session → user = null, loading = false
  → RouterInner renders:
      → loading=true: shows AuthLoadingScreen (spinner)
      → loading=false, user=null: shows <App> at "/" (Dashboard)
      → loading=false, user=teacher: stays at "/" unless navigate to /teacher
  → Dashboard component shows lesson setup form
```

**Files in order:** `index.html` → `src/main.jsx` → `src/router/AppRouter.jsx` → `src/auth/AuthContext.jsx` → `src/components/dashboard/Dashboard.jsx`

---

## Workflow B: Authentication

**Status: ✅ Implemented**

### Student Login
```
/login → LoginPage
  → form submit: useAuth().login(email, password)
  → POST /api/auth/login { email, password }
  → proxy-server/routes/auth.js:
      → Supabase signInWithPassword()
      → Fetches user_profiles row for role check
      → Returns { user: { id, email, role, displayName, grade }, session }
  → AuthContext: setUser(user), setSession(session)
  → supabase.auth.setSession(session) ← persists to localStorage
  → navigate("/home") → RoleRedirect → navigate("/") [student]
  → Dashboard shown
```

### Teacher Login + Guard
```
/login → login as teacher
  → navigate("/home") → RoleRedirect → navigate("/teacher")
  → RequireTeacher checks: isAuthenticated ✓, isTeacher ✓
  → <TeacherDashboard> renders
```

### Guest Login (Demo Mode)
```
Dashboard "Demo" button → loginAsGuest("student")
  → Creates fake user object in memory only
  → No API call, no Supabase interaction
  → Works even with no internet connection
```

**Failure point:** If `VITE_SUPABASE_ANON_KEY` is not set, `supabase = null`. All auth then requires proxy-only mode (no session persistence). Guest login still works.

---

## Workflow C: Teacher Content Pipeline

**Status: ✅ Implemented**

```
Teacher uploads PDF → TeacherUpload.jsx
  → POST /api/teacher/resources/upload (multipart/form-data)
  → proxy: multer saves file temporarily
  → resourceProcessor.extractText():
      → .pdf → pdf-parse extracts text
      → .docx → mammoth extracts text
  → Sets processing_status = "analyzing"
  → resourceAnalyzer.analyzeContent():
      → Sends text to Agnes/Gemini
      → Extracts concepts, checks NCERT alignment
      → Detects factual conflicts
  → Saves to DB (Supabase or memory)
  → processing_status = "analysis_ready" or "conflict_flagged"
  → Teacher reviews in TeacherResources.jsx
  → Teacher clicks "Approve" → processing_status = "approved"
  → Teacher creates lesson using this resource as source
      → knowledgeTrustAgent builds a knowledge snapshot
      → Snapshot ID sent with /api/lesson request
      → Agnes uses trusted source content in lesson
```

---

## Workflow D: Student Learning Workflow

**Status: ✅ Implemented** (requires at least one AI key for lesson generation)

```
Student fills Dashboard form → clicks "Start Lesson"
  → Dashboard.handleStart()
  → useLessonStore.setConfig(config)
  → useLessonStore.setPhase("loading")

  → src/lib/api.js fetchLesson(config):
      → POST /api/lesson
      → Server: input validation → cache check → lessonComposer.composeLesson()
          → Agnes 3.0 Flash generates JSON lesson plan
          → lessonSafetyValidator.validateLesson() checks it
      → Returns lesson JSON

  → useLessonStore.setLesson(lesson)
  → useLessonStore.setPhase("intro")

  → useLessonEngine (via useEffect watcher on phase):
      → warmSpeechCache(tasks) ← pre-fetches ALL audio in background
      → speaks lesson.intro lines → sets captions, updates teacher animation
      → phase → "teaching":
          → For each segment: speaks sentences, writes board points in sync
          → phase → "peerQuestion": classmate asks question, teacher answers
      → phase → "whiteboard" (if customDoubt set): speaks solution, writes board steps
      → phase → "recap": speaks recap lines
      → phase → "quiz": shows MCQ, student selects answer with gesture or click
      → phase → "end": goodbye

  → Throughout: submitEvidence() records quiz answers, timing → learnerModel updates
```

**Key files in execution order:**
1. `src/components/dashboard/Dashboard.jsx` — setup form
2. `src/lib/api.js` — `fetchLesson()`
3. `proxy-server/proxy.js:773` — `/api/lesson` route
4. `proxy-server/services/agnes.js` — AI call
5. `src/hooks/useLessonEngine.js` — conductor
6. `src/lib/tts.js` — voice playback
7. `src/components/world/Teacher.jsx` — animation driven by `speaking` state
8. `src/components/hud/LessonHUD.jsx` — captions, progress bar

---

## Workflow E: Voice Interaction (Doubt)

**Status: ✅ Implemented** (STT needs Sarvam key or browser STT)

```
Student raises hand (gesture or button)
  → GesturePanel fires "hand-raised" OR student clicks 🙋 button
  → useLessonStore.raiseUserHand()
  → useLessonEngine: watches userHandRaised
      → cancelRef.current() ← stops current speech
      → stores { phase, segmentIndex, lineIndex } in interruptSaveRef
      → setPhase("doubt")
      → teacher speaks: "Great! What would you like to know?"

  → STT (src/lib/stt.js) records microphone audio
      → POST /api/stt/transcribe → Sarvam → transcript text
      → OR browser SpeechRecognition API

  → text = the student's question
  → useLessonStore.setPendingDoubt(text)

  → useLessonEngine calls askDoubt():
      → POST /api/doubt { question, topic, classLevel, teacherName }
      → Agnes/Gemini generates { spoken: [...], boardSteps: [...] }
  → speaks answer, writes steps on whiteboard
  → Asks "Is that clear?" → student responds
  → If still confused → reexplain=true → different simpler explanation
  → Resumes from saved interruptSaveRef position
```

---

## Workflow F: Gesture & Eye Detection

**Status: ✅ Implemented (MediaPipe, fully local)**

```
GesturePanel mounts → requests camera: getUserMedia({ video: { 320×240, 24fps } })
  → Loads MediaPipe HandLandmarker + FaceLandmarker from CDN
  → requestAnimationFrame loop:
      Every frame:
        → HandLandmarker.detectForVideo(video) → 21 landmarks per hand
        → analyse(landmarks) → gesture classification
        → Updates gestureState (lookX, lookY, zoomK, pointing, clickPose, palmOpen)
        → Hand raise: palmOpen + upper half + held 3s → fires "hand-raised" event
        → Virtual cursor: pointing → maps fingertip to screen position
        → Click: ✌️ close together → el.click()
        → Two hands: spread/contract → gestureState.zoomK

      Every 250ms (face check):
        → FaceLandmarker.detectForVideo(video) → 468 landmarks + blendshapes
        → calculateEyeMetrics() → { blinkScore, ear, facePresent }
        → SleepinessTracker.processFrame() → triggered if eyes closed > 3s
        → If triggered: gestureEvents.dispatchEvent("sleepiness-detected")
        → useLessonEngine: pauses lesson, teacher says "Hey! Wake up!"
```

---

## Workflow G: Assessment & Adaptation

**Status: ✅ Implemented** (Supabase or in-memory storage)

```
Quiz question shown → student picks option (gesture or click)
  → useLessonStore.answerMcq(index)
  → useLessonEngine: reads correct index
  → src/lib/api.js submitEvidence():
      → POST /api/evidence { learnerId, conceptId, type: "quiz", isCorrect, latencyMs }
      → evidenceEngine.recordEvent() stores in DB
      → invalidateLearnerModel() → clears cached model
      → learnerModelService.recordOutcome() → updates Bayesian mastery score

  Next lesson request:
  → POST /api/lesson { learnerId, knowledgeSnapshotId }
  → lessonComposer calls gapDetector.detectGaps() → finds weak concepts
  → pathPlanner.adaptLearnerPath() → adjusts next topic order
  → Agnes generates lesson emphasizing gap areas
```
