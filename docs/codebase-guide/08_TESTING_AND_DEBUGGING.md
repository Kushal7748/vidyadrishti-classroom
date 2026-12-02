# 08 — Testing, Debugging & Build Commands

---

## Existing Tests

**Result: NO automated test files exist in this repository.**

- No `*.test.js`, `*.spec.js`, or test directories found in `src/` or `proxy-server/`
- `proxy-server/package.json` has `"test": "echo \"Error: no test specified\" && exit 1"`
- There are integration/demo runner scripts in `proxy-server/services/goldDemoRunner.js` but these are manual runners, not automated test suites

**Manual verification tools found:**
- `tools/test_source_trust.cjs` — manual test for the source trust pipeline
- `tools/test_voice_action_agent.cjs` — manual test for the voice agent

---

## Available Commands (Safe to Run)

### Start Development (BOTH servers)
```bash
npm run dev
# Starts: proxy-server (port 3001) + Vite (port 5173)
```

### Start Only Frontend
```bash
npm run dev:web
# Just Vite on port 5173 — gestures/camera work, AI calls fail (no proxy)
```

### Start Only Backend
```bash
npm run dev:ai
# Just node proxy-server/proxy.js on port 3001
```

### Build for Production
```bash
npm run build
# Runs vite build — creates dist/ folder
# VERIFIED: Builds successfully (exit code 0, ~12 seconds)
```

### Lint
```bash
npm run lint
# eslint on all .js/.jsx files
```

### Health Check (Manual)
```bash
curl http://localhost:3001/api/health
# Returns: { ok: true/false, providers: { agnes, gemini, sarvam, claude, openai, orpheusTTS } }
```

---

## Debugging Entry Points

### Issue: Blank screen when clicking "Start Lesson"

**Check 1:** Is the proxy server running?
```bash
curl http://localhost:3001/api/health
# If connection refused → proxy server not started
# Run: node proxy-server/proxy.js
```

**Check 2:** Is an AI key configured?
```bash
cat proxy-server/.env | grep -E "GEMINI|AGNES|CLAUDE|OPENAI"
# At least one must be set
```

**Check 3:** Check browser console for errors
- `POST /api/lesson 502` → AI provider failed or not configured
- `POST /api/lesson 400` → invalid lesson input (check `config` object)

**Check 4:** Check lesson store phase
```javascript
// In browser console (dev mode only):
window.lessonStore.getState().phase  // should change to "loading" then "intro"
window.lessonStore.getState().error  // shows error if failed
```

---

### Issue: Camera / Gesture panel not working

**Check 1:** Browser permissions
```
Chrome → Site settings → localhost → Camera → Allow
```

**Check 2:** Browser console
```
"Gesture panel failed:" → MediaPipe model failed to load
"FaceLandmarker unavailable" → Falls back to FaceDetector (no eye tracking)
"⚠️ Camera unavailable" → No camera permission or hardware error
```

**Check 3:** MediaPipe CDN availability
```
Models load from cdn.jsdelivr.net and storage.googleapis.com
Offline = no MediaPipe = gesture panel shows error state
```

---

### Issue: No sound / teacher is silent

**Check 1:** TTS server:
```bash
curl -X POST http://localhost:3001/api/tts \
  -H "Content-Type: application/json" \
  -d '{"text":"Hello","voiceName":"Kore"}' | head -c 100
# Should return {"audio":"<base64>","rate":24000,...}
# 503 = no TTS provider
```

**Check 2:** Browser audio autoplay
- Chrome requires user interaction before audio plays
- Click anywhere on the page first

**Check 3:** Check browser console
- `"tts failed"` → server-side failure, falls back to `speechSynthesis`
- Silent fallback = check if `window.speechSynthesis` exists

---

### Issue: Teacher Dashboard shows no data

This is expected if no Supabase is configured — all components fall back to `MOCK_*` data from `src/data/mockTeacherData.js`. The mock data shows 10 students, 4 courses, 18 lessons.

If mock data is also not showing → JavaScript error in component. Check browser console.

---

## Environment Variables Required

File: `proxy-server/.env`

| Variable | Purpose | Required for |
|---|---|---|
| `GEMINI_API_KEY` | Lesson generation + TTS | Lesson + voice |
| `AGNES_API_KEY` | Agnes 3.0 Flash (primary AI) | Lesson generation |
| `SARVAM_API_KEY` | Indian TTS + STT | Indian voices + speech input |
| `CLAUDE_API_KEY` | Claude fallback | Lesson fallback |
| `OPENAI_API_KEY` | OpenAI fallback | Lesson fallback |
| `SUPABASE_URL` | Supabase DB endpoint | Data persistence |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase server access | Data persistence |
| `ORPHEUS_TTS_URL` | Local Orpheus TTS server | Ultra-realistic voices |
| `JWT_SECRET` | JWT signing | Auth |

File: `.env` (root, for Vite frontend)
| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | Supabase URL for frontend auth |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key (safe to expose) |

---

## What Can Break & Why

| Feature | Breaks When | Fallback |
|---|---|---|
| Lesson generation | No AI key set | HTTP 502 error shown |
| Teacher voice (Gemini TTS) | No GEMINI_API_KEY | Browser speechSynthesis |
| Teacher voice (Sarvam) | No SARVAM_API_KEY | Gemini TTS |
| Eye-closure detection | FaceLandmarker CDN fails | FaceDetector fallback (no blendshapes) |
| Gesture detection | Camera permission denied | Panel shows error, classroom still works |
| Data persistence | No Supabase configured | In-memory store (data lost on server restart) |
| Teacher dashboard | No Supabase + API fails | Mock data shown automatically |
| STT / voice input | No Sarvam + no browser STT | Text input shown instead |
