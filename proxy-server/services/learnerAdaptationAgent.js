/**
 * Learner Adaptation Agent (HR26-AI-01 Phase 17)
 *
 * A real agentic OBSERVE → DECIDE → ACT loop that:
 *   1. Inspects learner state, concept graph, and predictions
 *   2. Proposes a path change using the AdaptivePathPlanner (Agnes proposes, code validates)
 *   3. Validates the proposal deterministically
 *   4. Applies the path if valid (or requests teacher review if locked)
 *   5. Persists a full agent run trace (observations, tool calls, decision, outcome)
 *
 * Rule 8: Agnes is used to PROPOSE; deterministic PathValidator ENFORCES.
 */

const crypto = require("crypto");
const { agentRunRepo, pathRepo, learnerRepo } = require("../db");
const { evidenceEngine } = require("./evidenceEngine");
const { learnerModelService } = require("./learnerModel");
const { curriculumGraph } = require("./conceptGraph");
const { gapDetector } = require("./gapDetector");
const { futureGapPredictor } = require("./predictor");
const { adaptivePathPlanner } = require("./pathPlanner");
const { pathValidator } = require("./pathValidator");
const { agnes } = require("./agnes");
const { educatorControlService } = require("./educatorControl");


// ─── Agent Tool Names ──────────────────────────────────────────────────────
const TOOLS = {
  inspectLearnerState:  "inspectLearnerState",
  inspectConceptGraph:  "inspectConceptGraph",
  inspectPredictions:   "inspectPredictions",
  proposePathChange:    "proposePathChange",
  validatePath:         "validatePath",
  savePathVersion:      "savePathVersion",
  requestTeacherReview: "requestTeacherReview",
};

const STATUS = {
  SUCCESS:                 "SUCCESS",
  TEACHER_LOCK:            "TEACHER_LOCK",
  INVALID_PROPOSAL:        "INVALID_PROPOSAL",
  UNRESOLVED_UNCERTAINTY:  "UNRESOLVED_UNCERTAINTY",
  RETRY:                   "RETRY",
  ERROR:                   "ERROR",
};

class LearnerAdaptationAgent {
  constructor(maxRetries = 2) {
    this.maxRetries = maxRetries;
  }

  // ── Tool Implementations ───────────────────────────────────────────────

  async _toolInspectLearnerState(learnerId) {
    if (learnerRepo && typeof learnerRepo.ensureLearner === "function") {
      try { await learnerRepo.ensureLearner(learnerId); } catch { /* fallback to default profile */ }
    }
    let model;
    try {
      model = await learnerModelService.getLearnerModel(learnerId);
    } catch {
      // Auto-provision learner if not found (agent may be called before explicit signup)
      model = await learnerModelService.createOrResolveLearner({ id: learnerId, name: learnerId });
    }
    let evidence = { eventsCount: 0, accuracy: 1.0, errorStreak: 0, doubtDensity: 0, recentTrend: "stable" };
    try {
      evidence = await evidenceEngine.aggregateMetrics(learnerId);
    } catch { /* no evidence yet */ }
    let gaps = { gaps: [] };
    try {
      gaps = await gapDetector.detectGaps(learnerId);
    } catch { /* no gaps yet */ }
    return { model, evidence, gaps };
  }


  async _toolInspectConceptGraph() {
    let nodes = [];
    if (typeof curriculumGraph.getNodes === "function") {
      nodes = curriculumGraph.getNodes();
    } else if (curriculumGraph.nodes instanceof Map) {
      nodes = Array.from(curriculumGraph.nodes.values());
    } else if (Array.isArray(curriculumGraph.nodes)) {
      nodes = curriculumGraph.nodes;
    } else if (curriculumGraph.concepts) {
      nodes = Object.values(curriculumGraph.concepts);
    }
    const edges = typeof curriculumGraph.getEdges === "function"
      ? curriculumGraph.getEdges()
      : (curriculumGraph.edges || []);
    return { nodes, edges };
  }

  async _toolInspectPredictions(learnerId) {
    try {
      return await futureGapPredictor.predictAndPersist(learnerId);
    } catch {
      return { learnerId, predictions: [], summary: "No predictions available." };
    }
  }

  async _toolProposePathChange({ learnerId, learnerState, predictions, currentPath, teacherConstraints }) {
    const agnesPrompt = `You are the Learner Adaptation Agent for Vidhyadhirsti.
LEARNER MODEL: ${JSON.stringify(learnerState.model)}
EVIDENCE: ${JSON.stringify(learnerState.evidence)}
GAPS: ${JSON.stringify(learnerState.gaps)}
PREDICTIONS: ${JSON.stringify(predictions)}
TEACHER CONSTRAINTS: ${JSON.stringify(teacherConstraints)}
Decide if the path needs to change. Respond ONLY with JSON:
{"action":"INSERT_REMEDIATION|INSERT_CHECKPOINT|SKIP|NO_CHANGE","targetConceptId":"","remediationConceptId":"","reason":""}`;

    let agnesProposal = { action: "NO_CHANGE", reason: "No change needed." };
    try {
      agnesProposal = await agnes.generateJSON(agnesPrompt, {
        action: { type: "string", enum: ["INSERT_REMEDIATION","INSERT_CHECKPOINT","SKIP","NO_CHANGE"] },
        targetConceptId: { type: "string" },
        remediationConceptId: { type: "string" },
        reason: { type: "string" },
      });
    } catch {
      agnesProposal = { action: "NO_CHANGE", reason: "Agnes call failed; using deterministic fallback." };
    }

    // Normalize learner model — ensure fields pathPlanner.proposePath expects exist
    const safeModel = {
      completedConcepts: [],
      masteryMap: {},
      conceptMastery: {},
      ...((learnerState.model && typeof learnerState.model === "object") ? learnerState.model : {}),
    };
    if (learnerState.model && learnerState.model.conceptMastery) {
      safeModel.masteryMap = { ...learnerState.model.conceptMastery, ...safeModel.masteryMap };
      safeModel.conceptMastery = { ...learnerState.model.conceptMastery, ...safeModel.conceptMastery };
    }

    const predList = Array.isArray(predictions)
      ? predictions
      : (predictions && Array.isArray(predictions.predictions)
          ? predictions.predictions
          : (predictions && (predictions.concept_id || predictions.conceptId) ? [predictions] : []));

    const currentConceptIds = new Set(
      (currentPath && Array.isArray(currentPath.nodes))
        ? currentPath.nodes.map((n) => n.concept_id || n.id)
        : []
    );

    const relevantPreds = predList.filter((p) => {
      const cid = p.concept_id || p.conceptId;
      return currentConceptIds.has(cid);
    });

    const actionCandidates = (relevantPreds.length > 0 ? relevantPreds : predList).filter(
      (p) => {
        const risk = (p.predicted_risk || p.riskLevel || "").toLowerCase();
        const action = p.recommended_action || p.recommendedAction;
        return risk === "high" || risk === "critical" || action === "insert_prerequisite";
      }
    );

    const highRiskCandidate = actionCandidates.sort(
      (a, b) => (b.failure_probability || 0) - (a.failure_probability || 0)
    )[0] || predList[0] || null;

    let topPrediction = null;
    if (highRiskCandidate) {
      const conceptId = highRiskCandidate.concept_id || highRiskCandidate.conceptId;
      const prereqGaps = highRiskCandidate.prerequisite_gap_concept_ids || highRiskCandidate.prerequisiteGapConceptIds || [];
      const risk = (highRiskCandidate.predicted_risk || highRiskCandidate.riskLevel || "low").toLowerCase();
      const action = highRiskCandidate.recommended_action || highRiskCandidate.recommendedAction || (risk === "high" || risk === "critical" ? "insert_prerequisite" : "none");

      topPrediction = {
        ...highRiskCandidate,
        concept_id: conceptId,
        conceptId: conceptId,
        predicted_risk: risk,
        riskLevel: risk.toUpperCase(),
        prerequisite_gap_concept_ids: prereqGaps,
        prerequisiteGapConceptIds: prereqGaps,
        recommended_action: action,
        reason: agnesProposal.reason || highRiskCandidate.rationale || "Prerequisite gap flagged",
      };
    }

    let proposed;
    try {
      const planRes = adaptivePathPlanner.proposePath({
        currentPath,
        prediction: topPrediction,
        learnerModel: safeModel,
        teacherConstraints,
      });
      const nodes = planRes.candidateNodes || planRes.nodes || (currentPath && currentPath.nodes) || [];
      proposed = {
        nodes,
        candidateNodes: nodes,
        changeActions: planRes.changeActions || [],
        previousPath: currentPath,
      };
    } catch {
      const nodes = (currentPath && currentPath.nodes) || [];
      proposed = { nodes, candidateNodes: nodes, changeActions: [], previousPath: currentPath };
    }

    return { agnesProposal, proposed };
  }

  async _toolValidatePath(path, learnerState = {}, teacherConstraints = {}) {
    const candidateNodes = path.nodes || path.candidateNodes || [];
    if (pathValidator && typeof pathValidator.validateCandidatePath === "function") {
      return pathValidator.validateCandidatePath({
        candidateNodes,
        previousPath: path.previousPath || null,
        completedConceptIds: learnerState.model?.completedConcepts || [],
        teacherConstraints: teacherConstraints || {},
      });
    }
    if (pathValidator && typeof pathValidator.validate === "function") {
      return pathValidator.validate(path);
    }
    return { valid: candidateNodes.length > 0, errors: [] };
  }

  async _toolSavePathVersion({ learnerId, validatedPath, agentRunId }) {
    let latestVersion = 0;
    try {
      const active = await pathRepo.getActivePath(learnerId);
      if (active && active.version) {
        latestVersion = active.version;
      } else {
        const existingPaths = await pathRepo.getHistory(learnerId);
        latestVersion = existingPaths.length > 0
          ? Math.max(...existingPaths.map((p) => p.version || 1))
          : 0;
      }
    } catch { latestVersion = 0; }

    const savedPath = {
      id:           `PATH_${learnerId}_v${latestVersion + 1}`,
      learner_id:   learnerId,
      nodes:        validatedPath.nodes || validatedPath.candidateNodes || [],
      version:      latestVersion + 1,
      status:       "active",
      source:       "LearnerAdaptationAgent",
      agent_run_id: agentRunId,
      created_at:   new Date().toISOString(),
    };
    return pathRepo.savePath(savedPath);
  }

  async _toolRequestTeacherReview({ learnerId, lockedConceptId, reason, agentRunId }) {
    return educatorControlService.recordAction({
      teacherId:  "LearnerAdaptationAgent",
      learnerId,
      action:     "force_concept",
      targetId:   lockedConceptId,
      reason:     `[AgentRun: ${agentRunId}] ${reason}`,
      newValue:   { agentRunId, lockedConceptId },
    });
  }

  // ── Main Agent Loop ────────────────────────────────────────────────────

  async run(learnerIdOrOptions, currentPathIdArg = null, teacherConstraintsArg = {}) {
    let learnerId = learnerIdOrOptions;
    let currentPathId = currentPathIdArg;
    let teacherConstraints = teacherConstraintsArg || {};

    if (typeof learnerIdOrOptions === "object" && learnerIdOrOptions !== null) {
      learnerId = learnerIdOrOptions.learnerId;
      currentPathId = learnerIdOrOptions.currentPathId || null;
      teacherConstraints = learnerIdOrOptions.teacherConstraints || {};
    }

    const runId     = `AGENT_RUN_${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const startedAt = new Date().toISOString();
    const toolLog   = [];
    let retries     = 0;
    let finalStatus = STATUS.ERROR;
    let decision    = null;
    let action      = null;
    let outcome     = null;

    const log = (tool, input, output) =>
      toolLog.push({
        tool,
        input:     JSON.stringify(input).slice(0, 400),
        output:    JSON.stringify(output).slice(0, 800),
        timestamp: new Date().toISOString(),
      });

    try {
      // ── OBSERVE ──────────────────────────────────────────────────────
      const learnerState = await this._toolInspectLearnerState(learnerId);
      log(TOOLS.inspectLearnerState, { learnerId }, learnerState);

      const graphSummary = await this._toolInspectConceptGraph();
      log(TOOLS.inspectConceptGraph, {}, { nodes: graphSummary.nodes.length, edges: graphSummary.edges.length });

      const predictions = await this._toolInspectPredictions(learnerId);
      log(TOOLS.inspectPredictions, { learnerId }, predictions);

      let currentPath = null;
      try {
        const active = await pathRepo.getActivePath(learnerId);
        if (currentPathId && typeof pathRepo.getPaths === "function") {
          const paths = await pathRepo.getPaths(learnerId);
          currentPath = paths.find((p) => p.id === currentPathId) || active || null;
        } else {
          currentPath = active;
        }
      } catch { currentPath = null; }

      if (!currentPath || !Array.isArray(currentPath.nodes) || currentPath.nodes.length === 0) {
        const defaultNodes = Array.from(curriculumGraph.nodes.values()).map((c) => ({
          id: `NODE_${c.id}`,
          concept_id: c.id,
          name: c.name,
          type: "standard",
          status: "upcoming",
          locked: Boolean(
            (teacherConstraints.lockedConcepts && teacherConstraints.lockedConcepts.includes(c.id)) ||
            (teacherConstraints.lockedConceptIds && teacherConstraints.lockedConceptIds.includes(c.id))
          ),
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
        try {
          await pathRepo.savePath(currentPath);
        } catch { /* path persists in memory store */ }
      }

      // ── DECIDE ───────────────────────────────────────────────────────
      const predList = Array.isArray(predictions)
        ? predictions
        : (predictions && Array.isArray(predictions.predictions)
            ? predictions.predictions
            : (predictions && (predictions.concept_id || predictions.conceptId) ? [predictions] : []));

      const lockedConcepts    = new Set(teacherConstraints.lockedConcepts || teacherConstraints.lockedConceptIds || []);
      const highRiskPredictions = predList.filter(
        (p) => {
          const risk = (p.predicted_risk || p.riskLevel || "").toLowerCase();
          return risk === "high" || risk === "critical";
        }
      );
      const lockedHighRisk    = highRiskPredictions.filter((p) => lockedConcepts.has(p.conceptId || p.concept_id));

      if (lockedHighRisk.length > 0) {
        const lockedTarget = lockedHighRisk[0].conceptId || lockedHighRisk[0].concept_id;
        const reviewResult = await this._toolRequestTeacherReview({
          learnerId,
          lockedConceptId: lockedTarget,
          reason: `High-risk gap detected for locked concept: ${lockedTarget}`,
          agentRunId: runId,
        });
        log(TOOLS.requestTeacherReview, { learnerId, lockedConceptId: lockedTarget }, reviewResult);
        decision    = { action: "TEACHER_REVIEW_REQUESTED", lockedConcepts: lockedHighRisk.map((p) => p.conceptId || p.concept_id) };
        finalStatus = STATUS.TEACHER_LOCK;
        outcome     = { reviewRequested: true, reviewResult };
      } else {
        // ── ACT (with retry) ─────────────────────────────────────────
        let applied = false;

        while (!applied && retries <= this.maxRetries) {
          const { agnesProposal, proposed } = await this._toolProposePathChange({
            learnerId, learnerState, predictions, currentPath, teacherConstraints,
          });
          const propNodes = proposed.nodes || proposed.candidateNodes || [];
          log(TOOLS.proposePathChange, { learnerId }, { agnesProposal, nodes: propNodes.length });

          const validation = await this._toolValidatePath(proposed, learnerState, teacherConstraints);
          log(TOOLS.validatePath, { nodes: propNodes }, validation);
          decision = { agnesProposal, proposedNodes: propNodes, validation };

          if (validation.valid) {
            const saved = await this._toolSavePathVersion({ learnerId, validatedPath: proposed, agentRunId: runId });
            log(TOOLS.savePathVersion, { learnerId }, saved);
            action      = { savedPathId: saved.id, version: saved.version, nodes: saved.nodes };
            finalStatus = STATUS.SUCCESS;
            outcome     = { pathUpdated: true, savedPath: saved };
            applied     = true;
          } else {
            retries++;
            finalStatus = retries > this.maxRetries ? STATUS.UNRESOLVED_UNCERTAINTY : STATUS.RETRY;
            if (retries > this.maxRetries) {
              outcome = { pathUpdated: false, validationErrors: validation.errors };
            }
          }
        }

        // Explicit NO_CHANGE from Agnes
        if (!outcome && decision && decision.agnesProposal && decision.agnesProposal.action === "NO_CHANGE") {
          finalStatus = STATUS.SUCCESS;
          outcome     = { pathUpdated: false, reason: "No change warranted by evidence" };
        }
      }
    } catch (err) {
      finalStatus = STATUS.ERROR;
      outcome     = { error: err.message };
    }

    // ── PERSIST ─────────────────────────────────────────────────────────
    const agentRun = {
      id:            runId,
      learnerId,
      currentPathId,
      startedAt,
      completedAt:   new Date().toISOString(),
      observations:  toolLog.filter((t) => [TOOLS.inspectLearnerState, TOOLS.inspectConceptGraph, TOOLS.inspectPredictions].includes(t.tool)),
      toolCalls:     toolLog,
      decision,
      action,
      outcome,
      retryCount:    retries,
      finalStatus,
    };

    await agentRunRepo.save(agentRun);
    return agentRun;
  }
}

const learnerAdaptationAgent = new LearnerAdaptationAgent();
module.exports = { LearnerAdaptationAgent, learnerAdaptationAgent, STATUS };
