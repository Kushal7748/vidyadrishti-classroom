/**
 * Adaptive Learning Path Planner (HR26-AI-01 Phase 10)
 * Aligned with Master Spec Section 12 & 27, and PS-1 Objectives 1 & 2.
 *
 * Enforces Rule 8: "AI proposes, code validates."
 * - Re-plans path dynamically when a future gap is predicted.
 * - Supports:
 *     - INSERT_REMEDIATION (insert prerequisite remediation node before target)
 *     - INSERT_CHECKPOINT (insert mastery checkpoint)
 *     - SKIP (only for high mastery when teacher allows)
 *     - TEACHER_LOCK adherence
 * - Validates path with PathValidator.
 * - Manages path versions (v1 -> v2 -> v3) and writes immutable audit changes.
 */

const { curriculumGraph } = require("./conceptGraph");
const { pathValidator } = require("./pathValidator");
const { pathRepo, learnerRepo } = require("../db");
const { validateLearningPath, validatePathChange } = require("../schemas");

class AdaptivePathPlanner {
  constructor(graph = curriculumGraph, validator = pathValidator) {
    this.graph = graph;
    this.validator = validator;
  }

  /**
   * Propose a path adaptation based on prediction and learner state
   */
  proposePath({
    currentPath,
    prediction = null,
    learnerModel = {},
    teacherConstraints = {},
  }) {
    const currentNodes = currentPath && Array.isArray(currentPath.nodes) ? [...currentPath.nodes] : [];
    const completedSet = new Set(learnerModel.completedConcepts || []);
    let modifiedNodes = [...currentNodes];
    const changeActions = [];

    // Case 1: Prediction flags prerequisite gap or high failure risk
    if (prediction && (prediction.predicted_risk === "high" || prediction.predicted_risk === "critical" || prediction.recommended_action === "insert_prerequisite")) {
      const targetId = prediction.concept_id;
      const failingPrereqIds = prediction.prerequisite_gap_concept_ids || [];

      for (const prereqId of failingPrereqIds) {
        const prereqNode = this.graph.getConcept(prereqId);
        const prereqName = prereqNode ? prereqNode.name : prereqId;

        // Check if remediation node for this prerequisite already exists immediately preceding target
        const alreadyPresent = modifiedNodes.some(
          (n) => (n.concept_id === prereqId || n.id === prereqId) && n.type === "remediation"
        );

        if (!alreadyPresent) {
          // Find target concept index
          const targetIdx = modifiedNodes.findIndex(
            (n) => (n.concept_id === targetId || n.id === targetId)
          );

          const remediationNode = {
            id: `NODE_REM_${prereqId}_${Date.now().toString(36)}`,
            concept_id: prereqId,
            name: `Remediation: ${prereqName}`,
            type: "remediation",
            status: "upcoming",
            difficulty: "foundational",
            description: `Targeted review of ${prereqName} prior to tackling ${targetId}`,
          };

          const checkpointNode = {
            id: `NODE_CHK_${prereqId}_${Date.now().toString(36)}`,
            concept_id: prereqId,
            name: `Checkpoint: ${prereqName} Readiness`,
            type: "checkpoint",
            status: "upcoming",
            difficulty: "standard",
            description: `Mastery verification for ${prereqName} before advancing`,
          };

          if (targetIdx !== -1) {
            // Insert remediation and checkpoint immediately before target concept
            modifiedNodes.splice(targetIdx, 0, remediationNode, checkpointNode);
          } else {
            // Append at beginning of uncompleted queue
            modifiedNodes.unshift(remediationNode, checkpointNode);
          }

          changeActions.push(`Inserted remediation & checkpoint for prerequisite "${prereqName}" before "${targetId}"`);
        }
      }
    }

    // Case 2: High Mastery Learner & remediation removal
    const masterySources = learnerModel.conceptMastery || learnerModel.masteryMap || {};
    const skipAllowed = teacherConstraints.allowSkip !== false && teacherConstraints.skipAllowed !== false;

    if (skipAllowed && Object.keys(masterySources).length > 0) {
      modifiedNodes = modifiedNodes.filter((n) => {
        // Remove remediation / checkpoint if mastery on concept is >= 0.85 and NOT locked by teacher
        if ((n.type === "remediation" || n.type === "checkpoint") && !n.locked) {
          const entry = masterySources[n.concept_id];
          const masteryVal = typeof entry === "number" ? entry : (entry && typeof entry.mastery === "number" ? entry.mastery : 0);
          if (masteryVal >= 0.85) {
            changeActions.push(`Removed ${n.type} for "${n.concept_id}" due to verified high mastery (${(masteryVal * 100).toFixed(0)}%)`);
            return false;
          }
        }
        return true;
      });
    }

    return {
      candidateNodes: modifiedNodes,
      changeActions,
    };
  }

  /**
   * Plan and persist adapted path for a learner
   */
  async adaptLearnerPath({
    learnerId,
    prediction = null,
    triggerType = "gap_predicted",
    reason = "Dynamic path adaptation triggered by risk evaluation",
    teacherConstraints = {},
    agentRunId = null,
  }) {
    // 1. Get current active path or create initial path
    let currentPath = await pathRepo.getActivePath(learnerId);
    let currentVersion = currentPath ? currentPath.version : 0;

    // 2. Resolve learner model
    const learner = await learnerRepo.getLearner(learnerId);
    if (!learner) {
      throw new Error(`Learner not found: ${learnerId}`);
    }
    const conceptStates = await learnerRepo.getAllConceptStates(learnerId);
    const conceptMastery = {};
    const completedConcepts = [];
    for (const cs of conceptStates) {
      conceptMastery[cs.concept_id] = {
        mastery: parseFloat(cs.mastery),
        confidence: parseFloat(cs.confidence),
      };
      if (cs.mastery >= 0.80) {
        completedConcepts.push(cs.concept_id);
      }
    }

    const learnerModel = {
      learnerId,
      conceptMastery,
      completedConcepts,
    };

    // If no path exists, initialize default path from curriculum
    if (!currentPath) {
      const defaultNodes = Array.from(this.graph.nodes.values()).map((c) => ({
        id: `NODE_${c.id}`,
        concept_id: c.id,
        name: c.name,
        type: "standard",
        status: "upcoming",
        locked: Boolean(teacherConstraints.lockedConceptIds && teacherConstraints.lockedConceptIds.includes(c.id)),
      }));

      currentPath = {
        id: `PATH_${learnerId}_v1`,
        learner_id: learnerId,
        version: 1,
        nodes: defaultNodes,
        status: "active",
        reason: "Initial curriculum path baseline",
        created_at: new Date().toISOString(),
      };

      await pathRepo.savePath(currentPath);
      currentVersion = 1;
    }

    // 3. Propose candidate path
    const proposal = this.proposePath({
      currentPath,
      prediction,
      learnerModel,
      teacherConstraints,
    });

    // 4. Validate candidate path deterministically (Rule 8)
    const validation = this.validator.validateCandidatePath({
      candidateNodes: proposal.candidateNodes,
      previousPath: currentPath,
      completedConceptIds: completedConcepts,
      teacherConstraints,
    });

    const changeId = `CHG_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // 5. If invalid: Reject change, log rejection audit record
    if (!validation.valid) {
      const rejectedLog = {
        id: changeId,
        learner_id: learnerId,
        from_version: currentVersion,
        to_version: currentVersion,
        trigger_type: triggerType,
        trigger_ids: prediction ? [prediction.id] : [],
        proposal_id: `PROP_${Date.now()}`,
        validation_status: "rejected_prereq_violation",
        reason: `Rejected invalid candidate path: ${validation.errors.join("; ")}`,
        created_at: new Date().toISOString(),
      };
      await pathRepo.recordChange(rejectedLog);

      return {
        success: false,
        validation_status: "rejected_prereq_violation",
        errors: validation.errors,
        currentPath,
        changeLog: rejectedLog,
      };
    }

    // 6. If valid: Increment version, supersede previous, and persist new path
    const nextVersion = currentVersion + 1;
    const newPath = {
      id: `PATH_${learnerId}_v${nextVersion}`,
      learner_id: learnerId,
      version: nextVersion,
      nodes: proposal.candidateNodes,
      status: "active",
      reason: proposal.changeActions.length > 0 ? proposal.changeActions.join("; ") : reason,
      created_at: new Date().toISOString(),
    };

    // Supersede previous path
    if (currentPath) {
      await pathRepo.savePath({
        ...currentPath,
        status: "superseded",
      });
    }

    // Save new active path
    await pathRepo.savePath(newPath);

    // Record change audit entry
    const changeRecord = {
      id: changeId,
      learner_id: learnerId,
      from_version: currentVersion,
      to_version: nextVersion,
      trigger_type: triggerType,
      trigger_ids: prediction ? [prediction.id] : [],
      proposal_id: `PROP_${Date.now()}`,
      validation_status: "applied",
      reason: newPath.reason,
      created_at: new Date().toISOString(),
    };
    await pathRepo.recordChange(changeRecord);

    return {
      success: true,
      validation_status: "applied",
      newPath,
      changeRecord,
    };
  }
}

const adaptivePathPlanner = new AdaptivePathPlanner();

module.exports = {
  AdaptivePathPlanner,
  adaptivePathPlanner,
};
