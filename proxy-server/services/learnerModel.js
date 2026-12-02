/**
 * Learner Profile & Model Service (HR26-AI-01 Phase 04)
 *
 * Implements deterministic learner modeling:
 * - Aggregates profile, explicit preferences, concept mastery, and evidence history.
 * - Computes completed concepts, weak prerequisites, misconceptions, and confidence.
 * - Applies deterministic mastery updates (AI is NEVER allowed to overwrite mastery directly).
 * - Bridges dashboard student names to persistent learner records.
 */

const { learnerRepo, conceptRepo, evidenceRepo } = require("../db");
const { validateLearner, validateLearnerPreference } = require("../schemas");

class LearnerModelService {
  /**
   * Create or resolve existing learner from session/dashboard
   */
  async createOrResolveLearner(params = {}) {
    const {
      id = null,
      name = "Aarav",
      grade = 3,
      language = "en-IN",
      preferences = {},
    } = params;

    // Use deterministic ID based on sanitized name and grade if id not provided
    const learnerId = id || `L_${name.toLowerCase().replace(/[^a-z0-9]/g, "_")}_G${grade}`;

    let learner = await learnerRepo.getLearner(learnerId);
    if (!learner) {
      const newLearner = {
        id: learnerId,
        name,
        grade: parseInt(grade, 10) || 3,
        language,
      };

      const validation = validateLearner(newLearner);
      if (!validation.valid) {
        throw new Error(`Invalid learner data: ${validation.errors.join(", ")}`);
      }

      learner = await learnerRepo.createLearner(newLearner);
    }

    // Persist default or provided preferences
    let currentPrefs = await learnerRepo.getPreference(learnerId);
    if (!currentPrefs) {
      const defaultPrefs = {
        learner_id: learnerId,
        preferred_modes: preferences.preferred_modes || ["visual", "step_by_step"],
        pace: preferences.pace || "standard",
        voice_enabled: preferences.voice_enabled !== undefined ? preferences.voice_enabled : true,
      };

      const prefValidation = validateLearnerPreference(defaultPrefs);
      if (prefValidation.valid) {
        currentPrefs = await learnerRepo.upsertPreference(defaultPrefs);
      }
    }

    return {
      learner,
      preferences: currentPrefs,
    };
  }

  /**
   * Get complete aggregated learner model
   */
  async getLearnerModel(learnerId) {
    const learner = await learnerRepo.getLearner(learnerId);
    if (!learner) return null;

    const preferences = (await learnerRepo.getPreference(learnerId)) || {
      learner_id: learnerId,
      preferred_modes: ["visual", "step_by_step"],
      pace: "standard",
      voice_enabled: true,
    };

    const conceptStates = await learnerRepo.getAllConceptStates(learnerId);
    const recentEvidence = await evidenceRepo.getByLearner(learnerId, 30);

    const completedConcepts = [];
    const weakPrerequisites = [];
    const conceptMastery = {};
    let totalAttempts = 0;
    let totalCorrect = 0;

    for (const cs of conceptStates) {
      conceptMastery[cs.concept_id] = {
        mastery: parseFloat(cs.mastery),
        confidence: parseFloat(cs.confidence),
        attempts: cs.attempts,
        correct: cs.correct,
        errors: cs.errors,
        wrongStreak: cs.wrong_streak,
        lastSeen: cs.last_seen,
      };

      totalAttempts += cs.attempts || 0;
      totalCorrect += cs.correct || 0;

      if (cs.mastery >= 0.8) {
        completedConcepts.push(cs.concept_id);
      } else if (cs.mastery < 0.6 && cs.wrong_streak > 0) {
        weakPrerequisites.push(cs.concept_id);
      }
    }

    // Analyze common misconceptions from evidence metadata
    const misconceptions = [];
    for (const ev of recentEvidence) {
      if (ev.metadata && ev.metadata.misconception) {
        if (!misconceptions.includes(ev.metadata.misconception)) {
          misconceptions.push(ev.metadata.misconception);
        }
      }
    }

    const accuracyRate = totalAttempts > 0 ? +(totalCorrect / totalAttempts).toFixed(2) : 1.0;

    return {
      learnerId: learner.id,
      name: learner.name,
      grade: learner.grade,
      language: learner.language,
      preferences: {
        preferredModes: preferences.preferred_modes,
        pace: preferences.pace,
        voiceEnabled: preferences.voice_enabled,
      },
      conceptMastery,
      completedConcepts,
      weakPrerequisites,
      misconceptions,
      historicalPerformance: {
        totalAttempts,
        totalCorrect,
        accuracyRate,
        evidenceCount: recentEvidence.length,
      },
      modelVersion: `LM_${learner.id}_${Date.now()}`,
      updatedAt: learner.updated_at,
    };
  }

  /**
   * Deterministically updates concept mastery based on verified evidence
   * Rule 8: AI PROPOSES, CODE VALIDATES. Model never writes mastery directly.
   */
  async recordOutcome(learnerId, conceptId, outcome = {}) {
    const { isCorrect = false, latencyMs = 0, misconception = null } = outcome;

    let currentState = await learnerRepo.getConceptState(learnerId, conceptId);
    if (!currentState) {
      currentState = {
        learner_id: learnerId,
        concept_id: conceptId,
        mastery: 0.5,
        confidence: 0.5,
        attempts: 0,
        correct: 0,
        errors: 0,
        wrong_streak: 0,
      };
    }

    const attempts = (currentState.attempts || 0) + 1;
    let correct = currentState.correct || 0;
    let errors = currentState.errors || 0;
    let wrongStreak = currentState.wrong_streak || 0;
    let currentMastery = parseFloat(currentState.mastery || 0.5);
    let currentConfidence = parseFloat(currentState.confidence || 0.5);

    if (isCorrect) {
      correct += 1;
      wrongStreak = 0;
      // Exponential learning gain: increases mastery with diminishing returns
      currentMastery = Math.min(1.0, currentMastery + 0.15 * (1.0 - currentMastery));
      currentConfidence = Math.min(1.0, currentConfidence + 0.1);
    } else {
      errors += 1;
      wrongStreak += 1;
      // Penalty scaled by current mastery
      currentMastery = Math.max(0.0, currentMastery - 0.2 * currentMastery);
      currentConfidence = Math.max(0.1, currentConfidence - 0.15);
    }

    // Save updated concept state
    const updatedState = await learnerRepo.upsertConceptState({
      learner_id: learnerId,
      concept_id: conceptId,
      mastery: +currentMastery.toFixed(2),
      confidence: +currentConfidence.toFixed(2),
      attempts,
      correct,
      errors,
      wrong_streak: wrongStreak,
    });

    // Record evidence event if not already handled by caller
    if (!outcome.skipEvidenceRecord) {
      await evidenceRepo.record({
        id: `EV_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        learner_id: learnerId,
        concept_id: conceptId,
        type: "quiz_answer",
        value: { correct: isCorrect, latencyMs },
        metadata: misconception ? { misconception } : {},
      });
    }

    return updatedState;
  }

  /**
   * Recalculates exact deterministic concept mastery from full evidence history.
   * Produces 100% reproducible concept state.
   */
  async recalculateMasteryFromEvidence(learnerId, conceptId) {
    const events = await evidenceRepo.getByLearner(learnerId, 200);
    const conceptEvents = events.filter((e) => e.concept_id === conceptId);
    const computed = masteryAggregator.computeConceptState(conceptEvents);

    const saved = await learnerRepo.upsertConceptState({
      learner_id: learnerId,
      concept_id: conceptId,
      mastery: computed.mastery,
      confidence: computed.confidence,
      attempts: computed.attempts,
      correct: computed.correct,
      errors: computed.errors,
      wrong_streak: computed.wrong_streak,
    });

    return { ...saved, evidence_count: computed.evidence_count };
  }
}

const { masteryAggregator } = require("./masteryAggregator");

const learnerModelService = new LearnerModelService();

module.exports = {
  LearnerModelService,
  learnerModelService,
};
