/**
 * Future Learning Gap Predictor (HR26-AI-01 Phase 09)
 * Aligned with Master Spec Section 11 & 27, and PS-1 Objective 2.
 *
 * Implements transparent deterministic risk function:
 * future_risk =
 *     0.40 * prerequisite_risk
 *   + 0.25 * (1 - target_mastery)
 *   + 0.15 * error_trend
 *   + 0.10 * doubt_density
 *   + 0.10 * low_confidence
 *
 * Risk Bands:
 *   >= 0.80 -> 'critical'
 *   0.65 - 0.79 -> 'high'
 *   0.40 - 0.64 -> 'moderate'
 *   < 0.40 -> 'low'
 *
 * Actions:
 *   - 'insert_prerequisite' (prerequisite failure driver)
 *   - 'visual_scaffold' (high conceptual difficulty)
 *   - 'peer_modeling' (high doubt density / isolation)
 *   - 'slow_pace' (moderate pace friction)
 *   - 'none' (low risk)
 *
 * Outputs conform to PredictionSchema and are persisted to db/Supabase.
 */

const { curriculumGraph } = require("./conceptGraph");
const { predictionRepo, learnerRepo, evidenceRepo } = require("../db");
const { validatePrediction } = require("../schemas");

class FutureGapPredictor {
  constructor(graph = curriculumGraph) {
    this.graph = graph;
  }

  /**
   * Calculate future risk for a target concept
   */
  evaluateRisk({
    targetConceptId,
    learnerId = "unknown",
    conceptMastery = {},
    recentEvidence = [],
  }) {
    const targetNode = this.graph.getConcept(targetConceptId);
    if (!targetNode) {
      throw new Error(`Target concept ${targetConceptId} does not exist in curriculum graph`);
    }

    const prereqNodes = this.graph.getAllPrerequisites(targetConceptId);
    const prerequisiteChain = prereqNodes.map((n) => n.id);

    // 1. Prerequisite Risk
    let maxPrereqFailure = 0;
    const failingPrereqIds = [];
    const prereqDrivers = [];

    for (const pNode of prereqNodes) {
      const pState = conceptMastery[pNode.id];
      const pMastery = pState !== undefined ? pState.mastery : 0.5; // default 0.5 if unattempted
      const pFailure = 1 - pMastery;

      if (pFailure > maxPrereqFailure) {
        maxPrereqFailure = pFailure;
      }

      if (pState !== undefined && pMastery < 0.60) {
        failingPrereqIds.push(pNode.id);
        prereqDrivers.push(`weak prerequisite ${pNode.name} (${(pMastery * 100).toFixed(0)}% mastery)`);
      }
    }
    const prerequisiteRisk = prereqNodes.length > 0 ? maxPrereqFailure : 0;

    // 2. Target Concept Mastery (if already attempted or pre-assessed)
    const targetState = conceptMastery[targetConceptId];
    let targetMasteryRisk = 0;
    if (targetState !== undefined && targetState.mastery !== undefined) {
      targetMasteryRisk = 1 - targetState.mastery;
    } else {
      // If unattempted, target mastery risk mirrors prerequisite risk
      targetMasteryRisk = prerequisiteRisk;
    }

    // 3. Error Trend (from recent evidence)
    let recentErrorCount = 0;
    const recentWindow = recentEvidence.slice(-8);
    for (const ev of recentWindow) {
      const type = ev.event_type || ev.eventType;
      const details = ev.details || {};
      const meta = ev.metadata || {};
      if (
        (type === "quiz_answer" && details.is_correct === false) ||
        meta.outcome === "incorrect"
      ) {
        recentErrorCount++;
      }
    }
    const errorTrend = recentWindow.length > 0 ? Math.min(1.0, recentErrorCount / Math.min(recentWindow.length, 4)) : 0;

    // 4. Doubt Density (frequency of doubts in recent history)
    let doubtCount = 0;
    for (const ev of recentWindow) {
      const type = ev.event_type || ev.eventType;
      if (type === "doubt_raised" || type === "reexplanation_requested") {
        doubtCount++;
      }
    }
    const doubtDensity = Math.min(1.0, doubtCount / 3);

    // 5. Low Confidence (inherits minimum prerequisite confidence if unattempted)
    let minPrereqConfidence = 1.0;
    for (const pNode of prereqNodes) {
      const pState = conceptMastery[pNode.id];
      if (pState && pState.confidence !== undefined) {
        if (pState.confidence < minPrereqConfidence) {
          minPrereqConfidence = pState.confidence;
        }
      }
    }

    const effectiveConfidence =
      targetState && targetState.confidence !== undefined
        ? targetState.confidence
        : prereqNodes.length > 0 && minPrereqConfidence < 1.0
        ? minPrereqConfidence
        : 0.6;
    const lowConfidence = Math.max(0, 1 - effectiveConfidence);

    // DETERMINISTIC RISK FORMULA
    const rawRisk =
      0.40 * prerequisiteRisk +
      0.25 * targetMasteryRisk +
      0.15 * errorTrend +
      0.10 * doubtDensity +
      0.10 * lowConfidence;

    const failureProbability = +Math.max(0, Math.min(1.0, rawRisk)).toFixed(3);

    // RISK BAND ASSIGNMENT
    let predictedRisk = "low";
    if (failureProbability >= 0.75) {
      predictedRisk = "critical";
    } else if (failureProbability >= 0.60) {
      predictedRisk = "high";
    } else if (failureProbability >= 0.35) {
      predictedRisk = "moderate";
    } else {
      predictedRisk = "low";
    }

    // RECOMMENDED INTERVENTION
    let recommendedAction = "none";
    if (failingPrereqIds.length > 0 && prerequisiteRisk >= 0.4) {
      recommendedAction = "insert_prerequisite";
    } else if (predictedRisk === "high" || predictedRisk === "critical") {
      recommendedAction = "visual_scaffold";
    } else if (doubtDensity >= 0.5) {
      recommendedAction = "peer_modeling";
    } else if (predictedRisk === "moderate") {
      recommendedAction = "slow_pace";
    } else {
      recommendedAction = "none";
    }

    // RATIONALE COMPOSITION
    const drivers = [];
    if (prereqDrivers.length > 0) drivers.push(...prereqDrivers);
    if (targetState && targetState.wrongStreak >= 2) drivers.push(`active error streak (${targetState.wrongStreak})`);
    if (errorTrend >= 0.5) drivers.push("rising error trend in recent assessments");
    if (doubtDensity >= 0.5) drivers.push("elevated doubt density");
    if (lowConfidence >= 0.5) drivers.push("low learner confidence");

    const rationaleText =
      drivers.length > 0
        ? `Future difficulty predicted for "${targetNode.name}" due to: ${drivers.join("; ")}.`
        : `Learner demonstrates stable mastery and prerequisite readiness for "${targetNode.name}".`;

    const supportingEvidenceIds = recentEvidence
      .filter((ev) => {
        const cid = ev.concept_id || ev.conceptId;
        return cid === targetConceptId || failingPrereqIds.includes(cid);
      })
      .map((e) => e.id)
      .slice(0, 10);

    const prediction = {
      id: `PRED_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      learner_id: learnerId,
      concept_id: targetConceptId,
      predicted_risk: predictedRisk,
      failure_probability: failureProbability,
      prerequisite_gap_concept_ids: failingPrereqIds,
      rationale: rationaleText,
      recommended_action: recommendedAction,
      created_at: new Date().toISOString(),
      // Additional metadata for deep inspection
      metadata: {
        concept_name: targetNode.name,
        prerequisite_chain: prerequisiteChain,
        drivers,
        supporting_evidence_ids: supportingEvidenceIds,
        metrics: {
          prerequisite_risk: +prerequisiteRisk.toFixed(2),
          target_mastery_risk: +targetMasteryRisk.toFixed(2),
          error_trend: +errorTrend.toFixed(2),
          doubt_density: +doubtDensity.toFixed(2),
          low_confidence: +lowConfidence.toFixed(2),
        },
      },
    };

    // Schema Validation
    const validation = validatePrediction(prediction);
    if (!validation.valid) {
      throw new Error(`Prediction failed schema validation: ${validation.errors.join(", ")}`);
    }

    return prediction;
  }

  /**
   * Predict future gaps for a learner across upcoming curriculum concepts and persist to DB
   */
  async predictAndPersist(learnerId, targetConceptId = null) {
    const learner = await learnerRepo.getLearner(learnerId);
    if (!learner) {
      throw new Error(`Learner not found: ${learnerId}`);
    }

    const conceptStates = await learnerRepo.getAllConceptStates(learnerId);
    const conceptMastery = {};
    for (const cs of conceptStates) {
      conceptMastery[cs.concept_id] = {
        mastery: parseFloat(cs.mastery),
        confidence: parseFloat(cs.confidence),
        attempts: cs.attempts || 0,
        correct: cs.correct || 0,
        errors: cs.errors || 0,
        wrongStreak: cs.wrong_streak || 0,
      };
    }

    const recentEvidence = await evidenceRepo.getByLearner(learnerId, 50);

    // If specific target concept provided, evaluate that concept
    if (targetConceptId) {
      const pred = this.evaluateRisk({
        targetConceptId,
        learnerId,
        conceptMastery,
        recentEvidence,
      });
      return await predictionRepo.save(pred);
    }

    // Otherwise evaluate all concepts downstream from current or unmastered
    const allConcepts = Array.from(this.graph.nodes.values());
    const predictions = [];

    for (const concept of allConcepts) {
      // Only predict for concepts not yet fully mastered
      const state = conceptMastery[concept.id];
      if (!state || state.mastery < 0.85) {
        const pred = this.evaluateRisk({
          targetConceptId: concept.id,
          learnerId,
          conceptMastery,
          recentEvidence,
        });
        const saved = await predictionRepo.save(pred);
        predictions.push(saved);
      }
    }

    return predictions;
  }
}

const futureGapPredictor = new FutureGapPredictor();

module.exports = {
  FutureGapPredictor,
  futureGapPredictor,
};
