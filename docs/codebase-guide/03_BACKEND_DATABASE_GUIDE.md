# 03 — Backend, APIs, Database & Security

---

## Backend Entry Point

File: `proxy-server/proxy.js` (1381 lines, Node.js + Express)

Started with: `node proxy-server/proxy.js` (or via `npm run dev` using concurrently)

Listens on port **3001** (default). Vite dev server on 5173 proxies all `/api/*` requests to it.

---

## Request Lifecycle (Every Request)

```
Browser request → Express receives
  → correlationMiddleware     (adds unique request ID for tracing)
  → requestSizeGuard          (blocks payloads > 2MB)
  → perfMiddleware             (records timing)
  → rateLimitMiddleware        (10 req/min general, 3/min for /api/lesson)
  → [route handler]
  → globalErrorHandler         (catches unhandled errors, returns child-safe message)
```

---

## All API Endpoints (Evidence-Based)

### AI / Core

| Endpoint | Method | Purpose | Key Logic |
|---|---|---|---|
| `/api/health` | GET | Provider status | Checks Gemini/Claude/OpenAI/Agnes/Sarvam keys |
| `/api/lesson` | POST | Generate lesson plan | Validates input → cache check → `lessonComposer.composeLesson()` → safety gate → response |
| `/api/lesson/validate` | POST | Safety-check a lesson | `lessonSafetyValidator.validateLesson()` only |
| `/api/doubt` | POST | Answer student question live | `generateJSON()` with doubtSchema → Gemini/Claude/OpenAI |
| `/api/tts` | POST | Text-to-speech audio | Sarvam → Orpheus → Gemini TTS chain |
| `/api/stt/transcribe` | POST | Speech-to-text | Sarvam Saaras STT |
| `/api/chatgpt` | POST | Legacy chat (kept for compat) | Direct OpenAI call |

### Authentication

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/auth/login` | POST | Validate email+password with Supabase, return JWT + user profile |
| `/api/auth/signup` | POST | Create student account in Supabase |
| `/api/auth/teacher-signup` | POST | Create teacher account (requires invite code) |
| `/api/auth/me` | GET | Return user profile from JWT (role check) |

### Learner Intelligence

| Endpoint | Purpose |
|---|---|
| `POST /api/learners` | Create or resolve learner profile |
| `GET /api/learners/:id` | Get learner + preferences |
| `GET /api/learners/:id/model` | Get full mastery model |
| `POST /api/learners/:id/outcome` | Record quiz answer / concept outcome |
| `GET /api/learners/:id/gaps` | Detected knowledge gaps |
| `POST /api/predict` | Predict future gaps |
| `GET /api/learners/:id/path` | Active adaptive learning path |
| `POST /api/learners/:id/path/plan` | Trigger path re-planning |

### Teacher Portal

| Endpoint | Purpose |
|---|---|
| `GET /api/teacher/courses` | List teacher's courses |
| `POST /api/teacher/courses` | Create course |
| `GET /api/teacher/lessons` | List teacher's lessons |
| `POST /api/teacher/lessons` | Publish lesson |
| `GET /api/teacher/students` | Students enrolled in teacher's courses |
| `GET /api/teacher/resources` | Uploaded resources |
| `POST /api/teacher/resources/upload` | Upload PDF/DOCX |

### Educator Control

| Endpoint | Purpose |
|---|---|
| `POST /api/educator/action` | Teacher override: lock/unlock/adjust |
| `POST /api/educator/lock-concept` | Block a concept from appearing |
| `POST /api/educator/adjust-difficulty` | Change difficulty for one student |
| `GET /api/educator/why-changed/:learnerId` | Explain why path was adapted |

---

## AI Provider Chain

When `/api/lesson` is called, the code tries providers in this order:

```
1. GEMINI (if GEMINI_API_KEY set)
     Model: "gemini-3-flash-preview" → "gemini-3.1-flash-lite" (fallback)
     Method: REST API with responseSchema (structured JSON)

2. CLAUDE (if CLAUDE_API_KEY set)
     Model: "claude-opus-4-8"
     Method: Anthropic SDK with output_config JSON schema

3. OPENAI (if OPENAI_API_KEY set)
     Model: "gpt-4o-mini"
     Method: OpenAI SDK with response_format: json_object

If ALL fail → HTTP 502 with child-safe error
```

**Agnes 3.0 Flash** is used INSTEAD of the raw Gemini/Claude/OpenAI calls when `AGNES_API_KEY` is set. Agnes is called via `lessonComposer.composeLesson()` and it internally calls Agnes API.

---

## Database

File: `proxy-server/db/index.js`

**Dual-mode database** — automatically switches:

```
SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY both set?
  → Uses Supabase Postgres (cloud)
  → Falls back to in-memory if Supabase call fails

Neither set?
  → Uses in-memory JavaScript Maps/Arrays
  → Data survives the session but not a server restart
```

### Database Tables (from migrations)

From `proxy-server/db/migrations/001_initial_schema.sql`:
- `learners` — student profiles (id, name, grade, language)
- `learner_preferences` — voice, accessibility preferences
- `concepts` — curriculum concept nodes
- `concept_edges` — prerequisite relationships
- `evidence_events` — quiz answers, doubts, timing data
- `learner_concepts` — mastery state per concept per learner
- `predictions` — predicted future gaps
- `learning_paths` — active adaptive paths
- `path_changes` — history of path adaptations

From `proxy-server/db/migrations/002_auth_and_teacher.sql`:
- `user_profiles` — auth user → role mapping (student/teacher/admin)
- `teacher_courses` — teacher-created courses
- `teacher_lessons` — published lessons
- `student_enrollments` — which students are in which courses

From `proxy-server/db/migrations/003_teacher_resources.sql`:
- `teacher_resources` — uploaded files with processing status

### Data Access Pattern

Every data operation in the backend goes through repository objects in `db/index.js`:
```javascript
// Example: save a quiz result
await evidenceRepo.recordEvent({ learnerId, conceptId, type: "quiz", value: true });
// This tries Supabase first, falls back to memoryStore automatically
```

---

## Security Architecture

File: `proxy-server/middleware/security.js`

| Feature | Implementation |
|---|---|
| Rate limiting | 10 requests/minute general; 3/minute for lesson generation |
| Input validation | `validateLessonInput()`, `validateDoubtInput()`, `validateEvidenceInput()` check types, lengths, allowed values |
| Child-safe errors | All error responses go through `childSafeError()` — never exposes stack traces or internal info to the client |
| Deduplication | `isDuplicateEvidence()` prevents rapid-fire duplicate evidence events |
| CORS | Only allows `localhost` and `127.0.0.1` — no external origins |
| API key protection | All keys are in `.env`, never sent to the browser |
| Request ID tracking | Every request gets a `correlationId` for tracing in logs |
| Teacher auth | Teacher-specific routes (`/api/teacher/*`) require Bearer JWT, validated via Supabase |

---

## File Upload Flow

```
Teacher uploads PDF → POST /api/teacher/resources/upload (multipart)
  → multer middleware saves file temporarily
  → resourceProcessor.extractText() (mammoth for DOCX, pdf-parse for PDF)
  → Sets processing_status = "extracting" → "analyzing"
  → resourceAnalyzer.analyzeContent() calls Agnes/Gemini
      → extracts concepts, checks for conflicts with NCERT
  → processing_status = "analysis_ready" or "conflict_flagged" or "approved"
  → teacher can review + approve → processing_status = "approved"
  → approved resource can be used as source for lesson composition
```

---

## Frontend → Backend Communication

```
Frontend fetch('/api/lesson') via Vite proxy
  → Vite config rewrites to http://localhost:3001/api/lesson
  → Express receives, runs middleware
  → Route handler processes, calls AI service
  → Returns JSON response
  → Frontend receives, updates Zustand store
  → 3D components re-render
```

Authentication for teacher routes:
```javascript
// AuthContext.getAccessToken()
// Returns real JWT if logged in, or "teacher_demo_token" for guests
headers: { Authorization: `Bearer ${getAccessToken()}` }
```
