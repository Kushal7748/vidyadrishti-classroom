# 07 — Code Change Impact Map

> For each change: where the code is, what changes, what breaks, how to verify.
> ⚠️ DO NOT change code during judging without understanding these risks first.

---

## UI / Visual Changes (SAFE for demo)

### Change 1: Teacher greeting text

**File:** `proxy-server/proxy.js` — the SAFETY system prompt (line 94)
or any specific lesson prompt
**Risk:** LOW — only affects AI output phrasing
**Effect:** Next lesson generated will use new phrasing
**How to test:** Start a new lesson, listen to the teacher's intro

---

### Change 2: Caption font size default

**File:** `src/store/useLessonStore.js:60`
```javascript
// Current:
captionFontSize: getStored("vidhyadhirsti_caption_font_size", "md"),
// Change "md" to "lg" for larger text
```
**Risk:** LOW — visual only, no logic affected
**Other components affected:** `LessonHUD.jsx` reads this value for CSS class
**How to test:** Open classroom, check caption text size

---

### Change 3: Hand-raise hold time

**File:** `src/components/gesture/GesturePanel.jsx:15`
```javascript
const RAISE_MS = 3000; // how long to hold palm for hand raise
```
**Change to 1500:** Easier to trigger. Risk of accidental triggers.
**Change to 5000:** Harder to trigger. Less likely accidental.
**Effect:** Immediate — no rebuild needed if using hot reload
**Other components affected:** None (internal to GesturePanel)

---

### Change 4: Eye-closure sleepiness threshold

**File:** `src/lib/sleepinessDetector.js:16`
```javascript
MIN_CONTINUOUS_MS: 3000, // 3 seconds of closed eyes = sleepy alert
```
**Change to 5000:** Less sensitive — only very long closures trigger
**Change to 1500:** Very sensitive — might fire during long blinks
**Other components affected:** `useLessonEngine.js` which handles the event

---

## AI / Backend Changes (MODERATE RISK)

### Change 5: AI model for lesson generation

**File:** `proxy-server/proxy.js:70`
```javascript
const GEMINI_MODELS = ["gemini-3-flash-preview", "gemini-3.1-flash-lite"];
```
**Risk:** MODERATE — wrong model name = HTTP 400 from Gemini = lesson fails
**Effect:** All subsequent lesson requests use new model
**How to test:** `curl localhost:3001/api/health` — check response

---

### Change 6: TTS voice name (teacher voice)

**File:** `src/data/curriculum.js` — teacher preset objects
```javascript
voiceName: "Kore",   // female voice
// Change to "Aoede" for different Gemini voice
```
**Risk:** LOW — if invalid name → Gemini TTS returns error → falls back to browser voice
**Other components affected:** `tts.js` passes this to `/api/tts`
**How to test:** Start lesson, listen to teacher voice

---

### Change 7: SAFETY system prompt

**File:** `proxy-server/proxy.js:94` — `const SAFETY = ...`
**Risk:** HIGH — removing age-safety rules could expose children to inappropriate content
**Effect:** Applies to ALL AI calls (lesson, doubt, every TTS prompt)
**DO NOT change for demo**

---

### Change 8: Lesson schema

**File:** `proxy-server/proxy.js:104` — `const lessonSchema = {...}`
**Risk:** HIGH — changing required fields breaks `lessonComposer`, `lessonNormalizer`, engine
**Effect:** Every component that reads `lesson.segments[n].sentences` etc. will fail
**If changed:** Must also update `src/lib/lessonNormalizer.js` and `useLessonEngine.js`

---

## 3D / Scene Changes (LOW-MODERATE RISK)

### Change 9: Classroom model path

**File:** `src/components/world/Classroom.jsx`
```javascript
const { scene } = useGLTF("/models/classroom.glb");
```
**Risk:** MODERATE — wrong path = blank classroom, no error boundary
**How to test:** Open classroom, check if room loads

---

### Change 10: Teacher position

**File:** `src/components/Experience.jsx:71-74`
```javascript
<FemaleTeacher position={[-12, -7.95, -14]} rotation={[0, 1, 0]} />
```
**Risk:** LOW — visual only
**Change Y to -6:** Teacher appears to float
**Change Z:** Teacher moves closer/farther from student

---

## Database / Auth Changes (HIGH RISK — do NOT demo)

### Change 11: Auth route handler

**File:** `proxy-server/routes/auth.js`
**Risk:** CRITICAL — breaks login for all users
**DO NOT change during judging**

### Change 12: Supabase table name in a query

**File:** `proxy-server/db/index.js`
```javascript
await supabase.from("learners").select(...)
// Change "learners" to "students" → 404 from Supabase
```
**Risk:** HIGH — silent failure (falls back to memory, data not persisted)
**How to test:** Check server logs for `[DB]` prefix warnings

---

## Error Type Reference

| Type | Example | Symptom |
|---|---|---|
| Build error | Wrong import path | Vite shows compile error, app doesn't load |
| Runtime JS error | Null reference in component | `ClassroomErrorBoundary` catches it, shows reset screen |
| API network failure | Wrong AI model name | HTTP 502 response, lesson fails to load |
| AI refusal | Prompt triggers content policy | HTTP 422, `childSafeError` in response |
| Database error | Wrong column name | Supabase error, falls back to memory silently |
| Visual regression | Wrong CSS value | No error, just looks wrong |
| Security regression | CORS changed to `*` | Dangerous but no immediate visible error |

---

## Safe Demo Changes (Can Show Live)

These can be changed live during a demo:

1. **Caption font size** — `useLessonStore.js:60` → change `"md"` to `"lg"`
2. **Hand raise time** — `GesturePanel.jsx:15` → change `RAISE_MS`
3. **Eye closure threshold** — `sleepinessDetector.js:16` → change `MIN_CONTINUOUS_MS`
4. **Teacher position** — `Experience.jsx:71` → change `position` array
5. **Session break interval** — Dashboard form slider (no code change needed)
