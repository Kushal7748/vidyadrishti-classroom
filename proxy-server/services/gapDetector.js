/**
 * Current Gap Detector (HR26-AI-01 Phase 08)
 * Aligned with Master Spec Section 10 & 27, and PS-1 Objective 1.
 *
 * Answers: "What is weak right now?"
 * Implements deterministic rules:
 * - Current mastery (< 0.50 or < 0.60 with errors)
 * - Wrong streaks (>= 2)
 * - Prerequisite states (weak upstream dependencies even if current concept is started)
 * - Repeated misconceptions (same misconception >= 2)
 * - Confidence gaps (overconfidence or hesitation/fragile confidence)
 *
 * CRITICAL RULE: "Do not show a gap unless supported by real evidence or explicit seeded demo data."
 * AI is NEVER allowed to hallucinate gaps.
 */

const { curriculumGraph } = require("./conceptGraph");
const { evidenceRepo, learnerRepo } = require("../db");

class GapDetector {
  constructor(graph = curriculumGraph) {
    this.graph = graph;
  }

  /**
   * Deterministically detect gaps for a learner.
   * Can accept either learnerId (fetches from repositories) or preloaded model + evidence for unit tests.
   */
  async detectGaps(learnerId, options = {}) {
    let learnerModel = options.learnerModel || null;
    let evidenceList = options.evidenceList || null;

    if (!learnerModel) {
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
          lastSeen: cs.last_seen,
        };
      }

      learnerModel = {
        learnerId,
        conceptMastery,
      };
    }

    if (!evidenceList) {
      evidenceList = await evidenceRepo.getByLearner(learnerId, 100);
    }

    return this.evaluate(learnerModel, evidenceList);
  }

  /**
   * Pure deterministic evaluation function
   */
  evaluate(learnerModel, evidenceList = []) {
    const conceptMastery = learnerModel.conceptMastery || {};
    const learnerId = learnerModel.learnerId || "unknown";

    // Index evidence by concept
    const evidenceByConcept = new Map();
    for (const ev of evidenceList) {
      const cid = ev.concept_id || ev.conceptId;
      if (!cid) continue;
      if (!evidenceByConcept.has(cid)) {
        evidenceByConcept.set(cid, []);
      }
      evidenceByConcept.get(cid).push(ev);
    }

    const weakConcepts = [];
    const weakPrerequisites = [];
    const recurringMisconceptions = [];
    const confidenceGaps = [];

    // 1. EVALUATE CONCEPT WEAKNESSES
    for (const [conceptId, state] of Object.entries(conceptMastery)) {
      const relatedEv = evidenceByConcept.get(conceptId) || [];
      const errorEvidence = relatedEv.filter((e) => {
        const type = e.event_type || e.eventType;
        const details = e.details || {};
        const meta = e.metadata || {};
        return (
          (type === "quiz_answer" && details.is_correct === false) ||
          type === "doubt_raised" ||
          type === "reexplanation_requested" ||
          meta.outcome === "incorrect"
        );
      });

      const supportingEvidenceIds = errorEvidence.map((e) => e.id);

      // Require real evidence or recorded attempts/wrong_streak to trigger a gap
      const hasRealEvidence = supportingEvidenceIds.length > 0 || state.errors > 0 || state.wrongStreak > 0;
      if (!hasRealEvidence) {
        continue;
      }

      const mastery = state.mastery;
      const wrongStreak = state.wrongStreak || 0;
      const errors = state.errors || 0;

      const isWeak = mastery < 0.5 || wrongStreak >= 2 || (mastery < 0.65 && errors > 0);

      if (isWeak) {
        let severity = "LOW";
        const reasons = [];

        if (mastery < 0.4 || wrongStreak >= 3 || (mastery < 0.5 && errors >= 2)) {
          severity = "HIGH";
        } else if (mastery < 0.6 || wrongStreak >= 2) {
          severity = "MEDIUM";
        }

        if (mastery < 0.5) {
          reasons.push(`Mastery level (${(mastery * 100).toFixed(0)}%) is below standard mastery threshold (50%)`);
        }
        if (wrongStreak >= 2) {
          reasons.push(`Current consecutive error streak is ${wrongStreak}`);
        }
        if (errors > 0) {
          reasons.push(`Accumulated ${errors} error(s) during practice/quiz`);
        }

        const conceptNode = this.graph.getConcept(conceptId);
        const conceptName = conceptNode ? conceptNode.name : conceptId;

        weakConcepts.push({
          concept_id: conceptId,
          concept_name: conceptName,
          mastery: +mastery.toFixed(2),
          confidence: +(state.confidence || 0.5).toFixed(2),
          severity,
          reasons,
          supporting_evidence_ids: supportingEvidenceIds,
        });
      }
    }

    // 2. EVALUATE PREREQUISITE WEAKNESSES
    // Check all concepts the learner has touched or that are in the active curriculum
    const allEvaluatedConceptIds = new Set([
      ...Object.keys(conceptMastery),
      ...Array.from(evidenceByConcept.keys()),
    ]);

    for (const conceptId of allEvaluatedConceptIds) {
      const prereqs = this.graph.getAllPrerequisites(conceptId);
      for (const prereqNode of prereqs) {
        const pId = prereqNode.id;
        const pState = conceptMastery[pId];
        const pEvidence = evidenceByConcept.get(pId) || [];
        const pErrorEvIds = pEvidence
          .filter((e) => {
            const type = e.event_type || e.eventType;
            const details = e.details || {};
            return (
              (type === "quiz_answer" && details.is_correct === false) ||
              type === "doubt_raised" ||
              type === "reexplanation_requested"
            );
          })
          .map((e) => e.id);

        const pMastery = pState ? pState.mastery : 0;
        const hasWeakness = pMastery < 0.60 || (pState && pState.wrongStreak >= 2);

        // Gap must be supported by evidence or recorded low mastery state
        if (hasWeakness && (pErrorEvIds.length > 0 || (pState && (pState.errors > 0 || pState.attempts > 0)))) {
          let severity = pMastery < 0.4 ? "HIGH" : "MEDIUM";
          const conceptNode = this.graph.getConcept(conceptId);
          const conceptName = conceptNode ? conceptNode.name : conceptId;

          // Avoid duplicate prerequisite gap entries for same pair
          const alreadyAdded = weakPrerequisites.some(
            (wp) => wp.target_concept_id === conceptId && wp.prerequisite_concept_id === pId
          );

          if (!alreadyAdded) {
            weakPrerequisites.push({
              target_concept_id: conceptId,
              target_concept_name: conceptName,
              prerequisite_concept_id: pId,
              prerequisite_name: prereqNode.name,
              prerequisite_mastery: +pMastery.toFixed(2),
              severity,
              reasons: [
                `Upstream prerequisite "${prereqNode.name}" has insufficient mastery (${(pMastery * 100).toFixed(0)}% < 60%)`,
                pState && pState.wrongStreak >= 2 ? `Prerequisite has an active error streak of ${pState.wrongStreak}` : null,
              ].filter(Boolean),
              supporting_evidence_ids: pErrorEvIds,
            });
          }
        }
      }
    }

    // 3. EVALUATE RECURRING MISCONCEPTIONS
    const misconceptionMap = new Map(); // key: `${concept_id}::${misconception}` -> { concept_id, misconception, ids: [] }

    for (const ev of evidenceList) {
      const details = ev.details || {};
      const meta = ev.metadata || {};
      const cid = ev.concept_id || ev.conceptId;
      const misconception =
        details.misconception ||
        details.misconception_tag ||
        meta.misconception ||
        meta.misconception_tag;

      if (misconception && cid) {
        const key = `${cid}::${misconception.trim().toLowerCase()}`;
        if (!misconceptionMap.has(key)) {
          misconceptionMap.set(key, {
            concept_id: cid,
            misconception: misconception.trim(),
            evidence_ids: [],
          });
        }
        misconceptionMap.get(key).evidence_ids.push(ev.id);
      }
    }

    for (const item of misconceptionMap.values()) {
      if (item.evidence_ids.length >= 2) {
        const conceptNode = this.graph.getConcept(item.concept_id);
        recurringMisconceptions.push({
          concept_id: item.concept_id,
          concept_name: conceptNode ? conceptNode.name : item.concept_id,
          misconception: item.misconception,
          occurrences: item.evidence_ids.length,
          severity: item.evidence_ids.length >= 3 ? "HIGH" : "MEDIUM",
          reasons: [
            `Identical misconception observed across ${item.evidence_ids.length} separate assessments/doubts`,
          ],
          supporting_evidence_ids: item.evidence_ids,
        });
      }
    }

    // 4. EVALUATE CONFIDENCE GAPS
    for (const [conceptId, state] of Object.entries(conceptMastery)) {
      const mastery = state.mastery;
      const confidence = state.confidence;
      const relatedEv = evidenceByConcept.get(conceptId) || [];
      const evIds = relatedEv.map((e) => e.id);

      if (evIds.length === 0 && state.attempts === 0) continue;

      // Scenario A: Overconfidence (High confidence with low mastery)
      if (confidence >= 0.75 && mastery < 0.5) {
        confidenceGaps.push({
          concept_id: conceptId,
          type: "overconfidence",
          mastery: +mastery.toFixed(2),
          confidence: +confidence.toFixed(2),
          severity: "HIGH",
          reasons: [
            `High confidence (${(confidence * 100).toFixed(0)}%) conflicts with failing mastery (${(mastery * 100).toFixed(0)}%). High risk of uncorrected errors.`,
          ],
          supporting_evidence_ids: evIds,
        });
      }
      // Scenario B: Fragile Understanding / Hesitation (Passing mastery but very low confidence or high doubts)
      else if (mastery >= 0.65 && confidence < 0.45) {
        const doubtCount = relatedEv.filter((e) => (e.event_type || e.eventType) === "doubt_raised").length;
        confidenceGaps.push({
          concept_id: conceptId,
          type: "fragile_confidence",
          mastery: +mastery.toFixed(2),
          confidence: +confidence.toFixed(2),
          severity: "MEDIUM",
          reasons: [
            `Sufficient score (${(mastery * 100).toFixed(0)}%) accompanied by low self-reported confidence (${(confidence * 100).toFixed(0)}%) and ${doubtCount} doubt events.`,
          ],
          supporting_evidence_ids: evIds,
        });
      }
    }

    // Determine highest overall severity
    const allSeverities = [
      ...weakConcepts.map((w) => w.severity),
      ...weakPrerequisites.map((w) => w.severity),
      ...recurringMisconceptions.map((w) => w.severity),
      ...confidenceGaps.map((w) => w.severity),
    ];

    let highestSeverity = "NONE";
    if (allSeverities.includes("HIGH")) highestSeverity = "HIGH";
    else if (allSeverities.includes("MEDIUM")) highestSeverity = "MEDIUM";
    else if (allSeverities.includes("LOW")) highestSeverity = "LOW";

    const totalGaps =
      weakConcepts.length +
      weakPrerequisites.length +
      recurringMisconceptions.length +
      confidenceGaps.length;

    return {
      learner_id: learnerId,
      evaluated_at: new Date().toISOString(),
      total_gaps: totalGaps,
      highest_severity: highestSeverity,
      weak_concepts: weakConcepts,
      weak_prerequisites: weakPrerequisites,
      recurring_misconceptions: recurringMisconceptions,
      confidence_gaps: confidenceGaps,
    };
  }
}

const gapDetector = new GapDetector();

module.exports = {
  GapDetector,
  gapDetector,
};
