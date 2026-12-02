# 04 — AI Integrations & External Services

> Status codes: ✅ Implemented & connected | ⚠️ Implemented, needs API key | 🔶 Partial | ❌ Not connected

---

## 1. Agnes 3.0 Flash (Primary Lesson AI)

**Status:** ⚠️ Implemented, requires `AGNES_API_KEY`

**What it solves:** Generates the full structured lesson plan — everything the teacher says, what goes on the whiteboard, quiz questions, the doubt answer, peer questions.

**Files:**
- `proxy-server/services/agnes.js` — `AgnesClient` class
- `proxy-server/services/lessonComposer.js` — calls Agnes

**How it works:**
```
POST /api/lesson received
  → lessonComposer.composeLesson(params)
  → agnes.generate({ system, user, schema: lessonSchema })
  → Agnes API: POST https://apihub.agnes-ai.com/v1/chat/completions
     Headers: Authorization: Bearer AGNES_API_KEY
     Body: { model: "agnes-3.0-flash", messages: [...], response_format: { schema } }
  → Returns structured JSON matching lessonSchema
  → lessonSafetyValidator.validateLesson() runs on the output
  → Safe lesson returned to frontend
```

**Input:** `{ learnerId, topic, classLevel, subject, teacher, studentNames, customDoubt, knowledgeSnapshotId }`

**Output:** Strict JSON matching `lessonSchema` (defined at proxy.js:104) — includes `title`, `intro`, `segments[]`, `doubtSolution`, `recap`, `quiz[]`, `goodbye`

**Failure handling:** `AgnesClient` has 3 retries with exponential backoff + jitter. On final failure, the route falls through to Gemini/Claude/OpenAI via `generateJSON()`.

**Mock mode:** Set `AGNES_MOCK=true` in env → returns deterministic test responses without an API key.

---

## 2. Gemini (Google Generative AI)

**Status:** ⚠️ Implemented, requires `GEMINI_API_KEY`

**Two uses:**

### A. Lesson & Doubt Generation (Text)
```
generateJSON(system, user, schema)
  → fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent")
  Headers: X-goog-api-key: GEMINI_API_KEY
  Body: { generationConfig: { responseMimeType: "application/json", responseSchema: ... } }
```
Models tried in order: `gemini-3-flash-preview` → `gemini-3.1-flash-lite`

### B. Text-to-Speech Audio
```
POST /api/tts
  → fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent")
  Body: { generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceName: "Kore" } } }
  → Returns base64 PCM audio
  → Frontend converts to WAV and plays
```
Available voice names: `"Kore"` (female), `"Charon"` (male) — these are real Gemini TTS prebuilt voices.

---

## 3. Claude (Anthropic)

**Status:** ⚠️ Implemented, requires `CLAUDE_API_KEY`

**Fallback to Gemini** — same structured lesson/doubt generation but via Anthropic SDK.

```javascript
// proxy.js:298
const response = await anthropic.messages.create({
  model: "claude-opus-4-8",
  output_config: { format: { type: "json_schema", schema } },
  messages: [{ role: "user", content: user }]
});
```

Used only when Gemini fails or is not configured.

---

## 4. OpenAI

**Status:** ⚠️ Implemented, requires `OPENAI_API_KEY`

Third fallback. Uses `gpt-4o-mini` with `response_format: { type: "json_object" }`.

---

## 5. Sarvam AI — TTS (Bulbul) & STT (Saaras)

**Status:** ⚠️ Implemented, requires `SARVAM_API_KEY`

### TTS (Text-to-Speech)
File: `proxy-server/services/sarvamTTSProvider.js`

**What it solves:** Indian-language voices (Hindi, Tamil, Telugu, Kannada, etc.) for teachers — more natural than Gemini TTS for Indian-accented English.

```
POST /api/tts { useSarvam: true, sarvamVoice: "priya", text: "..." }
  → SarvamTTSProvider.synthesize()
  → POST https://api.sarvam.ai/text-to-speech
     Headers: api-subscription-key: SARVAM_API_KEY
  → Returns base64 audio
```

**Failure handling:** 2 consecutive failures → 60-second cooldown, falls back to Orpheus/Gemini.

### STT (Speech-to-Text)
File: `proxy-server/services/sarvamSTTProvider.js`

```
POST /api/stt/transcribe { audio: <base64>, language: "en-IN" }
  → SarvamSTTProvider.transcribe()
  → POST https://api.sarvam.ai/speech-to-text (Saaras model)
  → Returns { transcript, confidence }
```

---

## 6. Orpheus TTS (Optional Local Python Server)

**Status:** ✅ Implemented if `ORPHEUS_TTS_URL` is set; ❌ Not connected in default setup

**What it solves:** Human-quality voices for each character (teacher, classmates). Runs locally on GPU.

```
proxy.js:942 — orpheusTTS(text, voice)
  → POST ${ORPHEUS_TTS_URL}/v1/audio/speech
     { model: "orpheus", input: text, voice: "tara", response_format: "wav" }
  → Returns WAV audio
  → wavToPcm() extracts raw PCM for client
```

Available voice names: `tara, leah, jess, leo, dan, mia, zac, zoe` (one per character)

**Failure handling:** 2 failures → 60-second cooldown, falls back to Gemini TTS.

---

## 7. Child Safety System Prompt

**Status:** ✅ Implemented and verified — applied to EVERY AI call

```javascript
// proxy.js:94 — SAFETY constant
const SAFETY = `You are part of a virtual school app for children aged 6-10.
Rules: Use simple, warm, encouraging language.
Short sentences. No jargon. No scary, violent, romantic, or adult content ever.
Be factually correct. Never mention that you are an AI.`
```

This text is prepended to the `system` message of EVERY call to Gemini, Claude, and OpenAI.

---

## 8. Lesson Safety Validator

**Status:** ✅ Implemented

File: `proxy-server/services/lessonSafetyValidator.js`

After every AI-generated lesson plan, this runs:
- Checks content against allowed concepts for the class level
- Verifies no adult/unsafe content
- Result: `APPROVED`, `FLAGGED` (with warnings), or `BLOCKED` (refused)
- Blocked lessons return HTTP 422 — the frontend shows an error

---

## 9. Knowledge Trust Agent

**Status:** ✅ Implemented (used in teacher upload pipeline)

File: `proxy-server/services/knowledgeTrustAgent.js`

When a teacher uploads a PDF:
- Extracts factual claims from the document text
- Cross-checks claims against known NCERT facts
- Flags conflicts (e.g., "semicolons are in Class 3 curriculum" — incorrect)
- Teacher sees conflict badges and resolves them before a lesson uses the resource

---

## 10. MediaPipe (Hand & Face AI — Client-side)

**Status:** ✅ Implemented and verified — runs entirely in browser

File: `src/components/gesture/GesturePanel.jsx`

Loaded dynamically: `import("@mediapipe/tasks-vision")`

Models loaded from CDN at runtime:
- `hand_landmarker.task` — 21-point hand skeleton per hand, up to 2 hands simultaneously
- `face_landmarker.task` — 468-point face mesh + blendshapes (eye blink scores)

**Important:** Zero frames are sent to any server. All inference runs in the browser using WebAssembly + WebGL GPU delegate.

---

## AI Integration Status Summary

| Integration | Status | Key File | Needs Key |
|---|---|---|---|
| Agnes 3.0 Flash (lesson AI) | ⚠️ Needs key | `services/agnes.js` | `AGNES_API_KEY` |
| Gemini (lesson + TTS) | ⚠️ Needs key | `proxy.js` | `GEMINI_API_KEY` |
| Claude (fallback) | ⚠️ Needs key | `proxy.js` | `CLAUDE_API_KEY` |
| OpenAI (fallback) | ⚠️ Needs key | `proxy.js` | `OPENAI_API_KEY` |
| Sarvam TTS/STT | ⚠️ Needs key | `services/sarvam*.js` | `SARVAM_API_KEY` |
| Orpheus TTS | ❌ Optional local | `proxy.js` | `ORPHEUS_TTS_URL` |
| MediaPipe (gestures) | ✅ Always works | `gesture/GesturePanel.jsx` | None (CDN) |
| Child safety prompt | ✅ Always active | `proxy.js:94` | None |
| Lesson safety validator | ✅ Always active | `services/lessonSafetyValidator.js` | None |
| Knowledge trust agent | ✅ In upload pipeline | `services/knowledgeTrustAgent.js` | Uses Agnes/Gemini |
