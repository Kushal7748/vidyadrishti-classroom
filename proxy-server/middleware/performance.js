/**
 * Performance & Cost Control Layer (HR26-AI-01 Phase 24)
 * Aligned with Master Spec Section 32 and Agnes limits.
 *
 * Provides:
 * — Content-hash-based source claim cache (avoids re-extracting same source)
 * — Knowledge snapshot pre-computation cache (keyed by source set hash)
 * — Learner model snapshot cache (TTL-based, not used for evidence decisions)
 * — Agnes request queue with concurrency control (prevents burst overload)
 * — Exponential backoff on Agnes 429 rate-limit responses
 * — Lesson composition cache keyed by stable learner+topic+snapshot hash
 * — Classroom playback is kept independent from slow analytics
 * — Real-time cost/latency metrics per session
 *
 * RULES:
 *  - Do NOT cache user-specific mastery state (only cache non-personalized artifacts)
 *  - Do NOT sacrifice provenance — cached claims must retain source_id
 *  - Learner model snapshots are read-only cache; evidence always writes through
 */

const crypto = require("crypto");

// ── Cache Configuration ────────────────────────────────────────────────────────

const SOURCE_CLAIM_CACHE_TTL_MS    = 10 * 60 * 1000;  // 10 min — source claims stable
const SNAPSHOT_CACHE_TTL_MS        = 15 * 60 * 1000;  // 15 min — knowledge snapshot
const LEARNER_MODEL_CACHE_TTL_MS   = 30 * 1000;       // 30 sec — read-only; evidence bypasses
const LESSON_CACHE_TTL_MS          = 5  * 60 * 1000;  // 5 min  — lesson for same context

// ── In-Memory Caches ──────────────────────────────────────────────────────────

// source content-hash → { claims, cachedAt }
const sourceClaimCache    = new Map();
// source-set-hash → { snapshot, cachedAt }
const snapshotCache       = new Map();
// learnerId → { model, cachedAt }
const learnerModelCache   = new Map();
// lesson-hash → { lesson, safetyResult, cachedAt }
const lessonCache         = new Map();

// ── Agnes Request Queue ────────────────────────────────────────────────────────

const AGNES_MAX_CONCURRENCY = 3;  // max concurrent Agnes requests
let agnesActiveRequests     = 0;
const agnesQueue            = [];  // pending { resolve, reject, fn }

/**
 * Drain the queue when a slot frees up
 */
function drainAgnesQueue() {
  while (agnesActiveRequests < AGNES_MAX_CONCURRENCY && agnesQueue.length > 0) {
    const { resolve, reject, fn } = agnesQueue.shift();
    agnesActiveRequests++;
    fn()
      .then(resolve)
      .catch(reject)
      .finally(() => {
        agnesActiveRequests--;
        drainAgnesQueue();
      });
  }
}

/**
 * Enqueue an Agnes API call — enforces concurrency limit
 * Returns a promise that resolves/rejects when the call completes
 */
function queueAgnesCall(fn) {
  return new Promise((resolve, reject) => {
    if (agnesActiveRequests < AGNES_MAX_CONCURRENCY) {
      agnesActiveRequests++;
      fn()
        .then(resolve)
        .catch(reject)
        .finally(() => {
          agnesActiveRequests--;
          drainAgnesQueue();
        });
    } else {
      agnesQueue.push({ resolve, reject, fn });
    }
  });
}

// ── Rate-Limit Backoff ─────────────────────────────────────────────────────────

/**
 * Wrap an async fn with Agnes-specific exponential backoff on 429
 * @param {Function} fn - async function to execute
 * @param {number} maxRetries
 */
async function withAgnesBackoff(fn, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const isRateLimit = err.status === 429 || (err.message && err.message.includes("429"));
      const isRetryable = isRateLimit || err.name === "AbortError";

      if (!isRetryable || attempt >= maxRetries) throw err;

      const baseDelay = isRateLimit ? 5000 : 1000;
      const jitter    = Math.random() * 1000;
      const delay     = Math.min(baseDelay * Math.pow(2, attempt - 1) + jitter, 30_000);

      console.warn(`[PERF] Agnes backoff attempt ${attempt}/${maxRetries} — waiting ${Math.round(delay)}ms`);
      await new Promise((res) => setTimeout(res, delay));
    }
  }
}

// ── Hash Helpers ───────────────────────────────────────────────────────────────

function hashString(str) {
  return crypto.createHash("sha256").update(str).digest("hex").substring(0, 16);
}

function hashSourceSet(sourceIds = []) {
  return hashString([...sourceIds].sort().join(","));
}

function hashLessonContext(learnerId, topic, snapshotId, classLevel) {
  return hashString(`${learnerId}:${topic}:${snapshotId}:${classLevel}`);
}

// ── Source Claim Cache ─────────────────────────────────────────────────────────

/**
 * Get cached claims for a source content hash
 * Returns null if not cached or expired
 */
function getCachedSourceClaims(contentHash) {
  const entry = sourceClaimCache.get(contentHash);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > SOURCE_CLAIM_CACHE_TTL_MS) {
    sourceClaimCache.delete(contentHash);
    return null;
  }
  return entry.claims;
}

/**
 * Cache claims for a source content hash
 */
function cacheSourceClaims(contentHash, claims) {
  sourceClaimCache.set(contentHash, { claims, cachedAt: Date.now() });
}

// ── Knowledge Snapshot Cache ───────────────────────────────────────────────────

/**
 * Get cached knowledge snapshot for a given set of source IDs
 */
function getCachedSnapshot(sourceIds = []) {
  const key = hashSourceSet(sourceIds);
  const entry = snapshotCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > SNAPSHOT_CACHE_TTL_MS) {
    snapshotCache.delete(key);
    return null;
  }
  return entry.snapshot;
}

/**
 * Cache a knowledge snapshot for a source set
 */
function cacheSnapshot(sourceIds = [], snapshot) {
  const key = hashSourceSet(sourceIds);
  snapshotCache.set(key, { snapshot, cachedAt: Date.now() });
}

// ── Learner Model Cache (read-only, never blocks evidence writes) ───────────────

/**
 * Get a cached learner model snapshot (used for fast read in lesson composition)
 * Returns null if expired — caller falls back to DB
 */
function getCachedLearnerModel(learnerId) {
  const entry = learnerModelCache.get(learnerId);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > LEARNER_MODEL_CACHE_TTL_MS) {
    learnerModelCache.delete(learnerId);
    return null;
  }
  return entry.model;
}

/**
 * Update learner model cache
 * CRITICAL: This is only used for lesson composition reads.
 * Evidence events always write-through to DB, bypassing this cache.
 */
function cacheLearnerModel(learnerId, model) {
  learnerModelCache.set(learnerId, { model, cachedAt: Date.now() });
}

/**
 * Invalidate learner model cache (called after evidence events are processed)
 */
function invalidateLearnerModel(learnerId) {
  learnerModelCache.delete(learnerId);
}

// ── Lesson Cache ───────────────────────────────────────────────────────────────

/**
 * Get cached composed lesson
 * Only used when: same learner + topic + snapshot + classLevel within 5 minutes
 * NOT used if learner's mastery changed (evidence invalidates cache)
 */
function getCachedLesson(learnerId, topic, snapshotId, classLevel) {
  const key = hashLessonContext(learnerId, topic, snapshotId, classLevel);
  const entry = lessonCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > LESSON_CACHE_TTL_MS) {
    lessonCache.delete(key);
    return null;
  }
  return entry;
}

/**
 * Cache a composed lesson with its safety result
 */
function cacheLesson(learnerId, topic, snapshotId, classLevel, lesson, safetyResult) {
  const key = hashLessonContext(learnerId, topic, snapshotId, classLevel);
  lessonCache.set(key, { lesson, safetyResult, cachedAt: Date.now() });
}

/**
 * Invalidate all lesson caches for a learner (called when evidence is processed)
 */
function invalidateLearnerLessons(learnerId) {
  for (const [key] of lessonCache.entries()) {
    if (key.startsWith(hashString(learnerId + ":"))) {
      lessonCache.delete(key);
    }
  }
  // Simpler: just invalidate all lesson cache entries for this learner by prefix scan
  // Re-build with learnerId prefix scan
  for (const [key] of lessonCache.entries()) {
    // We can't easily reverse the hash, so we store learnerId alongside
    // This is handled by checking entry.lesson.provenance.learnerId
    const entry = lessonCache.get(key);
    if (entry && entry.lesson && entry.lesson.provenance && entry.lesson.provenance.learnerId === learnerId) {
      lessonCache.delete(key);
    }
  }
}

// ── Performance Metrics ────────────────────────────────────────────────────────

const perfMetrics = {
  cacheHits: { sourceClaimCache: 0, snapshotCache: 0, learnerModelCache: 0, lessonCache: 0 },
  cacheMisses: { sourceClaimCache: 0, snapshotCache: 0, learnerModelCache: 0, lessonCache: 0 },
  agnesCallsTotal: 0,
  agnesCallsQueued: 0,
  agnesCallsRetried: 0,
  sourceProcessingTimes: [],  // ms per source extraction
  pathReplanningTimes: [],    // ms per replanning run
  lessonCompositionTimes: [], // ms per lesson composition
};

function recordCacheHit(cacheType) {
  if (perfMetrics.cacheHits[cacheType] !== undefined) perfMetrics.cacheHits[cacheType]++;
}

function recordCacheMiss(cacheType) {
  if (perfMetrics.cacheMisses[cacheType] !== undefined) perfMetrics.cacheMisses[cacheType]++;
}

function recordSourceProcessingTime(ms) {
  perfMetrics.sourceProcessingTimes.push(ms);
  if (perfMetrics.sourceProcessingTimes.length > 50) perfMetrics.sourceProcessingTimes.shift();
}

function recordReplanningTime(ms) {
  perfMetrics.pathReplanningTimes.push(ms);
  if (perfMetrics.pathReplanningTimes.length > 50) perfMetrics.pathReplanningTimes.shift();
}

function recordLessonCompositionTime(ms) {
  perfMetrics.lessonCompositionTimes.push(ms);
  if (perfMetrics.lessonCompositionTimes.length > 50) perfMetrics.lessonCompositionTimes.shift();
}

function avg(arr) {
  if (!arr || arr.length === 0) return 0;
  return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
}

function getPerfReport() {
  const queueDepth = agnesQueue.length;
  return {
    cache: {
      hits:   perfMetrics.cacheHits,
      misses: perfMetrics.cacheMisses,
      sizes: {
        sourceClaimCache:  sourceClaimCache.size,
        snapshotCache:     snapshotCache.size,
        learnerModelCache: learnerModelCache.size,
        lessonCache:       lessonCache.size,
      },
    },
    agnes: {
      totalCalls:   perfMetrics.agnesCallsTotal,
      queued:       perfMetrics.agnesCallsQueued,
      retried:      perfMetrics.agnesCallsRetried,
      activeNow:    agnesActiveRequests,
      queueDepth,
    },
    latencies: {
      avgSourceProcessingMs:   avg(perfMetrics.sourceProcessingTimes),
      avgReplanningMs:         avg(perfMetrics.pathReplanningTimes),
      avgLessonCompositionMs:  avg(perfMetrics.lessonCompositionTimes),
    },
  };
}

/**
 * Express middleware that attaches perf tracking to each request
 */
function perfMiddleware(req, res, next) {
  req._perfStart = Date.now();
  res.on("finish", () => {
    const ms = Date.now() - req._perfStart;
    if (req.path === "/api/lesson" && ms > 0) {
      recordLessonCompositionTime(ms);
    }
  });
  next();
}

module.exports = {
  // Agnes call management
  queueAgnesCall,
  withAgnesBackoff,

  // Source claim cache
  getCachedSourceClaims,
  cacheSourceClaims,

  // Snapshot cache
  getCachedSnapshot,
  cacheSnapshot,

  // Learner model cache
  getCachedLearnerModel,
  cacheLearnerModel,
  invalidateLearnerModel,

  // Lesson cache
  getCachedLesson,
  cacheLesson,
  invalidateLearnerLessons,

  // Perf metrics
  perfMiddleware,
  recordCacheHit,
  recordCacheMiss,
  recordSourceProcessingTime,
  recordReplanningTime,
  recordLessonCompositionTime,
  getPerfReport,
  perfMetrics,

  // Hash utils
  hashString,
  hashSourceSet,
  hashLessonContext,
};
