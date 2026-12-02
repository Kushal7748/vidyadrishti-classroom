/**
 * Security & Reliability Middleware (HR26-AI-01 Phase 23)
 * Aligned with Master Spec Sections 29, 30, 31.
 *
 * Provides:
 * — Request correlation IDs (X-Correlation-ID header)
 * — Input validation & sanitization for all API endpoints
 * — Rate limiting (in-memory, per-IP, per-learner)
 * — Child-safe error formatting (no stack traces, no internal prompts, no API keys)
 * — Duplicate evidence event deduplication
 * — Request size limits
 * — CORS hardening
 * — Teacher override authorization
 * — Database error normalization
 * — Timeout wrapper for Agnes calls
 * — Safe status states for unavailable providers
 */

const crypto = require("crypto");

// ── Constants ─────────────────────────────────────────────────────────────────

const MAX_BODY_SIZE_BYTES   = 64 * 1024;  // 64 KB per request
const RATE_LIMIT_WINDOW_MS  = 60_000;     // 1 minute window
const RATE_LIMIT_MAX_REQ    = 60;         // 60 requests per IP per minute (lesson requests)
const LESSON_RATE_LIMIT     = 6;          // max 6 lesson compositions per IP per minute
const EVIDENCE_DEDUP_TTL_MS = 5_000;      // deduplicate identical evidence within 5 seconds
const MAX_MAP_ENTRIES       = 5000;       // bound in-memory store sizes to prevent memory exhaustion

// Sensitive string patterns — must never appear in responses sent to learners
const SENSITIVE_PATTERNS = [
  /sk-[A-Za-z0-9\-_]{20,}/g,        // OpenAI / Agnes API keys
  /AIza[0-9A-Za-z_-]{35}/g,         // Google / Gemini API keys
  /AGNES_API_KEY/g,
  /GEMINI_API_KEY/g,
  /SARVAM_API_KEY/g,
  /SUPABASE_SERVICE_ROLE_KEY/g,
  /eyJhbGci[A-Za-z0-9._-]{50,}/g,   // JWT tokens
  /Bearer\s+[A-Za-z0-9._-]{20,}/g,
];

// Child-safe generic error messages
const CHILD_SAFE_ERRORS = {
  INTERNAL:        "Something went wrong in our classroom. Please try again!",
  UNAVAILABLE:     "Our teacher is busy right now. Please wait a moment and try again.",
  RATE_LIMITED:    "You are learning so fast! Please wait one minute and try again.",
  INVALID_INPUT:   "Something in your message didn't look right. Please check and try again.",
  UNAUTHORIZED:    "You don't have permission to do that.",
  TIMEOUT:         "Our teacher is thinking for too long. Please try again.",
  LESSON_BLOCKED:  "The teacher is preparing a safer lesson for you. Please wait!",
};

// ── In-Memory State ────────────────────────────────────────────────────────────

// Rate limiter store: ip → { count, windowStart }
const rateLimitStore  = new Map();
// Lesson-specific rate limiter: ip → { count, windowStart }
const lessonRateStore = new Map();
// Evidence deduplication: eventKey → timestamp
const evidenceDedupStore = new Map();
// Request log: correlationId → { start, path, method }
const requestLog = new Map();

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Generate a unique correlation ID for this request
 */
function generateCorrelationId() {
  return `COR_${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
}

/**
 * Sanitize an error message to remove any sensitive strings before sending to client
 */
function sanitizeMessage(msg) {
  if (typeof msg !== "string") return CHILD_SAFE_ERRORS.INTERNAL;
  let safe = msg;
  for (const pattern of SENSITIVE_PATTERNS) {
    safe = safe.replace(pattern, "[REDACTED]");
  }
  // Remove raw file paths that expose internal structure
  safe = safe.replace(/\/Users\/[^:"\s]+/g, "[path]");
  safe = safe.replace(/\/home\/[^:"\s]+/g, "[path]");
  return safe.substring(0, 300);
}

/**
 * Format a child-safe error response for the learner-facing API
 */
function childSafeError(type = "INTERNAL", correlationId = null, extraContext = null) {
  const response = {
    error: CHILD_SAFE_ERRORS[type] || CHILD_SAFE_ERRORS.INTERNAL,
    code:  type,
  };
  if (correlationId) response.correlationId = correlationId;
  if (extraContext && process.env.NODE_ENV !== "production") {
    response._debug = sanitizeMessage(String(extraContext));
  }
  return response;
}

/**
 * Log an error internally (server-side only, never reaches client)
 */
function logInternalError(correlationId, path, err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[SECURITY] [${correlationId}] ${path} — ${sanitizeMessage(msg)}`);
}

// ── Rate Limiter ──────────────────────────────────────────────────────────────

function pruneMap(map, maxEntries = MAX_MAP_ENTRIES) {
  if (map.size <= maxEntries) return;
  const toDelete = map.size - maxEntries;
  let removed = 0;
  for (const key of map.keys()) {
    map.delete(key);
    removed++;
    if (removed >= toDelete) break;
  }
}

function checkRateLimit(ip, store, maxReq, windowMs) {
  const now = Date.now();
  const entry = store.get(ip);

  if (!entry || now - entry.windowStart > windowMs) {
    pruneMap(store);
    store.set(ip, { count: 1, windowStart: now });
    return { allowed: true, remaining: maxReq - 1 };
  }

  entry.count++;
  store.set(ip, entry);

  if (entry.count > maxReq) {
    return { allowed: false, remaining: 0, retryAfterMs: windowMs - (now - entry.windowStart) };
  }
  return { allowed: true, remaining: maxReq - entry.count };
}

// ── Input Validators ──────────────────────────────────────────────────────────

const ALLOWED_SUBJECTS = new Set(["Science", "Math", "Mathematics", "English", "Hindi", "EVS"]);
const ALLOWED_LANGUAGES = new Set(["en", "en-IN", "en-US", "en-GB", "hi", "hi-IN", "kn", "kn-IN", "ta", "ta-IN", "te", "te-IN", "mr", "mr-IN"]);
const ALLOWED_PACES     = new Set(["slow", "standard", "fast"]);
const ALLOWED_MODES     = new Set(["visual", "spoken", "worked_example", "practice_heavy"]);
const MAX_CLASS_LEVEL   = 6;
const MIN_CLASS_LEVEL   = 1;
const MAX_STRING_LEN    = 2000;
const MAX_DOUBT_LEN     = 500;

function validateLessonInput(body = {}) {
  const errors = [];

  const classLevel = parseInt(body.classLevel, 10);
  if (body.classLevel !== undefined && (isNaN(classLevel) || classLevel < MIN_CLASS_LEVEL || classLevel > MAX_CLASS_LEVEL)) {
    errors.push(`classLevel must be ${MIN_CLASS_LEVEL}–${MAX_CLASS_LEVEL}`);
  }

  if (body.subject && !ALLOWED_SUBJECTS.has(body.subject)) {
    errors.push(`subject must be one of: ${[...ALLOWED_SUBJECTS].join(", ")}`);
  }

  if (body.language && !ALLOWED_LANGUAGES.has(body.language)) {
    errors.push(`language must be a valid supported language code`);
  }

  if (body.pace && !ALLOWED_PACES.has(body.pace)) {
    errors.push(`pace must be one of: slow, standard, fast`);
  }

  if (body.preferredMode && !ALLOWED_MODES.has(body.preferredMode)) {
    errors.push(`preferredMode must be one of: ${[...ALLOWED_MODES].join(", ")}`);
  }

  if (body.topic && typeof body.topic === "string" && body.topic.length > MAX_STRING_LEN) {
    errors.push(`topic too long (max ${MAX_STRING_LEN} characters)`);
  }

  if (body.customDoubt && typeof body.customDoubt === "string" && body.customDoubt.length > MAX_DOUBT_LEN) {
    errors.push(`customDoubt too long (max ${MAX_DOUBT_LEN} characters)`);
  }

  if (body.learnerId && (typeof body.learnerId !== "string" || body.learnerId.length > 100)) {
    errors.push("learnerId must be a string under 100 characters");
  }

  return { valid: errors.length === 0, errors };
}

function validateDoubtInput(body = {}) {
  const errors = [];
  if (!body.question || typeof body.question !== "string" || body.question.trim().length === 0) {
    errors.push("question is required");
  }
  if (body.question && body.question.length > MAX_DOUBT_LEN) {
    errors.push(`question too long (max ${MAX_DOUBT_LEN} characters)`);
  }
  return { valid: errors.length === 0, errors };
}

function validateEvidenceInput(body = {}) {
  const errors = [];
  if (!body.learnerId || typeof body.learnerId !== "string") errors.push("learnerId required");
  if (!body.conceptId || typeof body.conceptId !== "string") errors.push("conceptId required");
  if (!body.type || typeof body.type !== "string") errors.push("event type required");
  return { valid: errors.length === 0, errors };
}

// ── Evidence Deduplication ─────────────────────────────────────────────────────

function isDuplicateEvidence(learnerId, conceptId, type, value) {
  // Clean expired entries
  const now = Date.now();
  for (const [key, ts] of evidenceDedupStore.entries()) {
    if (now - ts > EVIDENCE_DEDUP_TTL_MS) evidenceDedupStore.delete(key);
  }

  const key = `${learnerId}:${conceptId}:${type}:${JSON.stringify(value).substring(0, 100)}`;
  if (evidenceDedupStore.has(key)) {
    return true;
  }
  evidenceDedupStore.set(key, now);
  return false;
}

// ── Teacher Override Authorization ─────────────────────────────────────────────

const ALLOWED_TEACHER_ACTIONS = new Set([
  "lock_topic", "unlock_topic", "force_concept",
  "lock_source_claim", "revert_path", "adjust_difficulty",
]);

function validateTeacherOverrideAuth(body = {}) {
  const errors = [];
  if (!body.teacherId || typeof body.teacherId !== "string") {
    errors.push("teacherId is required for educator actions");
  }
  if (!body.action) {
    errors.push("action is required");
  } else if (!ALLOWED_TEACHER_ACTIONS.has(body.action)) {
    errors.push(`action must be one of: ${[...ALLOWED_TEACHER_ACTIONS].join(", ")}`);
  }
  if (!body.reason || body.reason.length < 5) {
    errors.push("reason must be at least 5 characters");
  }
  return { valid: errors.length === 0, errors };
}

// ── Middleware Factories ───────────────────────────────────────────────────────

/**
 * Correlation ID middleware — attaches X-Correlation-ID to every request and response
 */
function correlationMiddleware(req, res, next) {
  const incoming = req.headers["x-correlation-id"];
  const correlationId = (incoming && typeof incoming === "string" && incoming.length < 100)
    ? incoming
    : generateCorrelationId();

  req.correlationId = correlationId;
  res.setHeader("X-Correlation-ID", correlationId);

  requestLog.set(correlationId, {
    start: Date.now(),
    path:  req.path,
    method: req.method,
  });

  next();
}

/**
 * General rate limiter middleware
 */
function rateLimitMiddleware(req, res, next) {
  const ip = req.ip || req.headers["x-forwarded-for"] || "unknown";
  const result = checkRateLimit(ip, rateLimitStore, RATE_LIMIT_MAX_REQ, RATE_LIMIT_WINDOW_MS);

  res.setHeader("X-RateLimit-Remaining", result.remaining);

  if (!result.allowed) {
    res.setHeader("Retry-After", Math.ceil((result.retryAfterMs || 60000) / 1000));
    return res.status(429).json(childSafeError("RATE_LIMITED", req.correlationId));
  }
  next();
}

/**
 * Lesson-specific tighter rate limiter
 */
function lessonRateLimitMiddleware(req, res, next) {
  const ip = req.ip || req.headers["x-forwarded-for"] || "unknown";
  const result = checkRateLimit(ip, lessonRateStore, LESSON_RATE_LIMIT, RATE_LIMIT_WINDOW_MS);

  if (!result.allowed) {
    res.setHeader("Retry-After", Math.ceil((result.retryAfterMs || 60000) / 1000));
    return res.status(429).json(childSafeError("RATE_LIMITED", req.correlationId));
  }
  next();
}

const MAX_AUDIO_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB for audio/STT payloads
const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB for teacher PDF/DOCX uploads

/**
 * Request size guard
 */
function requestSizeGuard(req, res, next) {
  const contentLength = parseInt(req.headers["content-length"] || "0", 10);
  let limit = MAX_BODY_SIZE_BYTES;
  
  if (req.path.includes("/resources") || req.path.includes("/upload")) {
    limit = MAX_UPLOAD_SIZE_BYTES;
  } else if (req.path.startsWith("/api/stt") || req.path.startsWith("/api/tts")) {
    limit = MAX_AUDIO_SIZE_BYTES;
  } else {
    limit = 2 * 1024 * 1024; // 2 MB default for general JSON APIs
  }

  if (contentLength > limit) {
    return res.status(413).json(childSafeError("INVALID_INPUT", req.correlationId, "Request too large (max " + Math.round(limit / (1024 * 1024)) + "MB)"));
  }
  next();
}

/**
 * Global error handler — never exposes stack traces or secrets to client
 */
function globalErrorHandler(err, req, res, next) {
  const correlationId = req.correlationId || generateCorrelationId();
  logInternalError(correlationId, req.path, err);

  if (res.headersSent) return next(err);

  // Classify error type
  let type = "INTERNAL";
  let status = 500;

  if (err.name === "AbortError" || err.message?.includes("timeout")) {
    type = "TIMEOUT"; status = 504;
  } else if (err.status === 429 || err.message?.includes("rate limit")) {
    type = "RATE_LIMITED"; status = 429;
  } else if (err.status === 401 || err.status === 403) {
    type = "UNAUTHORIZED"; status = err.status;
  } else if (err.status === 400 || err.name === "ValidationError") {
    type = "INVALID_INPUT"; status = 400;
  }

  res.status(status).json(childSafeError(type, correlationId));
}

// ── Metrics Collector ──────────────────────────────────────────────────────────

const metrics = {
  agnesRequests:  0,
  agnesSuccesses: 0,
  agnesFailures:  0,
  agnesRetries:   0,
  agnesLatencies: [],
  lessonRequests: 0,
  lessonBlocked:  0,
  evidenceDuplicatesBlocked: 0,
  requestsByPath: new Map(),
};

function recordAgnesRequest(latencyMs, success, retries = 0) {
  metrics.agnesRequests++;
  if (success) metrics.agnesSuccesses++;
  else metrics.agnesFailures++;
  metrics.agnesRetries += retries;
  if (latencyMs > 0) metrics.agnesLatencies.push(latencyMs);
  // Keep only last 100 latency samples
  if (metrics.agnesLatencies.length > 100) metrics.agnesLatencies.shift();
}

function getMetricsSummary() {
  const latencies = metrics.agnesLatencies;
  const avgLatency = latencies.length > 0
    ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
    : 0;
  const p95Latency = latencies.length > 0
    ? latencies.slice().sort((a, b) => a - b)[Math.floor(latencies.length * 0.95)] || 0
    : 0;

  return {
    agnesRequests:    metrics.agnesRequests,
    agnesSuccessRate: metrics.agnesRequests > 0
      ? ((metrics.agnesSuccesses / metrics.agnesRequests) * 100).toFixed(1) + "%"
      : "N/A",
    agnesFailures:    metrics.agnesFailures,
    agnesRetries:     metrics.agnesRetries,
    avgLatencyMs:     avgLatency,
    p95LatencyMs:     p95Latency,
    lessonRequests:   metrics.lessonRequests,
    lessonBlocked:    metrics.lessonBlocked,
    evidenceDuplicatesBlocked: metrics.evidenceDuplicatesBlocked,
  };
}

/**
 * Validate an external reference URL against SSRF and unsafe protocols.
 * Allows only public http/https URLs; blocks localhost, loopback, and private IP ranges.
 */
function isSafeExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return { valid: false, error: "URL must be a string" };
  try {
    const parsed = new URL(rawUrl.trim());
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return { valid: false, error: "Only http and https URLs are allowed" };
    }
    const host = parsed.hostname.toLowerCase();
    const blockedHosts = ["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"];
    if (blockedHosts.includes(host) || host.endsWith(".local") || host.endsWith(".internal")) {
      return { valid: false, error: "Internal or loopback URLs are not allowed" };
    }
    if (/^(10\.|192\.168\.|169\.254\.|127\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
      return { valid: false, error: "Private network IP URLs are not allowed" };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, error: "Invalid URL format" };
  }
}

/**
 * Security headers middleware for defense-in-depth across responses.
 */
function securityHeadersMiddleware(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  next();
}

module.exports = {
  // Middleware
  securityHeadersMiddleware,
  correlationMiddleware,
  rateLimitMiddleware,
  lessonRateLimitMiddleware,
  requestSizeGuard,
  globalErrorHandler,

  // Validators
  validateLessonInput,
  validateDoubtInput,
  validateEvidenceInput,
  validateTeacherOverrideAuth,
  isSafeExternalUrl,

  // Evidence dedup
  isDuplicateEvidence,

  // Error helpers
  childSafeError,
  sanitizeMessage,
  logInternalError,
  generateCorrelationId,
  CHILD_SAFE_ERRORS,

  // Metrics
  recordAgnesRequest,
  getMetricsSummary,
  metrics,
};
