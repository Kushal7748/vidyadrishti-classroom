# 09 — Judge Code Demonstration Guide

---

## A. First 10 Files to Open During the Demo

| # | File | Why Open It | What to Say | Feature It Proves |
|---|---|---|---|---|
| 1 | `src/main.jsx` | Show how it starts | "Everything starts here — React mounts our app into the browser" | App bootstrap |
| 2 | `src/router/AppRouter.jsx` | Show role routing | "Students go to the classroom, teachers go to their dashboard — protected by role checks" | Auth + routing |
| 3 | `src/auth/AuthContext.jsx` | Show Supabase auth | "We use Supabase for sessions, but route all data through our own proxy — API keys never reach the browser" | Security |
| 4 | `src/store/useLessonStore.js` | Show global state | "This Zustand store is the single source of truth — every phase change, caption, and board update flows through here" | State architecture |
| 5 | `src/hooks/useLessonEngine.js` | Show conductor | "This 1062-line hook is the classroom conductor — it paces speech, handles doubts, detects sleepiness, manages breaks" | Core innovation |
| 6 | `src/components/gesture/GesturePanel.jsx` | Show MediaPipe | "Hand tracking runs 100% locally — no frames sent anywhere. Open palm for 3 seconds raises hand. Two fingers together = click." | Computer vision |
| 7 | `src/lib/sleepinessDetector.js` | Show eye tracking | "Eye Aspect Ratio from 6 landmark points per eye — if eyes closed > 3 seconds, teacher pauses and checks on the student" | Eye closure AI |
| 8 | `proxy-server/proxy.js` line 94 | Show safety prompt | "Every single AI call, every TTS request gets this child-safety system prompt prepended" | Safety |
| 9 | `proxy-server/proxy.js` line 962 | Show TTS chain | "We try Sarvam → Orpheus → Gemini → browser in order — lesson voice never breaks even if one provider fails" | Resilience |
| 10 | `proxy-server/db/index.js` | Show dual DB | "Supabase for cloud persistence, but if it's not configured, we fall back to in-memory — the system works offline" | Robustness |

---

## B. 5-Minute Judge Walkthrough

### Minute 1 — Project Structure (show terminal or file explorer)
> "This is Vidhyadhirsti — a browser-based 3D virtual classroom for children aged 6 to 10.
> We have two servers: the Vite frontend on 5173, and a Node.js AI proxy on 3001.
> The proxy talks to Gemini, Agnes, and Sarvam — but API keys never reach the browser."

Show: root `package.json` → `npm run dev` starts both with one command.

### Minute 2 — Frontend Entry + Routing
> "Everything starts in `main.jsx`. From there, `AppRouter.jsx` handles routing.
> Students see the 3D classroom. Teachers see a separate dashboard.
> The `RequireTeacher` guard checks the user's JWT role — a student who guesses the URL gets redirected."

Open: `src/router/AppRouter.jsx` — point to `RequireTeacher` and `RoleRedirect`.

### Minute 3 — The Lesson Engine (Core Logic)
> "The lesson engine in `useLessonEngine.js` is the conductor. The AI generates the script.
> The engine decides when each line plays, handles interruptions, breaks, doubts.
> When a student raises their hand, it saves the exact sentence index, pauses, answers the doubt, and resumes from the same point."

Open: `src/hooks/useLessonEngine.js` — point to `interruptSaveRef`, `speak()`, the `"hand-raised"` event listener.

### Minute 4 — AI Integration + Safety
> "Lesson generation goes to `/api/lesson`. We try Agnes 3.0 Flash first, then Gemini, Claude, OpenAI.
> Every call is prepended with a child-safety prompt. The lesson safety validator also runs AFTER generation
> and can block a lesson if it detects anything inappropriate."

Open: `proxy-server/proxy.js` line 94 (SAFETY constant), then line 773 (`/api/lesson` route), then line 815 (`lessonSafetyValidator.validateLesson`).

### Minute 5 — Distinctive Features: Gestures + Eye Detection
> "Gestures run entirely in the browser via MediaPipe. No frames go to any server.
> Hand tracking: 21 landmarks per hand, 2 hands simultaneously. Palm open for 3 seconds = hand raise.
> Eye tracking: 468 face landmarks + Eye Aspect Ratio formula. Eyes closed more than 3 seconds — the teacher pauses and says 'Hey, are you still with me?'"

Open: `src/components/gesture/GesturePanel.jsx` — point to `RAISE_MS`, `analyse()`, `sleepinessTracker.processFrame()`.
Open: `src/lib/sleepinessDetector.js` — point to `calculateEyeMetrics()` EAR formula at line 192.

---

## C. 25 Likely Judge Questions

### Architecture

**Q1: Where does the application start?**
`src/main.jsx` → mounts `<AppRouter>` → `AuthProvider` → `RouterInner` → renders based on auth state and URL.

**Q2: How does the frontend communicate with the backend?**
All calls go to `/api/*` on the same origin. Vite proxies these to `localhost:3001` in dev. In production, they're on the same server or behind a reverse proxy. Bearer JWT tokens are sent for authenticated calls.

**Q3: Why is there a proxy server instead of calling AI APIs directly from the browser?**
Security: API keys (Gemini, Agnes, Sarvam) must NEVER reach the browser. The proxy keeps all keys in its `.env` file and the browser only talks to our own proxy.

**Q4: What happens if a student opens `/teacher` in the URL?**
`RequireTeacher` in `AppRouter.jsx` checks `isTeacher` from the auth context. If false, it redirects to `/` immediately. The teacher dashboard data is never fetched.

### AI & Models

**Q5: Which AI model generates the lesson?**
Agnes 3.0 Flash is primary (`AGNES_API_KEY`). Falls back to Gemini (`gemini-3-flash-preview`), then Claude (`claude-opus-4-8`), then OpenAI (`gpt-4o-mini`). The active provider is shown in `/api/health`.

**Q6: How is the lesson structured as JSON?**
The `lessonSchema` at `proxy.js:104` defines the exact shape. It includes `title`, `intro[]`, `segments[]` (each with `heading`, `sentences[]`, `boardPoints[]`, `peerQuestion`), `doubtSolution`, `recap[]`, `quiz[]`, `goodbye`.

**Q7: What is the child-safety system prompt?**
A string at `proxy.js:94` (the `SAFETY` constant) prepended to EVERY AI call. Rules: simple language, no adult/scary content, factually correct, never admit to being an AI.

**Q8: What if the AI returns unsafe content anyway?**
`lessonSafetyValidator.validateLesson()` runs on every generated lesson. If verdict is `BLOCKED`, HTTP 422 is returned and the frontend shows an error. The lesson is never delivered.

**Q9: How are AI errors handled?**
`generateJSON()` tries providers in order. On final failure, returns HTTP 502. The frontend catches this, sets `phase = "error"`, and shows the Dashboard error state. The student can try again.

### Computer Vision

**Q10: How does hand gesture recognition work?**
MediaPipe HandLandmarker runs in the browser via WebAssembly. It outputs 21 3D landmark points per hand. Our `analyse()` function classifies gestures by comparing tip-to-wrist distances. No frames leave the device.

**Q11: How is eye closure detected?**
Two methods combined: (1) MediaPipe blendshape `eyeBlinkLeft/Right` score >0.55, AND (2) Eye Aspect Ratio from 6 landmarks per eye <0.17. Either triggers closure state. Continuous closure >3 seconds fires the sleepiness alert.

**Q12: What is Eye Aspect Ratio (EAR)?**
EAR = (vertical eye distance 1 + vertical distance 2) / (2 × horizontal eye distance). Open eye ~0.3, closed eye ~0.1. This is a standard computer vision formula, implemented from landmark points 33, 133, 159, 145, 160, 144 for the left eye.

**Q13: Why does eye closure not trigger if the student is gesturing?**
Because closing eyes while pointing at something is not sleep. `sleepinessTracker.processFrame()` receives `gestureActive` flag — if any hand gesture is active, the eye closure timer resets.

**Q14: Is any video sent to the server?**
Zero. MediaPipe runs entirely in the browser via WebAssembly. `navigator.mediaDevices.getUserMedia()` gives the camera stream to the browser, and frames never leave the page.

### Voice & TTS

**Q15: How does text-to-speech work?**
`speakLines()` in `tts.js` sends text to `/api/tts`. The server tries: Sarvam Bulbul → Orpheus (local) → Gemini TTS. Returns base64 PCM audio. Client converts to WAV blob, plays with `new Audio()`. Falls back to browser `speechSynthesis` if all server options fail.

**Q16: How is the teacher's voice selected?**
Each teacher preset in `curriculum.js` has `voiceName` (Gemini), `orpheusVoice`, `sarvamVoice`. The lesson engine passes the teacher's voice config to `speakLines()` which forwards it to `/api/tts`.

**Q17: What happens if TTS fails mid-lesson?**
Line-level fallback: that specific line uses browser `speechSynthesis`. After 4 consecutive failures, `serverTTSBroken = true` — all remaining lines use browser voice. The lesson never goes silent.

### Database & Storage

**Q18: Where is data stored?**
Supabase Postgres if `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are configured. Otherwise, in-memory JavaScript Maps/Arrays in the proxy server process. The API is identical — `db/index.js` abstracts this completely.

**Q19: What data is stored about a student?**
`learners` (profile), `evidence_events` (quiz answers, doubt timing, latency), `learner_concepts` (mastery score per concept), `predictions` (predicted gaps), `learning_paths` (adaptive topic order).

**Q20: Is student video or audio stored?**
No. Camera frames never leave the browser. Audio from microphone is temporarily buffered for STT transcription (sent as base64 to Sarvam), but the transcript (text only) is what gets stored.

### Features & Innovation

**Q21: What is the most innovative feature?**
The combination of: (1) real-time hand gesture control with anti-jitter physics, (2) eye-closure sleepiness detection using EAR + MediaPipe blendshapes, (3) adaptive lesson paths driven by Bayesian mastery tracking — all working together in a browser, for children, with zero specialized hardware.

**Q22: What happens during a lesson break?**
`useLessonEngine` has a timer. At the configured interval, it pauses speech, sets `phase = "break"`, displays a break screen, and sets `breakEndsAt` timestamp. After the break, it resumes from the exact sentence where it paused.

**Q23: How do peer students in the classroom work?**
They are 3D animated avatars. When the AI lesson plan includes `peerQuestion` in a segment, the engine sets `raisedHandStudent` (which classmate raises their hand). The `Students.jsx` 3D component reads this and plays the hand-raise animation for that specific classmate.

**Q24: How does the adaptive learning path work?**
After each lesson, quiz answers are stored as `evidence_events`. `learnerModel.js` uses Bayesian updates: correct answer → mastery increases; wrong → mastery decreases. `gapDetector.js` finds concepts with mastery <0.6. `pathPlanner.js` reorders future topics to revisit gaps first. The next `/api/lesson` call includes the learner ID and gets a lesson tailored to their current gaps.

**Q25: What would you improve with more time?**
1. Add automated tests (the biggest gap — zero test coverage currently)
2. Replace mock teacher dashboard data with real Supabase queries
3. Add real-time multi-student sync so multiple children can share one classroom session
4. Improve Orpheus TTS integration (unique voice per character makes lessons feel much more alive)

---

## D. Demo Precautions

### Before the Demo

1. **Check `.env` has at least one AI key**: `cat proxy-server/.env`
2. **Start both servers**: `npm run dev` — wait for "VITE ready" + "[proxy] listening on 3001"
3. **Test health endpoint**: `curl localhost:3001/api/health`
4. **Give camera permission**: Open `localhost:5173` in Chrome, allow camera
5. **Test a lesson**: Start one lesson before judges arrive — confirms TTS + AI work

### During the Demo

1. **Never show `.env` file contents** — only show the health endpoint response (which shows `true/false` for each provider, not the keys)
2. **Use Guest login** for demos — no Supabase required, no risk of real user data
3. **Keep browser DevTools closed** — `window.lessonStore` is exposed in DEV mode which looks messy
4. **Do not edit files** shown in the browser demo without understanding the impact map (doc 07)
5. **If lesson fails**: show the `/api/health` response and explain the fallback chain

### Safe Commands for Live Demo

```bash
# Check providers (safe, no secrets shown)
curl localhost:3001/api/health

# Check lesson schema shape (safe)
curl -X POST localhost:3001/api/lesson \
  -H "Content-Type: application/json" \
  -d '{"topic":"The Solar System","classLevel":3,"subject":"Science"}' 2>&1 | head -50
```
