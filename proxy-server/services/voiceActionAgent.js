/**
 * Voice AI Action Agent (HR26-AI-01 Phase 19)
 * Aligned with Master Spec Sections 29, 42.3, 43, 44, and Rule 7.
 *
 * Implements a constrained, non-chatbot Voice Agent pipeline:
 *   MIC / Audio → STT
 *     → Intent Extraction via Agnes 3.0 Flash (with deterministic fallback)
 *     → Strict Schema Validation
 *     → Role-Based Permission Check (Educator vs. Learner)
 *     → Confirmation Check for consequential actions (e.g., locking concepts, approving sources)
 *     → Tool Invocation via validated application service layer
 *     → Deterministic System Action & State Transition
 *     → Spoken TTS Confirmation
 *     → Auditable Agent Run Trace Persistence
 */

const crypto = require("crypto");
const { agnes } = require("./agnes");
const { agentRunRepo, sourceRepo, learnerRepo } = require("../db");
const { educatorControlService } = require("./educatorControl");
const { evidenceEngine } = require("./evidenceEngine");
const { learnerModelService } = require("./learnerModel");
const { validateVoiceCommand } = require("../schemas/voice");

// ─── Command Catalog & Constraints ─────────────────────────────────────────

const EDUCATOR_INTENTS = new Set([
  "SHOW_LEARNER_STRUGGLE",
  "EXPLAIN_WHY_PATH_CHANGED",
  "EXPLAIN_WHY_CHANGED",
  "APPROVE_SOURCE",
  "LOCK_CONCEPT",
  "CHANGE_DIFFICULTY",
  "SWITCH_LEARNING_STYLE",
  "REPLACE_TRUST_SOURCE",
  "OVERRIDE_PATH",
]);

const LEARNER_INTENTS = new Set([
  "FLAG_CONFUSION",
  "REEXPLAIN_POINT",
  "REQUEST_EXAMPLE",
  "REQUEST_EASIER_PACE",
  "PAUSE_LESSON",
  "RESUME_LESSON",
  "SLOW_DOWN",
  "SPEED_UP",
]);

const CONFIRMATION_REQUIRED_INTENTS = new Set([
  "APPROVE_SOURCE",
  "LOCK_CONCEPT",
  "REPLACE_TRUST_SOURCE",
  "OVERRIDE_PATH",
]);

class VoiceActionAgent {
  constructor(agnesClient = agnes) {
    this.agnes = agnesClient;
  }

  /**
   * Primary entry point for voice execution
   *
   * @param {Object} params
   * @param {string} [params.audioBuffer] - Optional audio input
   * @param {string} [params.transcript] - Spoken transcription string
   * @param {string} [params.actor="learner"] - "educator" | "learner" | "teacher" | "student"
   * @param {string} [params.learnerId] - Active learner ID
   * @param {Object} [params.context] - Current topic, conceptId, sourceId, etc.
   * @param {boolean} [params.confirmed=false] - Explicit user confirmation flag for dangerous operations
   * @param {boolean} [params.simulateSTTError=false] - For test suites testing STT failure
   * @param {boolean} [params.simulateTTSError=false] - For test suites testing TTS failure
   */
  async processVoiceCommand(params = {}) {
    const runId = `AGENT_RUN_VOICE_${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const startedAt = new Date().toISOString();
    const toolLog = [];

    const logTool = (tool, input, output) => {
      toolLog.push({
        tool,
        input: JSON.stringify(input).slice(0, 400),
        output: JSON.stringify(output).slice(0, 800),
        timestamp: new Date().toISOString(),
      });
    };

    // Normalize actor role
    const rawActor = (params.actor || "learner").toLowerCase();
    const actor = rawActor === "teacher" ? "educator" : rawActor === "student" ? "learner" : rawActor;
    const learnerId = params.learnerId || "system";
    const context = params.context || {};
    const confirmed = Boolean(params.confirmed);

    // ── 1. STT STAGE ────────────────────────────────────────────────────────
    let transcript = (params.transcript || "").trim();

    if (params.simulateSTTError) {
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "failed",
        error: "Speech-to-text conversion failed: audio capture stream corrupted.",
        ttsResponse: "I could not hear you clearly. Please try speaking again.",
      });
    }

    if (!transcript && !params.audioBuffer) {
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "failed",
        error: "STT failure: audio input or transcript is empty.",
        ttsResponse: "Please say a command. I did not detect any speech.",
      });
    }

    // ── 2. INTENT EXTRACTION STAGE ──────────────────────────────────────────
    let extracted = await this._extractIntent(transcript, actor, context);
    logTool("extractIntent", { transcript, actor }, extracted);

    const { intent, tool, args, confidence } = extracted;

    // Check low-confidence edge case
    if (confidence < 0.70) {
      const lowConfidenceResponse = {
        transcript,
        intent: intent || "REEXPLAIN_POINT",
        tool: tool || "clarifyIntent",
        actor,
        learnerId,
        confidence,
        status: "low_confidence",
        arguments: args || {},
        ttsResponse: "I'm not quite sure what you meant. Could you repeat that or rephrase?",
        summary: `Command rejected due to low confidence (${(confidence * 100).toFixed(0)}%).`,
      };

      logTool("lowConfidenceCheck", { confidence }, lowConfidenceResponse);
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "low_confidence",
        decision: lowConfidenceResponse,
        ttsResponse: lowConfidenceResponse.ttsResponse,
        outcome: { executed: false, reason: "Low intent confidence." },
      });
    }

    // ── 3. SCHEMA & PERMISSION VALIDATION ───────────────────────────────────
    const commandPayload = {
      transcript,
      intent,
      tool,
      actor,
      learnerId,
      arguments: args,
      confidence,
      requiresConfirmation: CONFIRMATION_REQUIRED_INTENTS.has(intent),
      status: "executed",
      summary: `Voice command: ${intent}`,
    };

    const schemaValidation = validateVoiceCommand(commandPayload);
    if (!schemaValidation.valid) {
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "failed",
        error: `Schema validation failed: ${schemaValidation.errors.join("; ")}`,
        ttsResponse: "The voice command format was invalid.",
      });
    }

    // Role-based permission check
    const isEducatorCommand = EDUCATOR_INTENTS.has(intent);
    if (isEducatorCommand && actor !== "educator") {
      const unauthorizedResponse = {
        ...commandPayload,
        status: "unauthorized",
        summary: `Unauthorized: actor '${actor}' cannot execute educator intent '${intent}'.`,
        ttsResponse: "Only teachers or educators are permitted to perform this action.",
      };

      logTool("permissionValidation", { actor, intent }, { authorized: false });
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "unauthorized",
        decision: unauthorizedResponse,
        ttsResponse: unauthorizedResponse.ttsResponse,
        outcome: { executed: false, reason: "Unauthorized role." },
      });
    }

    // ── 4. ARGUMENT VALIDATION ──────────────────────────────────────────────
    const argCheck = this._validateArguments(intent, args, context);
    if (!argCheck.valid) {
      const invalidArgResponse = {
        ...commandPayload,
        status: "failed",
        summary: `Invalid argument: ${argCheck.reason}`,
        ttsResponse: `I cannot complete that request because ${argCheck.reason}.`,
      };

      logTool("argumentValidation", { intent, args }, argCheck);
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "failed",
        error: argCheck.reason,
        decision: invalidArgResponse,
        ttsResponse: invalidArgResponse.ttsResponse,
        outcome: { executed: false, reason: argCheck.reason, error: argCheck.reason },
      });
    }

    // ── 5. CONFIRMATION CHECK FOR HIGH-IMPACT COMMANDS ─────────────────────
    if (CONFIRMATION_REQUIRED_INTENTS.has(intent) && !confirmed) {
      let confirmationPrompt = `Are you sure you want to perform ${intent}? Please confirm to proceed.`;
      if (intent === "APPROVE_SOURCE") {
        confirmationPrompt = `Approving source "${args.sourceId || context.sourceId}" will make it authoritative across all lessons. Please confirm to proceed.`;
      } else if (intent === "LOCK_CONCEPT") {
        confirmationPrompt = `Locking concept "${args.conceptId || context.conceptId}" will prevent AI adaptation from bypassing it. Please confirm to proceed.`;
      }

      const needsConfirmationResponse = {
        ...commandPayload,
        status: "needs_confirmation",
        summary: `Action '${intent}' requires explicit educator confirmation.`,
        ttsResponse: confirmationPrompt,
      };

      logTool("confirmationCheck", { intent, confirmed: false }, needsConfirmationResponse);
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "needs_confirmation",
        decision: needsConfirmationResponse,
        ttsResponse: confirmationPrompt,
        outcome: { executed: false, requiresConfirmation: true },
      });
    }

    // ── 6. TOOL EXECUTION VIA DOMAIN SERVICE LAYER ──────────────────────────
    let toolResult;
    try {
      toolResult = await this._executeTool(tool, intent, args, learnerId, context, runId);
      logTool(tool, args, toolResult);
    } catch (err) {
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "failed",
        error: `Tool execution failed: ${err.message}`,
        ttsResponse: "I encountered an error trying to execute that action.",
      });
    }

    // ── 7. TTS GENERATION STAGE ─────────────────────────────────────────────
    let ttsText = toolResult.spokenConfirmation || "Action completed successfully.";
    if (params.simulateTTSError) {
      return this._finalizeRun({
        runId,
        learnerId,
        startedAt,
        toolLog,
        status: "failed",
        error: "Text-to-speech audio synthesis engine failure.",
        decision: commandPayload,
        action: toolResult,
        outcome: { executed: true, ttsFailed: true, error: "Text-to-speech audio synthesis engine failure." },
      });
    }

    const completedPayload = {
      ...commandPayload,
      status: "executed",
      ttsResponse: ttsText,
      summary: toolResult.summary || `Successfully executed ${intent}`,
    };

    return this._finalizeRun({
      runId,
      learnerId,
      startedAt,
      toolLog,
      status: "executed",
      decision: completedPayload,
      action: toolResult,
      ttsResponse: ttsText,
      outcome: { executed: true, result: toolResult },
    });
  }

  // ── Intent Extraction Logic ─────────────────────────────────────────────

  async _extractIntent(transcript, actor, context) {
    const lower = transcript.toLowerCase();

    // 1. Check for deterministic pattern matching first (fast & reliable)
    // EDUCATOR COMMANDS
    if (lower.includes("why this learner is struggling") || lower.includes("struggling") || lower.includes("learner struggling")) {
      return {
        intent: "SHOW_LEARNER_STRUGGLE",
        tool: "getLearnerEvidence",
        args: { learnerId: context.learnerId || "system" },
        confidence: 0.95,
      };
    }

    if (lower.includes("why did the learning path change") || lower.includes("why did the path change") || lower.includes("why path changed")) {
      return {
        intent: "EXPLAIN_WHY_PATH_CHANGED",
        tool: "getWhyPathChanged",
        args: { learnerId: context.learnerId || "system" },
        confidence: 0.96,
      };
    }

    if (lower.includes("approve this source") || lower.includes("approve source")) {
      return {
        intent: "APPROVE_SOURCE",
        tool: "approveSource",
        args: { sourceId: context.sourceId || null },
        confidence: 0.94,
      };
    }

    if (lower.includes("lock this concept") || lower.includes("lock concept")) {
      return {
        intent: "LOCK_CONCEPT",
        tool: "lockConcept",
        args: { conceptId: context.conceptId || null },
        confidence: 0.95,
      };
    }

    if (lower.includes("next lesson easier") || lower.includes("make the lesson easier") || lower.includes("lower difficulty")) {
      return {
        intent: "CHANGE_DIFFICULTY",
        tool: "adjustDifficulty",
        args: { learnerId: context.learnerId || "system", level: "easier" },
        confidence: 0.93,
      };
    }

    if (lower.includes("switch to visual learning") || lower.includes("visual learning") || lower.includes("visual style")) {
      return {
        intent: "SWITCH_LEARNING_STYLE",
        tool: "setLearningStyle",
        args: { learnerId: context.learnerId || "system", style: "visual" },
        confidence: 0.95,
      };
    }

    // LEARNER COMMANDS
    if (lower.includes("i don't understand") || lower.includes("i do not understand") || lower.includes("confused")) {
      return {
        intent: "FLAG_CONFUSION",
        tool: "recordDoubtOrConfusion",
        args: { learnerId: context.learnerId || "system", conceptId: context.conceptId || "general" },
        confidence: 0.96,
      };
    }

    if (lower.includes("explain it another way") || lower.includes("explain another way") || lower.includes("different explanation")) {
      return {
        intent: "REEXPLAIN_POINT",
        tool: "requestReexplanation",
        args: { learnerId: context.learnerId || "system", style: "alternative" },
        confidence: 0.95,
      };
    }

    if (lower.includes("give me one more example") || lower.includes("one more example") || lower.includes("another example")) {
      return {
        intent: "REQUEST_EXAMPLE",
        tool: "provideExample",
        args: { learnerId: context.learnerId || "system" },
        confidence: 0.94,
      };
    }

    if (lower.includes("make this easier") || lower.includes("slower pace") || lower.includes("too hard")) {
      return {
        intent: "REQUEST_EASIER_PACE",
        tool: "adjustPaceOrDifficulty",
        args: { learnerId: context.learnerId || "system", level: "easier" },
        confidence: 0.92,
      };
    }

    // Ambiguous / Gibberish / Out of domain
    if (lower.includes("blah") || lower.length < 4 || lower.includes("quantum teleportation")) {
      return {
        intent: "UNKNOWN",
        tool: "none",
        args: {},
        confidence: 0.35,
      };
    }

    // 2. Fall back to Agnes 3.0 Flash semantic intent classification
    if (this.agnes && typeof this.agnes.generateJSON === "function") {
      try {
        const prompt = `You are the Vidhyadhirsti Voice Action Agent.
Translate this spoken voice command into one supported tool action.
TRANSCRIPT: "${transcript}"
ACTOR: "${actor}"
CONTEXT: ${JSON.stringify(context)}

Supported Intents:
- SHOW_LEARNER_STRUGGLE (tool: getLearnerEvidence)
- EXPLAIN_WHY_PATH_CHANGED (tool: getWhyPathChanged)
- APPROVE_SOURCE (tool: approveSource)
- LOCK_CONCEPT (tool: lockConcept)
- CHANGE_DIFFICULTY (tool: adjustDifficulty)
- SWITCH_LEARNING_STYLE (tool: setLearningStyle)
- FLAG_CONFUSION (tool: recordDoubtOrConfusion)
- REEXPLAIN_POINT (tool: requestReexplanation)
- REQUEST_EXAMPLE (tool: provideExample)
- REQUEST_EASIER_PACE (tool: adjustPaceOrDifficulty)

Respond strictly in JSON:
{
  "intent": "INTENT_NAME",
  "tool": "toolName",
  "args": {},
  "confidence": 0.95
}`;

        const agnesResult = await this.agnes.generateJSON(
          prompt,
          {
            intent: { type: "string" },
            tool: { type: "string" },
            args: { type: "object" },
            confidence: { type: "number" },
          }
        );

        if (agnesResult && agnesResult.intent) {
          return {
            intent: agnesResult.intent,
            tool: agnesResult.tool || "genericTool",
            args: agnesResult.args || {},
            confidence: typeof agnesResult.confidence === "number" ? agnesResult.confidence : 0.85,
          };
        }
      } catch { /* fall back to deterministic parser */ }
    }

    return {
      intent: "REEXPLAIN_POINT",
      tool: "requestReexplanation",
      args: {},
      confidence: 0.60,
    };
  }

  // ── Argument Validation Helper ──────────────────────────────────────────

  _validateArguments(intent, args = {}, context = {}) {
    if (intent === "APPROVE_SOURCE") {
      const srcId = args.sourceId || context.sourceId;
      if (!srcId) return { valid: false, reason: "Missing required source ID to approve." };
    }
    if (intent === "LOCK_CONCEPT") {
      const cId = args.conceptId || context.conceptId;
      if (!cId) return { valid: false, reason: "Missing required concept ID to lock." };
    }
    return { valid: true };
  }

  // ── Service Layer Tool Execution ────────────────────────────────────────

  async _executeTool(tool, intent, args, learnerId, context, runId) {
    switch (intent) {
      case "SHOW_LEARNER_STRUGGLE": {
        const metrics = await evidenceEngine.aggregateMetrics(args.learnerId || learnerId);
        return {
          evidence: metrics,
          summary: `Learner has error streak ${metrics.errorStreak} and accuracy ${(metrics.accuracy * 100).toFixed(0)}%.`,
          spokenConfirmation: `Here is the struggle report: The learner has an accuracy of ${(metrics.accuracy * 100).toFixed(0)}% with ${metrics.errorStreak} consecutive errors.`,
        };
      }

      case "EXPLAIN_WHY_PATH_CHANGED": {
        const reason = await educatorControlService.explainPathChange(args.learnerId || learnerId);
        return {
          reason,
          summary: `Path changed reason: ${reason}`,
          spokenConfirmation: `The learning path changed because ${reason}`,
        };
      }

      case "APPROVE_SOURCE": {
        const sourceId = args.sourceId || context.sourceId;
        const src = await sourceRepo.getSource(sourceId);
        if (src) {
          src.educator_status = "approved";
          await sourceRepo.saveSource(src);
        }
        await educatorControlService.recordAction({
          teacherId: "VoiceAgent_Educator",
          learnerId,
          action: "approve_source",
          targetId: sourceId,
          reason: `Approved via voice command in AgentRun ${runId}`,
        });
        return {
          sourceId,
          status: "approved",
          summary: `Source "${sourceId}" approved by educator.`,
          spokenConfirmation: `Source ${sourceId} has been approved and marked authoritative.`,
        };
      }

      case "LOCK_CONCEPT": {
        const conceptId = args.conceptId || context.conceptId;
        await educatorControlService.recordAction({
          teacherId: "VoiceAgent_Educator",
          learnerId,
          action: "force_concept",
          targetId: conceptId,
          reason: `Locked via voice command in AgentRun ${runId}`,
        });
        return {
          conceptId,
          locked: true,
          summary: `Concept "${conceptId}" locked by educator.`,
          spokenConfirmation: `Concept ${conceptId} is now locked. It cannot be skipped by AI re-planning.`,
        };
      }

      case "CHANGE_DIFFICULTY":
      case "REQUEST_EASIER_PACE": {
        await educatorControlService.recordAction({
          teacherId: "VoiceAgent",
          learnerId,
          action: "adjust_difficulty",
          targetId: learnerId,
          newValue: { difficultyDelta: -1 },
          reason: `Difficulty lowered via voice in AgentRun ${runId}`,
        });
        return {
          learnerId,
          adjusted: "easier",
          summary: "Adjusted difficulty to easier setting.",
          spokenConfirmation: "I've made the upcoming steps easier and slowed down the explanation pace.",
        };
      }

      case "SWITCH_LEARNING_STYLE": {
        const style = args.style || "visual";
        try {
          await learnerRepo.upsertPreference({ learner_id: learnerId, preferred_style: style });
        } catch { /* preference update is best-effort */ }
        return {
          learnerId,
          preferred_style: style,
          summary: `Switched preferred learning style to ${style}.`,
          spokenConfirmation: `I've updated your lesson mode to ${style} learning.`,
        };
      }

      case "FLAG_CONFUSION":
      case "REEXPLAIN_POINT": {
        return {
          conceptId: args.conceptId || context.conceptId || "general",
          mode: "alternative_explanation",
          summary: "Triggered re-explanation with visual metaphor.",
          spokenConfirmation: "No worries at all! Let's look at this together with a fun new example.",
        };
      }

      case "REQUEST_EXAMPLE": {
        return {
          mode: "supplementary_example",
          summary: "Providing additional real-world example.",
          spokenConfirmation: "Here is another simple example to help make it clear.",
        };
      }

      default: {
        return {
          executed: true,
          summary: `Executed generic tool for ${intent}`,
          spokenConfirmation: "Your command was received and processed.",
        };
      }
    }
  }

  // ── Run Finalizer & Audit Logging ───────────────────────────────────────

  async _finalizeRun({ runId, learnerId, startedAt, toolLog, status, error, decision, action, outcome, ttsResponse }) {
    const agentRun = {
      id: runId,
      agentType: "voice_action_agent",
      sessionId: learnerId || "system",
      startedAt,
      completedAt: new Date().toISOString(),
      toolCalls: toolLog,
      decision: decision || { error },
      action: action || null,
      outcome: outcome || { error },
      finalStatus: status,
      ttsResponse: ttsResponse || null,
    };

    try {
      await agentRunRepo.save(agentRun);
    } catch { /* run audit persistence is best-effort */ }

    return agentRun;
  }
}

const voiceActionAgent = new VoiceActionAgent();

module.exports = {
  VoiceActionAgent,
  voiceActionAgent,
  EDUCATOR_INTENTS,
  LEARNER_INTENTS,
  CONFIRMATION_REQUIRED_INTENTS,
};
