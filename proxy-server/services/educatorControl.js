/**
 * Educator Control & Why-Path-Changed Service (HR26-AI-01 Phase 14)
 * Aligned with Master Spec Section 15 & 27, and PS-1 Objectives 1, 2, 3.
 *
 * Implements:
 * - Educator overrides (source approval, trust ranking, concept locking, difficulty adjustment)
 * - Immutable journaling of every override (actor, action, previous_value, new_value, reason, timestamp)
 * - "Why did the path change?" explainability engine
 */

const { sourceRepo, pathRepo, learnerRepo, teacherOverrideRepo, predictionRepo } = require("../db");
const { validateTeacherOverride } = require("../schemas");

class EducatorControlService {
  constructor() {
    this.auditJournal = []; // Immutable journal of teacher actions
  }

  /**
   * Record a journaled teacher override
   */
  async recordAction({
    teacherId = "TEACHER_DEFAULT",
    learnerId = "system",
    action,
    targetId = null,
    previousValue = null,
    newValue = null,
    reason,
    pathVersion = null,
  }) {
    if (!action || !reason) {
      throw new Error("Action and reason are required for educator overrides.");
    }

    const journalEntry = {
      id: `OVR_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      teacher_id: teacherId,
      learner_id: learnerId,
      path_version: pathVersion,
      action,
      target_id: targetId,
      previous_value: previousValue,
      new_value: newValue,
      reason,
      created_at: new Date().toISOString(),
    };

    // Schema validation if applicable to standard teacher actions
    const allowedStandardActions = [
      "lock_topic",
      "unlock_topic",
      "force_concept",
      "lock_source_claim",
      "revert_path",
      "adjust_difficulty",
    ];

    if (allowedStandardActions.includes(action)) {
      const validation = validateTeacherOverride({
        id: journalEntry.id,
        teacher_id: journalEntry.teacher_id,
        learner_id: journalEntry.learner_id,
        path_version: journalEntry.path_version,
        action: journalEntry.action,
        target_id: journalEntry.target_id,
        reason: journalEntry.reason,
      });

      if (!validation.valid) {
        throw new Error(`Teacher override validation error: ${validation.errors.join(", ")}`);
      }
    }

    // Persist to DB repository
    await teacherOverrideRepo.recordOverride(journalEntry);
    this.auditJournal.push(journalEntry);

    return journalEntry;
  }

  /**
   * Lock a concept on learner's active learning path so AI cannot remove it
   */
  async lockConcept(learnerId, conceptId, teacherId = "TEACHER_DEFAULT", reason = "Teacher mandated concept") {
    const activePath = await pathRepo.getActivePath(learnerId);
    if (!activePath) {
      throw new Error(`No active learning path found for learner: ${learnerId}`);
    }

    // Mark concept node as locked in the path
    const updatedNodes = activePath.nodes.map((node) => {
      if (node.concept_id === conceptId || node.id === conceptId) {
        return { ...node, locked: true, status: "locked_by_teacher" };
      }
      return node;
    });

    await pathRepo.savePath({
      ...activePath,
      nodes: updatedNodes,
      reason: `Concept ${conceptId} locked by teacher ${teacherId}: ${reason}`,
    });

    return await this.recordAction({
      teacherId,
      learnerId,
      action: "lock_topic",
      targetId: conceptId,
      previousValue: "unlocked",
      newValue: "locked",
      reason,
      pathVersion: activePath.version,
    });
  }

  /**
   * Unlock a concept
   */
  async unlockConcept(learnerId, conceptId, teacherId = "TEACHER_DEFAULT", reason = "Teacher released lock") {
    const activePath = await pathRepo.getActivePath(learnerId);
    if (!activePath) {
      throw new Error(`No active learning path found for learner: ${learnerId}`);
    }

    const updatedNodes = activePath.nodes.map((node) => {
      if (node.concept_id === conceptId || node.id === conceptId) {
        return { ...node, locked: false, status: "upcoming" };
      }
      return node;
    });

    await pathRepo.savePath({
      ...activePath,
      nodes: updatedNodes,
    });

    return await this.recordAction({
      teacherId,
      learnerId,
      action: "unlock_topic",
      targetId: conceptId,
      previousValue: "locked",
      newValue: "unlocked",
      reason,
      pathVersion: activePath.version,
    });
  }

  /**
   * Adjust concept difficulty for a learner
   */
  async adjustDifficulty(learnerId, conceptId, newDifficulty, teacherId = "TEACHER_DEFAULT", reason = "Teacher adjusted pace/difficulty") {
    const activePath = await pathRepo.getActivePath(learnerId);
    const prevDifficulty = "standard";

    if (activePath) {
      const updatedNodes = activePath.nodes.map((node) => {
        if (node.concept_id === conceptId || node.id === conceptId) {
          return { ...node, difficulty: newDifficulty };
        }
        return node;
      });
      await pathRepo.savePath({ ...activePath, nodes: updatedNodes });
    }

    return await this.recordAction({
      teacherId,
      learnerId,
      action: "adjust_difficulty",
      targetId: conceptId,
      previousValue: prevDifficulty,
      newValue: newDifficulty,
      reason,
      pathVersion: activePath ? activePath.version : 1,
    });
  }

  /**
   * Approve a source or mark trusted
   */
  async approveSource(sourceId, teacherId = "TEACHER_DEFAULT", reason = "Teacher verified curriculum alignment") {
    const source = await sourceRepo.getSource(sourceId);
    if (!source) throw new Error(`Source not found: ${sourceId}`);

    const prevStatus = source.educator_status;
    const updated = await sourceRepo.saveSource({
      ...source,
      educator_status: "approved",
      authority: Math.max(source.authority || 0.5, 0.9),
    });

    await this.recordAction({
      teacherId,
      learnerId: "curriculum",
      action: "lock_source_claim",
      targetId: sourceId,
      previousValue: prevStatus,
      newValue: "approved",
      reason,
    });

    return updated;
  }

  /**
   * "Why did the path change?" explainability engine
   */
  async getWhyPathChanged(learnerId) {
    const activePath = await pathRepo.getActivePath(learnerId);
    const pathChanges = await pathRepo.getHistory(learnerId);
    const overrides = await teacherOverrideRepo.getByLearner(learnerId);
    const predictions = await predictionRepo.getByLearner(learnerId, 5);

    // Build human-friendly explainability breakdown
    const changeBreakdowns = pathChanges.map((change) => ({
      changeId: change.id,
      fromVersion: change.from_version,
      toVersion: change.to_version,
      triggerType: change.trigger_type,
      validationStatus: change.validation_status,
      reason: change.reason,
      timestamp: change.created_at,
    }));

    const activeInterventions = activePath
      ? activePath.nodes
          .filter((n) => n.type === "remediation" || n.type === "checkpoint" || n.locked)
          .map((n) => ({
            conceptId: n.concept_id || n.id,
            name: n.name,
            type: n.type,
            isLockedByTeacher: Boolean(n.locked),
            description: n.description || "",
          }))
      : [];

    return {
      learnerId,
      currentVersion: activePath ? activePath.version : 1,
      totalChangesCount: pathChanges.length,
      activeInterventions,
      changeHistory: changeBreakdowns,
      teacherOverridesActive: overrides,
      recentPredictions: predictions.map((p) => ({
        conceptId: p.concept_id,
        predictedRisk: p.predicted_risk,
        failureProbability: p.failure_probability,
        recommendedAction: p.recommended_action,
        rationale: p.rationale,
      })),
    };
  }
}

const educatorControlService = new EducatorControlService();

module.exports = {
  EducatorControlService,
  educatorControlService,
};
