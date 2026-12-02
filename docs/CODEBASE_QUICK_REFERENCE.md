# Vidhyadhirsti — Codebase Quick Reference

> One-page cheat sheet for judges and developers. All verified from source code.

---

## What is Vidhyadhirsti?

A browser-based **3D virtual classroom** for children aged 6–10 (NCERT Classes 1–4). It feels like a real school — a 3D room, a teacher avatar, animated classmates — powered by AI, hand gesture tracking, and eye-closure detection. No VR headset needed.

---

## Tech Stack (Verified from package.json)

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite |
| 3D Rendering | Three.js + @react-three/fiber |
| Global State | Zustand |
| Auth | Supabase (with in-memory fallback) |
| Gesture/Eye AI | MediaPipe Tasks Vision (browser, offline) |
| Backend | Node.js + Express |
| Primary Lesson AI | Gemma 4 |
| Fallback AI | Gemini → Claude → OpenAI |
| TTS | Sarvam Bulbul → Orpheus → Gemini TTS → browser |
| STT | Sarvam Saaras → browser SpeechRecognition |
| Database | Supabase Postgres (+ in-memory fallback) |
| File parsing | pdf-parse + mammoth |

---

## Start the App

```bash
npm run dev          # Both servers (frontend 5173 + proxy 3001)
npm run dev:web      # Frontend only
npm run dev:ai       # Proxy only
npm run build        # Production build (verified working)
```

---

## URL Routes

| URL | What You See |
|---|---|
| `localhost:5173/` | Student classroom setup dashboard |
| `localhost:5173/login` | Login page |
| `localhost:5173/signup` | Signup page |
| `localhost:5173/teacher` | Teacher dashboard (requires teacher role) |
| `localhost:5173/?vr=true` | VR split-screen mode |
| `localhost:5173/?role=client` | Phone as VR viewer (gyroscope) |

---

## Most Important Files (Open These First)

```
src/main.jsx                          — App starts here
src/router/AppRouter.jsx              — Routing + role guards
src/auth/AuthContext.jsx              — Auth + Supabase
src/store/useLessonStore.js           — All lesson state (Zustand)
src/hooks/useLessonEngine.js          — THE classroom conductor (1062 lines)
src/components/Experience.jsx         — 3D scene root
src/components/gesture/GesturePanel.jsx — Hand + eye detection (MediaPipe)
src/lib/sleepinessDetector.js         — Eye Aspect Ratio formula
src/lib/tts.js                        — Voice engine (server → browser fallback)
proxy-server/proxy.js                 — Backend (all 1381 lines, all API routes)
proxy-server/services/gemma.js        — Gemma 4 AI client
proxy-server/db/index.js              — Database (Supabase + memory)
```

---

## Feature Status

| Feature | Status | Notes |
|---|---|---|
| 3D Classroom (Three.js) | ✅ Working | classroom.glb + animated teacher |
| Hand gesture control | ✅ Working | MediaPipe, fully local, no server |
| Eye-closure detection | ✅ Working | EAR + blendshapes, <3s = blink, >3s = alert |
| AI lesson generation | ⚠️ Needs API key | Gemma → Gemini → Claude → OpenAI chain |
| Text-to-speech | ⚠️ Needs API key | Sarvam/Gemini TTS; browser fallback always works |
| Speech-to-text | ⚠️ Needs key | Sarvam; browser fallback works |
| Interactive whiteboard | ✅ Working | Excalidraw + animated concept visuals |
| Solar System 3D | ✅ Working | All 8 planets, orbit, gestures |
| Adaptive learning path | ✅ Implemented | Supabase or in-memory |
| Teacher dashboard | ✅ Working | Mock data fallback always shows |
| Student auth | ✅ Working | Supabase + guest mode |
| VR phone mode | ✅ Working | WebRTC gyroscope bridge |
| Automated tests | ❌ None | Manual test scripts only |

---

## Lesson Phase Flow

```
dashboard → loading → intro → teaching → peerQuestion → [whiteboard] → recap → quiz → end
                                         ↕ any phase can be interrupted by:
                                         - hand raised → doubt
                                         - timer → break
                                         - eyes closed 3s → sleepiness alert
                                         - face absent 12s → attention alert
```

---

## API Key Checklist (proxy-server/.env)

```
GEMINI_API_KEY=       ← lesson + TTS (most important)
AGNES_API_KEY=        ← primary lesson AI
SARVAM_API_KEY=       ← Indian voices + STT
CLAUDE_API_KEY=       ← fallback
OPENAI_API_KEY=       ← fallback
SUPABASE_URL=         ← cloud database
SUPABASE_SERVICE_ROLE_KEY=
JWT_SECRET=           ← auth
```

---

## Common Debug Commands

```bash
# Check what providers are live
curl localhost:3001/api/health

# Test lesson generation
curl -X POST localhost:3001/api/lesson \
  -H "Content-Type: application/json" \
  -d '{"topic":"The Solar System","classLevel":3,"subject":"Science"}'

# Test TTS
curl -X POST localhost:3001/api/tts \
  -H "Content-Type: application/json" \
  -d '{"text":"Hello children!","voiceName":"Kore"}' | python3 -c "import sys,json; d=json.load(sys.stdin); print('audio length:', len(d.get('audio','')))"
```

---

## Documentation Files

```
docs/codebase-guide/
  01_PROJECT_MAP.md           — Folder tree + file index
  02_FRONTEND_GUIDE.md        — Frontend architecture + flows
  03_BACKEND_DATABASE_GUIDE.md — Backend, API, database, security
  04_AI_AND_EXTERNAL_SERVICES.md — All AI integrations
  05_3D_VOICE_AND_VISION.md   — 3D, TTS, gestures, eye detection
  06_END_TO_END_WORKFLOWS.md  — A→G confirmed user workflows
  07_CODE_CHANGE_IMPACT.md    — Safe vs risky changes
  08_TESTING_AND_DEBUGGING.md — Debug commands + failure modes
  09_JUDGE_CODE_WALKTHROUGH.md — 5-min demo plan + 25 Q&As
```
