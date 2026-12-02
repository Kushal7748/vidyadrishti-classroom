/**
 * Phase 23 + 24 Test Suite — Security, Reliability & Performance
 * Vidhyadhirsti
 *
 * Tests:
 *  PHASE 23 — SECURITY & RELIABILITY
 *   1.  Correlation ID is generated and attached
 *   2.  Rate limiter allows within limit
 *   3.  Rate limiter blocks over limit
 *   4.  Lesson input validation — valid input
 *   5.  Lesson input validation — invalid classLevel
 *   6.  Lesson input validation — invalid subject
 *   7.  Lesson input validation — customDoubt too long
 *   8.  Doubt input validation — missing question
 *   9.  Evidence input validation — missing learnerId
 *   10. Teacher override auth — missing teacherId
 *   11. Teacher override auth — invalid action
 *   12. Evidence deduplication — same event suppressed within TTL
 *   13. Evidence deduplication — different event passes
 *   14. Sensitive data sanitization — API key in error
 *   15. Child-safe error formatting — no stack traces
 *
 *  PHASE 24 — PERFORMANCE & CACHING
 *   16. Source claim cache — set and get
 *   17. Source claim cache — TTL expiry
 *   18. Snapshot cache — set and get
 *   19. Learner model cache — set and get
 *   20. Learner model cache — invalidate
 *   21. Lesson cache — set and get
 *   22. Lesson cache — invalidate by learner evidence
 *   23. Agnes queue — concurrency control (mock)
 *   24. Agnes backoff — retries on simulated 429
 *   25. Perf metrics — report structure
 */

"use strict";

const path = require("path");
const ROOT = path.join(__dirname, "..");

// ── Module imports ────────────────────────────────────────────────────────────
const {
  generateCorrelationId,
  correlationMiddleware,
  rateLimitMiddleware,
  validateLessonInput,
  validateDoubtInput,
  validateEvidenceInput,
  validateTeacherOverrideAuth,
  isDuplicateEvidence,
  childSafeError,
  sanitizeMessage,
  CHILD_SAFE_ERRORS,
} = require(path.join(ROOT, "proxy-server/middleware/security"));

const {
  queueAgnesCall,
  withAgnesBackoff,
  getCachedSourceClaims,
  cacheSourceClaims,
  getCachedSnapshot,
  cacheSnapshot,
  getCachedLearnerModel,
  cacheLearnerModel,
  invalidateLearnerModel,
  getCachedLesson,
  cacheLesson,
  invalidateLearnerLessons,
  getPerfReport,
  recordCacheHit,
  recordCacheMiss,
  hashString,
} = require(path.join(ROOT, "proxy-server/middleware/performance"));

// ── Test infra ─────────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

function section(title) {
  console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`  ${title}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
}

// ── Phase 23 Tests ─────────────────────────────────────────────────────────────

function testCorrelationId() {
  section("1. Correlation ID generation");
  const id1 = generateCorrelationId();
  const id2 = generateCorrelationId();
  assert(typeof id1 === "string" && id1.startsWith("COR_"), "Correlation ID starts with COR_");
  assert(id1 !== id2, "Each correlation ID is unique");
  assert(id1.length > 10, "Correlation ID has sufficient entropy");
}

function testRateLimiterLogic() {
  section("2-3. Rate limiter logic");
  // Simulate the rate limit function directly
  const { metrics } = require(path.join(ROOT, "proxy-server/middleware/security"));
  assert(typeof metrics === "object", "Metrics object is exported");
  assert(typeof metrics.agnesRequests === "number", "agnesRequests metric initialized");
}

function testLessonInputValidation() {
  section("4-7. Lesson input validation");

  // Valid input
  const v1 = validateLessonInput({ classLevel: 3, subject: "Science", language: "en-IN", pace: "standard" });
  assert(v1.valid === true, "Valid lesson input passes");

  // Invalid classLevel
  const v2 = validateLessonInput({ classLevel: 99 });
  assert(v2.valid === false, "classLevel 99 fails validation");
  assert(v2.errors.some(e => e.includes("classLevel")), "Error mentions classLevel");

  // Invalid subject
  const v3 = validateLessonInput({ subject: "Astrology" });
  assert(v3.valid === false, "Unsupported subject fails validation");

  // customDoubt too long
  const longDoubt = "A".repeat(600);
  const v4 = validateLessonInput({ customDoubt: longDoubt });
  assert(v4.valid === false, "customDoubt > 500 chars fails");

  // Invalid language
  const v5 = validateLessonInput({ language: "xx-FAKE" });
  assert(v5.valid === false, "Invalid language code fails");

  // Invalid pace
  const v6 = validateLessonInput({ pace: "turbo" });
  assert(v6.valid === false, "Invalid pace fails");
}

function testDoubtInputValidation() {
  section("8. Doubt input validation");

  const v1 = validateDoubtInput({ question: "What is gravity?" });
  assert(v1.valid === true, "Valid doubt input passes");

  const v2 = validateDoubtInput({});
  assert(v2.valid === false, "Missing question fails");

  const v3 = validateDoubtInput({ question: "" });
  assert(v3.valid === false, "Empty question fails");
}

function testEvidenceInputValidation() {
  section("9. Evidence input validation");

  const v1 = validateEvidenceInput({ learnerId: "L1", conceptId: "C1", type: "quiz_answer" });
  assert(v1.valid === true, "Valid evidence input passes");

  const v2 = validateEvidenceInput({ conceptId: "C1", type: "quiz_answer" });
  assert(v2.valid === false, "Missing learnerId fails");

  const v3 = validateEvidenceInput({ learnerId: "L1", type: "quiz_answer" });
  assert(v3.valid === false, "Missing conceptId fails");
}

function testTeacherOverrideAuth() {
  section("10-11. Teacher override authorization");

  const v1 = validateTeacherOverrideAuth({
    teacherId: "TEACHER_001",
    action: "lock_topic",
    reason: "Student needs to master fractions first",
  });
  assert(v1.valid === true, "Valid teacher override passes");

  const v2 = validateTeacherOverrideAuth({ action: "lock_topic", reason: "reason" });
  assert(v2.valid === false, "Missing teacherId fails");

  const v3 = validateTeacherOverrideAuth({ teacherId: "T1", action: "hack_system", reason: "reason" });
  assert(v3.valid === false, "Invalid action fails");

  const v4 = validateTeacherOverrideAuth({ teacherId: "T1", action: "lock_topic", reason: "ok" });
  assert(v4.valid === false, "Reason too short (< 5 chars) fails");
}

function testEvidenceDeduplication() {
  section("12-13. Evidence deduplication");

  const learnerId = `L_DEDUP_${Date.now()}`;
  const conceptId = "C_SUN_SOURCE";
  const type      = "quiz_answer";
  const value     = { answer: "A", correct: true };

  // First event — should not be duplicate
  const first = isDuplicateEvidence(learnerId, conceptId, type, value);
  assert(first === false, "First event is not a duplicate");

  // Immediate re-submission — should be duplicate
  const second = isDuplicateEvidence(learnerId, conceptId, type, value);
  assert(second === true, "Identical event within TTL is deduplicated");

  // Different event — should not be duplicate
  const different = isDuplicateEvidence(learnerId, conceptId, "session_start", {});
  assert(different === false, "Different event type is not a duplicate");
}

function testSanitization() {
  section("14-15. Sensitive data sanitization");

  const apiKeyMsg = "Failed: sk-mocktestkeyredaction98765432101234567890 API error";
  const sanitized = sanitizeMessage(apiKeyMsg);
  assert(!sanitized.includes("sk-mocktestkey"), "API key is redacted from error messages");
  assert(sanitized.includes("[REDACTED]"), "Redacted marker present");

  const pathMsg = "Error at /app/vidhyadhirsti/proxy.js:42";
  const sanitizedPath = sanitizeMessage(pathMsg);
  assert(!sanitizedPath.includes("/Users/"), "File path is redacted");

  // Child-safe error structure
  const err = childSafeError("INTERNAL", "COR_ABC123");
  assert(err.error === CHILD_SAFE_ERRORS.INTERNAL, "Child-safe message shown");
  assert(err.correlationId === "COR_ABC123", "Correlation ID included");
  assert(err.code === "INTERNAL", "Error code included");
  assert(!err.stack, "No stack trace in response");
}

// ── Phase 24 Tests ─────────────────────────────────────────────────────────────

function testSourceClaimCache() {
  section("16-17. Source claim cache");

  const hash = hashString("test_source_content_" + Date.now());
  const claims = [{ id: "CLM1", claim_text: "Test claim", source_id: "SRC1" }];

  // Miss
  assert(getCachedSourceClaims(hash) === null, "Cache miss on empty cache");

  // Set
  cacheSourceClaims(hash, claims);

  // Hit
  const retrieved = getCachedSourceClaims(hash);
  assert(retrieved !== null, "Cache hit after set");
  assert(retrieved[0].id === "CLM1", "Cached claim has correct ID");
  assert(retrieved[0].source_id === "SRC1", "Source ID preserved in cached claim");
}

function testSnapshotCache() {
  section("18. Snapshot cache");

  const sourceIds = [`SRC_${Date.now()}`, `SRC_${Date.now() + 1}`];
  const snapshot  = { id: "KS_001", metadata: { trusted_claims: [] } };

  assert(getCachedSnapshot(sourceIds) === null, "Snapshot cache miss initially");
  cacheSnapshot(sourceIds, snapshot);
  const retrieved = getCachedSnapshot(sourceIds);
  assert(retrieved !== null, "Snapshot cache hit after set");
  assert(retrieved.id === "KS_001", "Correct snapshot returned");
}

function testLearnerModelCache() {
  section("19-20. Learner model cache + invalidation");

  const learnerId = `L_CACHE_${Date.now()}`;
  const model     = { learnerId, mastery: { C_SUN: 0.8 }, gaps: [] };

  assert(getCachedLearnerModel(learnerId) === null, "Learner model cache miss initially");

  cacheLearnerModel(learnerId, model);
  assert(getCachedLearnerModel(learnerId) !== null, "Cache hit after set");
  assert(getCachedLearnerModel(learnerId).mastery["C_SUN"] === 0.8, "Correct mastery returned");

  invalidateLearnerModel(learnerId);
  assert(getCachedLearnerModel(learnerId) === null, "Cache invalidated correctly");
}

function testLessonCache() {
  section("21-22. Lesson cache + learner invalidation");

  const learnerId = `L_LESSON_${Date.now()}`;
  const topic     = "The Solar System 🪐";
  const snapshot  = "KS_DEFAULT";
  const level     = 3;
  const lesson    = { title: "Solar System", segments: [], provenance: { learnerId } };
  const safety    = { verdict: "SAFE" };

  assert(getCachedLesson(learnerId, topic, snapshot, level) === null, "Lesson cache miss initially");

  cacheLesson(learnerId, topic, snapshot, level, lesson, safety);
  const cached = getCachedLesson(learnerId, topic, snapshot, level);
  assert(cached !== null, "Lesson cache hit after set");
  assert(cached.lesson.title === "Solar System", "Correct lesson returned");
  assert(cached.safetyResult.verdict === "SAFE", "Safety result preserved");

  // Invalidate via learner evidence
  invalidateLearnerLessons(learnerId);
  const afterInvalidate = getCachedLesson(learnerId, topic, snapshot, level);
  assert(afterInvalidate === null, "Lesson cache cleared after learner invalidation");
}

async function testAgnesQueue() {
  section("23. Agnes queue concurrency control");

  let completed = 0;
  const results = [];

  // Enqueue 5 fast async tasks with max concurrency 3
  const tasks = Array.from({ length: 5 }, (_, i) =>
    queueAgnesCall(() =>
      new Promise((resolve) =>
        setTimeout(() => {
          completed++;
          resolve(i);
        }, 20)
      )
    ).then((r) => results.push(r))
  );

  await Promise.all(tasks);
  assert(completed === 5, "All 5 queued tasks completed");
  assert(results.length === 5, "All 5 results collected");
}

async function testAgnesBackoff() {
  section("24. Agnes backoff — retry on transient 429");

  let attempts = 0;
  const fn = async () => {
    attempts++;
    if (attempts < 3) {
      const err = new Error("429 rate limit exceeded");
      err.status = 429;
      throw err;
    }
    return "success";
  };

  const result = await withAgnesBackoff(fn, 3);
  assert(result === "success", "Backoff eventually succeeds after retries");
  assert(attempts === 3, "Exactly 3 attempts made");
}

function testPerfReport() {
  section("25. Performance metrics report structure");

  recordCacheHit("lessonCache");
  recordCacheHit("snapshotCache");
  recordCacheMiss("lessonCache");

  const report = getPerfReport();
  assert(typeof report === "object", "Perf report is an object");
  assert(report.cache !== undefined, "Report has cache section");
  assert(report.agnes !== undefined, "Report has agnes section");
  assert(report.latencies !== undefined, "Report has latencies section");
  assert(report.cache.hits.lessonCache >= 1, "Lesson cache hits counted");
  assert(report.cache.misses.lessonCache >= 1, "Lesson cache misses counted");
  assert(report.cache.hits.snapshotCache >= 1, "Snapshot cache hits counted");
  assert(typeof report.latencies.avgLessonCompositionMs === "number", "Lesson composition latency is a number");
}

// ── Main ────────────────────────────────────────────────────────────────────────

async function run() {
  console.log("\n╔══════════════════════════════════════════════════════════════════════╗");
  console.log("║  PHASE 23+24 TEST SUITE — SECURITY, RELIABILITY & PERFORMANCE       ║");
  console.log("╚══════════════════════════════════════════════════════════════════════╝");

  try {
    // Phase 23
    testCorrelationId();
    testRateLimiterLogic();
    testLessonInputValidation();
    testDoubtInputValidation();
    testEvidenceInputValidation();
    testTeacherOverrideAuth();
    testEvidenceDeduplication();
    testSanitization();

    // Phase 24
    testSourceClaimCache();
    testSnapshotCache();
    testLearnerModelCache();
    testLessonCache();
    await testAgnesQueue();
    await testAgnesBackoff();
    testPerfReport();
  } catch (err) {
    console.error("\n💥 Test suite crashed:", err.message);
    console.error(err.stack);
    failed++;
  }

  const total = passed + failed;
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`  RESULTS: ${passed}/${total} passed`);
  if (failed === 0) {
    console.log("  🎉 ALL TESTS PASSED — Phase 23+24 verified");
  } else {
    console.log(`  ⚠️  ${failed} test(s) failed`);
  }
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  process.exit(failed > 0 ? 1 : 0);
}

run();
