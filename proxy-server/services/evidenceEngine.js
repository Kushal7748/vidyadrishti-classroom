/**
 * Evidence Engine Service (HR26-AI-01 Phase 06)
 *
 * Implements:
 * - Conversion of raw learning actions into structured, verified evidence events.
 * - Idempotent event generation to prevent network retry duplicates.
 * - Non-blocking event recording and async mastery synchronization.
 * - Deterministic evidence aggregation: accuracy, error streaks, doubt density, and trend analysis.
 */

const crypto = require("crypto");
const { evidenceRepo } = require("../db");
const { validateEvidenceEvent } = require("../schemas");
const { learnerModelService } = require("./learnerModel");
const { curriculumGraph } = require("./conceptGraph");

class EvidenceEngine {
  /**
   * Ingest and record an evidence event
   */
  async recordEvent(params = {}) {
    const {
      id = null,
      learnerId,
      conceptId = "C_SOLAR_01",
      type,
      eventType,
      value = {},
      metadata = {},
      createdAt = new Date().toISOString(),
    } = params;

    // Accept eventType as an alias for type (Phase 16 lifecycle hooks use camelCase)
    const resolvedType = type || eventType || "quiz_answer";

    if (!learnerId) {
      throw new Error("learnerId is required for evidence recording");
    }

    // Idempotent event ID if not explicitly provided
    const eventId =
      id ||
      `EV_${crypto
        .createHash("md5")
        .update(`${learnerId}_${conceptId}_${resolvedType}_${JSON.stringify(value)}_${createdAt.slice(0, 16)}`)
        .digest("hex")
        .slice(0, 12)}`;

    const eventRecord = {
      id: eventId,
      learner_id: learnerId,
      concept_id: conceptId,
      type: resolvedType,
      event_type: resolvedType, // alias for consumers expecting event_type
      value,
      details: value,     // alias for consumers expecting 'details'
      metadata,
      created_at: createdAt,
    };

    const validation = validateEvidenceEvent(eventRecord);
    if (!validation.valid) {
      throw new Error(`Invalid evidence event: ${validation.errors.join("; ")}`);
    }

    // 1. Persist to storage
    const saved = await evidenceRepo.record(eventRecord);

    // 2. Synchronize mastery update asynchronously if event reflects concept understanding
    if (resolvedType === "quiz_answer") {
      await learnerModelService.recordOutcome(learnerId, conceptId, {
        isCorrect: Boolean(value.correct),
        latencyMs: value.latencyMs || value.latency_ms || 0,
        misconception: metadata.misconception || null,
        skipEvidenceRecord: true,
      });
    } else if (resolvedType === "doubt_asked" || resolvedType === "doubt_raised" || resolvedType === "reexplanation_requested") {
      // Doubts indicate concept hesitation
      await learnerModelService.recordOutcome(learnerId, conceptId, {
        isCorrect: false,
        misconception: metadata.doubtText || "Student requested clarification",
        skipEvidenceRecord: true,
      });
    }

    return saved;
  }

  /**
   * Deterministic Aggregator: computes metrics from evidence history
   * Returns: { accuracy, errorStreak, doubtDensity, recentTrend, conceptMasteryEvidence, confidenceEvidence }
   */
  async aggregateMetrics(learnerId, conceptId = null) {
    const events = await evidenceRepo.getByLearner(learnerId, 100);

    const relevant = conceptId ? events.filter((e) => e.concept_id === conceptId) : events;

    let totalQuiz = 0;
    let correctQuiz = 0;
    let currentStreak = 0;
    let streakActive = true;
    let doubtsCount = 0;
    let reexplanationsCount = 0;
    const recentScores = [];

    // Events are in reverse chronological order
    for (let i = 0; i < relevant.length; i++) {
      const ev = relevant[i];

      if (ev.type === "quiz_answer") {
        totalQuiz++;
        const isRight = Boolean(ev.value && ev.value.correct);
        if (isRight) {
          correctQuiz++;
          streakActive = false;
        } else if (streakActive) {
          currentStreak++;
        }

        if (recentScores.length < 8) {
          recentScores.push(isRight ? 1 : 0);
        }
      } else if (ev.type === "doubt_asked") {
        doubtsCount++;
      } else if (ev.type === "reexplanation_requested") {
        reexplanationsCount++;
      }
    }

    const accuracy = totalQuiz > 0 ? +(correctQuiz / totalQuiz).toFixed(2) : 1.0;
    const doubtDensity = +(doubtsCount / Math.max(1, totalQuiz + doubtsCount)).toFixed(2);

    // Recent trend analysis (slope of last 6 scores)
    let recentTrend = "stable";
    if (recentScores.length >= 4) {
      const recentHalf = recentScores.slice(0, 2);
      const olderHalf = recentScores.slice(2, 4);
      const recentAvg = recentHalf.reduce((a, b) => a + b, 0) / recentHalf.length;
      const olderAvg = olderHalf.reduce((a, b) => a + b, 0) / olderHalf.length;

      if (recentAvg > olderAvg) recentTrend = "improving";
      else if (recentAvg < olderAvg) recentTrend = "declining";
    }

    // Concept mastery evidence: weighted blend of accuracy and recent performance
    const conceptMasteryEvidence = +(accuracy * 0.7 + (recentScores[0] === 1 ? 0.3 : 0.0)).toFixed(2);

    // Confidence evidence: diminishes with high doubt density or error streaks
    const confidenceEvidence = +Math.max(
      0.1,
      Math.min(1.0, 1.0 - doubtDensity * 0.5 - currentStreak * 0.2)
    ).toFixed(2);

    return {
      learnerId,
      conceptId,
      totalEvents: relevant.length,
      eventsCount: relevant.length,   // alias expected by Phase 16 tests
      accuracy,
      errorStreak: currentStreak,
      doubtsCount,
      reexplanationsCount,
      doubtDensity,
      recentTrend,
      conceptMasteryEvidence,
      confidenceEvidence,
    };
  }
}

const evidenceEngine = new EvidenceEngine();

module.exports = {
  EvidenceEngine,
  evidenceEngine,
};
