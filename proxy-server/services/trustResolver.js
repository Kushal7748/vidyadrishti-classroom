/**
 * Source Trust Resolver & Knowledge Snapshot Service (HR26-AI-01 Phase 13)
 * Aligned with Master Spec Section 13.5, 14, 15 & 27, and PS-1 Objective 3.
 *
 * Implements deterministic trust scoring:
 * trust_score =
 *     0.40 * educator_approved
 *   + 0.25 * authority
 *   + 0.15 * recency
 *   + 0.10 * specificity
 *   + 0.10 * agreement
 *
 * Enforces:
 * - Educator override authority ('locked_by_teacher')
 * - Authority-based resolution ('resolved_by_authority')
 * - Recency-based resolution ('resolved_by_recency')
 * - Insufficient confidence preservation ('unresolved' / 'review_required = true')
 * - Immutable Knowledge Snapshot creation for downstream lesson generation
 */

const { sourceRepo } = require("../db");
const { validateKnowledgeSnapshot } = require("../schemas");

class SourceTrustResolver {
  /**
   * Deterministically score trust for a source
   */
  calculateSourceTrust(source, totalSourcesInGroup = 1, agreementCount = 1) {
    if (!source) return 0;

    // 1. Educator Approved (0.40)
    let educatorScore = 0;
    if (source.educator_status === "approved") {
      educatorScore = 1.0;
    } else if (source.educator_status === "provisional" || source.educator_status === "pending_review") {
      educatorScore = 0.5;
    } else {
      educatorScore = 0.0;
    }

    // 2. Source Authority (0.25)
    const authorityScore = Math.max(0, Math.min(1.0, parseFloat(source.authority) || 0.5));

    // 3. Recency (0.15)
    let recencyScore = 0.5;
    if (source.version_date) {
      const yearMatch = source.version_date.match(/\b(19\d\d|20\d\d)\b/);
      if (yearMatch) {
        const year = parseInt(yearMatch[1], 10);
        if (year >= 2020) recencyScore = 1.0;
        else if (year >= 2006) recencyScore = 0.8; // Post-IAU Pluto definition
        else if (year >= 1995) recencyScore = 0.3;
        else recencyScore = 0.1;
      }
    }

    // 4. Specificity (0.10) - based on text detail/chunking
    const specificityScore = source.metadata && source.metadata.chunkCount > 1 ? 0.9 : 0.7;

    // 5. Independent Agreement (0.10)
    const agreementRatio = totalSourcesInGroup > 1 ? agreementCount / totalSourcesInGroup : 0.8;

    const finalTrust =
      0.40 * educatorScore +
      0.25 * authorityScore +
      0.15 * recencyScore +
      0.10 * specificityScore +
      0.10 * agreementRatio;

    return +finalTrust.toFixed(3);
  }

  /**
   * Resolve a conflict group deterministically
   */
  async resolveConflict(conflictGroup, sourcesMap = new Map(), overrides = {}) {
    const claims = conflictGroup.claims || [];
    const claimKey = conflictGroup.claim_key;

    // Check if educator explicitly overrode this conflict
    if (overrides[claimKey] || overrides[conflictGroup.id]) {
      const winnerSourceId = overrides[claimKey] || overrides[conflictGroup.id];
      const winningClaim = claims.find((c) => c.source_id === winnerSourceId);

      return {
        ...conflictGroup,
        status: "locked_by_teacher",
        decision_source_id: winnerSourceId,
        winning_claim: winningClaim || claims[0],
        reason: `Teacher manually locked decision to source "${winnerSourceId}".`,
        review_required: false,
      };
    }

    // Score each candidate claim's source
    const scoredCandidates = [];
    for (const claim of claims) {
      const src = sourcesMap.get(claim.source_id) || (await sourceRepo.getSource(claim.source_id));
      const score = this.calculateSourceTrust(src, claims.length, 1);
      scoredCandidates.push({
        claim,
        source: src,
        score,
      });
    }

    // Sort by descending trust score
    scoredCandidates.sort((a, b) => b.score - a.score);

    const winner = scoredCandidates[0];
    const runnerUp = scoredCandidates[1];

    // If score difference is too narrow and no educator approval separates them -> NEEDS REVIEW
    const scoreDiff = runnerUp ? winner.score - runnerUp.score : 1.0;

    if (scoreDiff < 0.12 && (!winner.source || winner.source.educator_status !== "approved")) {
      return {
        ...conflictGroup,
        status: "unresolved",
        decision_source_id: null,
        reason: `Insufficient trust distinction between top sources (${winner.score} vs ${runnerUp.score}). Flagged for educator review.`,
        review_required: true,
      };
    }

    // Check whether authority or recency determined the win
    let resolutionReason = "resolved_by_authority";
    let rationale = `Source "${winner.source ? winner.source.title : winner.claim.source_id}" prevailed with composite trust score ${winner.score}.`;

    if (winner.source && runnerUp && runnerUp.source) {
      const winnerYear = parseInt((winner.source.version_date || "").substring(0, 4), 10) || 0;
      const runnerYear = parseInt((runnerUp.source.version_date || "").substring(0, 4), 10) || 0;

      if (winnerYear > runnerYear + 3) {
        resolutionReason = "resolved_by_recency";
        rationale += ` Outdated prior assertion from ${runnerYear} superseded by modern ${winnerYear} source.`;
      } else {
        resolutionReason = "resolved_by_authority";
        rationale += ` Official educator status ("${winner.source.educator_status}") and higher authority (${winner.source.authority}) prevailed.`;
      }
    }

    return {
      ...conflictGroup,
      status: resolutionReason,
      decision_source_id: winner.claim.source_id,
      winning_claim: winner.claim,
      reason: rationale,
      review_required: false,
    };
  }

  /**
   * Create an immutable Knowledge Snapshot for a lesson
   */
  async createKnowledgeSnapshot({
    sourceIds = [],
    conflictGroups = [],
    cleanClaims = [],
    overrides = {},
  }) {
    const sourcesMap = new Map();
    for (const sId of sourceIds) {
      const src = await sourceRepo.getSource(sId);
      if (src) sourcesMap.set(sId, src);
    }

    const resolvedConflicts = [];
    const trustedClaims = [...cleanClaims];
    const lockedClaims = [];

    for (const cg of conflictGroups) {
      const resolved = await this.resolveConflict(cg, sourcesMap, overrides);
      resolvedConflicts.push(resolved);
      await sourceRepo.saveConflictGroup(resolved);

      if (resolved.winning_claim) {
        trustedClaims.push(resolved.winning_claim);
      }
      if (resolved.status === "locked_by_teacher") {
        lockedClaims.push(resolved.winning_claim ? resolved.winning_claim.id : resolved.id);
      }
    }

    const snapshotId = `KS_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const snapshot = {
      id: snapshotId,
      source_ids: sourceIds,
      resolved_conflict_ids: resolvedConflicts.map((c) => c.id),
      locked_claim_ids: lockedClaims,
      created_at: new Date().toISOString(),
      metadata: {
        total_claims_trusted: trustedClaims.length,
        conflicts_resolved: resolvedConflicts.filter((c) => c.status !== "unresolved").length,
        unresolved_count: resolvedConflicts.filter((c) => c.status === "unresolved").length,
        trusted_claims: trustedClaims,
      },
    };

    const validation = validateKnowledgeSnapshot({
      id: snapshot.id,
      source_ids: snapshot.source_ids,
      resolved_conflict_ids: snapshot.resolved_conflict_ids,
      locked_claim_ids: snapshot.locked_claim_ids,
      created_at: snapshot.created_at,
    });

    if (!validation.valid) {
      throw new Error(`Knowledge Snapshot validation failed: ${validation.errors.join(", ")}`);
    }

    const saved = await sourceRepo.saveSnapshot(snapshot);
    return saved;
  }
}

const sourceTrustResolver = new SourceTrustResolver();

module.exports = {
  SourceTrustResolver,
  sourceTrustResolver,
};
