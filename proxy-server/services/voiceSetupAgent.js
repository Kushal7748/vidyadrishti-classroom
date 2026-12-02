/**
 * E05 — Gemma Voice Setup Agent & Validated Tool Execution
 *
 * Implements the real voice setup agent for primary school learners (Classes 1-4).
 * Gemma provides reasoning and tool selection; Sarvam handles speech I/O.
 *
 * Requirements:
 * 1. Explicit Agent States:
 *    IDLE, LISTENING, RECOGNIZING, RESOLVING_INTENT, NEEDS_CLARIFICATION,
 *    CONFIRMING, EXECUTING_TOOL, SPEAKING_CONFIRMATION, ACTION_FAILED, OFFLINE, CANCELLED
 * 2. Constrained Tool Allowlist (19 tools from VOICE_TOOL_ALLOWLIST).
 * 3. Minimal context fed to Gemma (allowed choices, current slots, no secrets).
 * 4. Server-side validation of tool calls, arguments, enums, and curriculum topics.
 * 5. Slot tracking: classLevel, subject, topic, language, teacherProfile, learningMode, voicePreference.
 * 6. Idempotency keys (requestId) preventing duplicate tool executions.
 * 7. Truthful confirmations: Acknowledge only after successful deterministic execution.
 * 8. Shared state compatibility with existing dashboard & lesson engines.
 * 9. Child-safe language and confirmation gating on confirm_and_start.
 */

"use strict";

const crypto = require("crypto");
const { agnes } = require("./agnes");
const {
  VOICE_TOOL_ALLOWLIST,
  SUPPORTED_LANGUAGE_CODES,
  validateVoiceIntent,
  validateVoiceToolRequest,
  validateVoiceToolResult,
} = require("../schemas/extension");
const {
  OPTION_LETTERS,
  describeWhiteboardData,
  matchQuizOption,
  formatQuizSpokenPrompt,
} = require("./lessonVoiceNavigator");

// Curriculum definitions for validation
const CURRICULUM = {
  Math: {
    topics: {
      1: ["Counting 1 to 100", "Shapes Around Us", "Simple Addition", "Simple Subtraction"],
      2: ["Two-Digit Addition", "Two-Digit Subtraction", "Skip Counting", "Telling Time"],
      3: ["Multiplication Tables", "Division Basics", "Fractions Introduction", "Money and Change"],
      4: ["Long Division", "Fractions and Decimals", "Perimeter and Area", "Factors and Multiples"],
    },
  },
  Science: {
    topics: {
      1: ["The Solar System", "My Body", "Animals Around Us", "Plants Around Us", "Day and Night"],
      2: ["The Solar System", "Food and Nutrition", "Water and Its Uses", "Weather and Seasons", "Living and Non-Living Things"],
      3: ["The Solar System", "States of Matter", "Parts of a Plant", "Our Environment"],
      4: ["The Solar System", "Light and Shadows", "Force and Motion", "The Human Digestive System", "Air and Water Cycle"],
    },
  },
  English: {
    topics: {
      1: ["The Alphabet and Sounds", "Naming Words (Nouns)", "Rhyming Words", "Simple Sentences"],
      2: ["Action Words (Verbs)", "Describing Words (Adjectives)", "Opposites", "Story Time: Comprehension"],
      3: ["Tenses Introduction", "Pronouns", "Punctuation Marks", "Writing a Paragraph"],
      4: ["Prepositions", "Conjunctions", "Letter Writing", "Reading Comprehension"],
    },
  },
  "Social Studies": {
    topics: {
      1: ["My Family", "My School", "Festivals We Celebrate", "People Who Help Us"],
      2: ["Our Neighbourhood", "Means of Transport", "Our National Symbols", "Good Habits and Manners"],
      3: ["Maps and Directions", "Our Country India", "The Continents and Oceans", "Early Humans"],
      4: ["States of India", "Our Government", "Natural Resources", "Great Leaders of India"],
    },
  },
};

const TEACHER_PROFILES = [
  { name: "Miss Ananya", voiceGender: "female", orpheusVoice: "tara" },
  { name: "Mr. Vikram", voiceGender: "male", orpheusVoice: "leo" },
  { name: "Miss Sarah", voiceGender: "female", orpheusVoice: "jess" },
];

const LEARNING_MODES = ["Standard", "Captions", "Voice-first"];

// Agent States enum
const AGENT_STATES = {
  IDLE: "IDLE",
  LISTENING: "LISTENING",
  RECOGNIZING: "RECOGNIZING",
  RESOLVING_INTENT: "RESOLVING_INTENT",
  NEEDS_CLARIFICATION: "NEEDS_CLARIFICATION",
  CONFIRMING: "CONFIRMING",
  EXECUTING_TOOL: "EXECUTING_TOOL",
  SPEAKING_CONFIRMATION: "SPEAKING_CONFIRMATION",
  ACTION_FAILED: "ACTION_FAILED",
  OFFLINE: "OFFLINE",
  CANCELLED: "CANCELLED",
};

class VoiceSetupAgent {
  constructor(agnesClient = agnes) {
    this.agnes = agnesClient;
    this.processedRequests = new Map(); // requestId -> result (idempotency cache)
  }

  /**
   * Initialize a default slot record for a new learner setup session.
   */
  createDefaultSlots(initial = {}) {
    return {
      classLevel: initial.classLevel || 4,
      subject: initial.subject || "Science",
      topic: initial.topic || "The Solar System",
      language: initial.language || "en-IN",
      teacherProfile: initial.teacherProfile || TEACHER_PROFILES[0],
      learningMode: initial.learningMode || "Standard",
      voicePreference: initial.voicePreference || { pace: 0.85, persona: "meera" },
      confirmed: false,
    };
  }

  /**
   * Process a learner voice input or tool request deterministically.
   *
   * @param {object} params
   * @param {string} [params.transcript]       - Recognized final text
   * @param {string} [params.tool]             - Direct tool request
   * @param {object} [params.arguments]        - Tool arguments
   * @param {object} [params.slots]            - Current setup slots
   * @param {string} [params.currentState]     - Current agent state
   * @param {string} [params.requestId]        - Idempotency key
   * @param {boolean} [params.confirmed]       - Confirmation flag
   * @returns {Promise<object>}
   */
  async processInteraction(params = {}) {
    const requestId = params.requestId || `req-voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const sessionId = params.sessionId || `sess-voice-${Date.now()}`;
    const transcript = (params.transcript || "").trim();
    let slots = { ...this.createDefaultSlots(), ...(params.slots || {}) };
    let state = params.currentState || AGENT_STATES.IDLE;
    const confirmed = Boolean(params.confirmed);

    // 1. Idempotency Check: if this requestId was already processed, return cached outcome
    if (this.processedRequests.has(requestId)) {
      return this.processedRequests.get(requestId);
    }

    // 2. Cancellation Check
    if (transcript.toLowerCase() === "cancel" || transcript.toLowerCase() === "stop") {
      const outcome = {
        state: AGENT_STATES.CANCELLED,
        slots,
        spokenConfirmation: "Setup cancelled. You can start anytime or use the screen controls.",
        caption: "Setup cancelled. You can start anytime or use the screen controls.",
        requestId,
      };
      this.processedRequests.set(requestId, outcome);
      return outcome;
    }

    // 3. Direct Tool Invocation vs. Intent Resolution via Agnes
    let toolName = params.tool;
    let toolArgs = params.arguments || {};

    if (!toolName && transcript) {
      state = AGENT_STATES.RESOLVING_INTENT;
      const resolved = await this._resolveIntentWithAgnes(transcript, slots);

      if (resolved.needsClarification) {
        const outcome = {
          state: AGENT_STATES.NEEDS_CLARIFICATION,
          slots,
          clarificationPrompt: resolved.clarificationPrompt,
          spokenConfirmation: resolved.clarificationPrompt,
          caption: resolved.clarificationPrompt,
          requestId,
        };
        this.processedRequests.set(requestId, outcome);
        return outcome;
      }

      toolName = resolved.tool;
      toolArgs = resolved.args;
    }

    // 4. Fallback if no tool could be matched
    if (!toolName) {
      const outcome = {
        state: AGENT_STATES.NEEDS_CLARIFICATION,
        slots,
        spokenConfirmation: "I didn't quite catch that. Would you like to pick Class 1, 2, 3, or 4?",
        caption: "I didn't quite catch that. Would you like to pick Class 1, 2, 3, or 4?",
        requestId,
      };
      this.processedRequests.set(requestId, outcome);
      return outcome;
    }

    // 5. Tool Validation against Allowlist & Schema
    state = AGENT_STATES.EXECUTING_TOOL;
    const toolReq = {
      requestId,
      sessionId,
      actor: "learner",
      tool: toolName,
      arguments: toolArgs,
      confirmed,
      timestampMs: Date.now(),
    };

    const val = validateVoiceToolRequest(toolReq);
    if (!val.valid) {
      const errorMsg = `Tool '${toolName}' is not permitted or invalid: ${(val.errors || []).join(", ")}`;
      const outcome = {
        state: AGENT_STATES.ACTION_FAILED,
        slots,
        error: errorMsg,
        spokenConfirmation: "Sorry, that command is not allowed.",
        caption: "Sorry, that command is not allowed.",
        requestId,
      };
      this.processedRequests.set(requestId, outcome);
      return outcome;
    }

    // 6. Deterministic Tool Execution
    const execution = this._executeTool(toolName, toolArgs, slots, confirmed);

    if (!execution.success) {
      const outcome = {
        state: AGENT_STATES.ACTION_FAILED,
        slots, // preserve previous valid state
        error: execution.error,
        spokenConfirmation: execution.spokenMessage || "I couldn't set that option. Let's try again.",
        caption: execution.spokenMessage || "I couldn't set that option. Let's try again.",
        requestId,
      };
      this.processedRequests.set(requestId, outcome);
      return outcome;
    }

    // 7. Update Slots from Execution
    slots = execution.updatedSlots;

    // 8. Handle Confirmation Stage for Consequential Action (confirm_and_start)
    if (toolName === "confirm_and_start" && !confirmed) {
      const outcome = {
        state: AGENT_STATES.CONFIRMING,
        slots,
        requiresConfirmation: true,
        spokenConfirmation: `You're ready for Class ${slots.classLevel} ${slots.subject} on ${slots.topic} with ${slots.teacherProfile.name}. Shall we start the class?`,
        caption: `You're ready for Class ${slots.classLevel} ${slots.subject} on ${slots.topic} with ${slots.teacherProfile.name}. Shall we start the class?`,
        requestId,
      };
      this.processedRequests.set(requestId, outcome);
      return outcome;
    }

    // 9. Success Transition
    const outcome = {
      state: AGENT_STATES.SPEAKING_CONFIRMATION,
      slots,
      toolResult: {
        requestId,
        tool: toolName,
        status: "success",
        data: execution.data,
      },
      spokenConfirmation: execution.spokenMessage,
      caption: execution.spokenMessage,
      requestId,
    };

    // Store in idempotency cache
    this.processedRequests.set(requestId, outcome);
    return outcome;
  }

  /**
   * Internal deterministic tool executor.
   */
  _executeTool(tool, args, currentSlots, confirmed) {
    const slots = { ...currentSlots };

    switch (tool) {
      case "get_setup_options":
        return {
          success: true,
          updatedSlots: slots,
          data: {
            classes: [1, 2, 3, 4],
            subjects: Object.keys(CURRICULUM),
            modes: LEARNING_MODES,
            languages: SUPPORTED_LANGUAGE_CODES,
            teachers: TEACHER_PROFILES.map((t) => t.name),
          },
          spokenMessage: "Here are your available subjects and classes.",
        };

      case "set_class": {
        const cls = parseInt(args.classLevel ?? args.class, 10);
        if (![1, 2, 3, 4].includes(cls)) {
          return { success: false, error: `Invalid class level ${cls}. Must be 1, 2, 3, or 4.` };
        }
        slots.classLevel = cls;
        // Verify topic is still valid for new class
        const allowedTopics = CURRICULUM[slots.subject]?.topics[cls] || [];
        if (!allowedTopics.some((t) => t.toLowerCase().includes(slots.topic.toLowerCase()))) {
          slots.topic = allowedTopics[0] || "Introduction";
        }
        return {
          success: true,
          updatedSlots: slots,
          data: { classLevel: cls, topic: slots.topic },
          spokenMessage: `Set to Class ${cls}.`,
        };
      }

      case "set_subject": {
        const sub = Object.keys(CURRICULUM).find(
          (k) => k.toLowerCase() === String(args.subject || "").trim().toLowerCase()
        );
        if (!sub) {
          return {
            success: false,
            error: `Subject '${args.subject}' not found in curriculum. Allowed: ${Object.keys(CURRICULUM).join(", ")}`,
            spokenMessage: `We offer Math, Science, English, and Social Studies. Which would you like?`,
          };
        }
        slots.subject = sub;
        slots.topic = CURRICULUM[sub].topics[slots.classLevel][0];
        return {
          success: true,
          updatedSlots: slots,
          data: { subject: sub, topic: slots.topic },
          spokenMessage: `Subject set to ${sub}. First topic is ${slots.topic}.`,
        };
      }

      case "set_topic": {
        const topicQuery = String(args.topic || "").trim().toLowerCase();
        const availableTopics = CURRICULUM[slots.subject]?.topics[slots.classLevel] || [];
        const match = availableTopics.find((t) => t.toLowerCase().includes(topicQuery));

        if (!match) {
          return {
            success: false,
            error: `Topic '${args.topic}' is not in Class ${slots.classLevel} ${slots.subject}.`,
            spokenMessage: `I couldn't find '${args.topic}' in Class ${slots.classLevel} ${slots.subject}. Topics include: ${availableTopics.slice(0, 3).join(", ")}.`,
          };
        }
        slots.topic = match;
        return {
          success: true,
          updatedSlots: slots,
          data: { topic: match },
          spokenMessage: `Topic set to ${match}.`,
        };
      }

      case "set_language": {
        const lang = String(args.language || "").trim();
        if (!SUPPORTED_LANGUAGE_CODES.includes(lang)) {
          return {
            success: false,
            error: `Language code '${lang}' not supported.`,
            spokenMessage: "Please choose a supported language like English or Hindi.",
          };
        }
        slots.language = lang;
        return {
          success: true,
          updatedSlots: slots,
          data: { language: lang },
          spokenMessage: `Language set to ${lang}.`,
        };
      }

      case "set_teacher_profile": {
        const nameQuery = String(args.teacherName || args.name || "").toLowerCase();
        const profile = TEACHER_PROFILES.find((t) => t.name.toLowerCase().includes(nameQuery));
        if (!profile) {
          return {
            success: false,
            error: `Teacher '${args.teacherName}' not found.`,
            spokenMessage: "Our teachers are Miss Ananya, Mr. Vikram, and Miss Sarah.",
          };
        }
        slots.teacherProfile = profile;
        return {
          success: true,
          updatedSlots: slots,
          data: { teacherProfile: profile },
          spokenMessage: `Your teacher is ${profile.name}.`,
        };
      }

      case "set_learning_mode": {
        const modeQuery = String(args.mode || "").trim().toLowerCase();
        const mode = LEARNING_MODES.find((m) => m.toLowerCase() === modeQuery);
        if (!mode) {
          return {
            success: false,
            error: `Mode '${args.mode}' invalid. Allowed: ${LEARNING_MODES.join(", ")}`,
          };
        }
        slots.learningMode = mode;
        return {
          success: true,
          updatedSlots: slots,
          data: { learningMode: mode },
          spokenMessage: `Learning mode set to ${mode}.`,
        };
      }

      case "set_voice_preferences": {
        const pace = parseFloat(args.pace);
        const safePace = isNaN(pace) ? 0.85 : Math.min(1.5, Math.max(0.5, pace));
        slots.voicePreference = {
          ...slots.voicePreference,
          pace: safePace,
          persona: args.persona || slots.voicePreference.persona,
        };
        return {
          success: true,
          updatedSlots: slots,
          data: { voicePreference: slots.voicePreference },
          spokenMessage: `Speech pace set to ${safePace}.`,
        };
      }

      case "get_current_setup":
        return {
          success: true,
          updatedSlots: slots,
          data: slots,
          spokenMessage: `Current setup: Class ${slots.classLevel} ${slots.subject}, topic ${slots.topic}, with ${slots.teacherProfile.name}.`,
        };

      case "confirm_and_start": {
        if (!confirmed) {
          return {
            success: true, // triggers confirmation state in caller
            updatedSlots: slots,
            data: { requiresConfirmation: true },
            spokenMessage: "Please confirm to start the lesson.",
          };
        }
        slots.confirmed = true;
        return {
          success: true,
          updatedSlots: slots,
          data: { ready: true, launchConfig: slots },
          spokenMessage: "Starting your lesson now! Have a great time learning.",
        };
      }

      // Lesson interaction tools
      case "pause_lesson":
        return {
          success: true,
          updatedSlots: slots,
          data: { action: "pause" },
          spokenMessage: "Class paused. Take your time.",
        };

      case "resume_lesson":
        return {
          success: true,
          updatedSlots: slots,
          data: { action: "resume" },
          spokenMessage: "Resuming class! Welcome back.",
        };

      case "repeat_last_explanation":
        return {
          success: true,
          updatedSlots: slots,
          data: { action: "repeat" },
          spokenMessage: "Repeating the last explanation.",
        };

      case "set_speech_pace": {
        const pace = Math.min(1.4, Math.max(0.65, parseFloat(args.pace || "0.85")));
        slots.voicePreference.pace = pace;
        return {
          success: true,
          updatedSlots: slots,
          data: { pace },
          spokenMessage: `Speech pace adjusted to ${pace}x.`,
        };
      }

      case "explain_more_simply":
        return {
          success: true,
          updatedSlots: slots,
          data: { action: "simplify" },
          spokenMessage: "Let me explain that in a simpler way.",
        };

      case "describe_whiteboard": {
        const boardData = describeWhiteboardData({
          board: args.board,
          boardAnim: args.boardAnim,
          boardSteps: args.boardSteps,
          phase: args.phase,
          segmentHeading: args.segmentHeading,
        });
        return {
          success: true,
          updatedSlots: slots,
          data: { action: "describe_board", ...boardData },
          spokenMessage: boardData.text,
        };
      }

      case "read_quiz_question": {
        const question = args.question || "Current question";
        const options = Array.isArray(args.options) ? args.options : [];
        const prompt = options.length > 0
          ? formatQuizSpokenPrompt(question, options)
          : `Quiz question: ${question}.`;
        return {
          success: true,
          updatedSlots: slots,
          data: { action: "read_quiz", question, options },
          spokenMessage: prompt,
        };
      }

      case "select_quiz_option": {
        const options = Array.isArray(args.options) ? args.options : [];
        if (options.length > 0 && (args.choice || args.transcript)) {
          const match = matchQuizOption(args.choice || args.transcript, options);
          if (match.status === "MATCHED") {
            return {
              success: true,
              updatedSlots: slots,
              data: {
                optionIndex: match.selectedIndex,
                optionLetter: match.optionLetter,
                optionText: match.optionText,
              },
              spokenMessage: `Selected Option ${match.optionLetter}: ${match.optionText}.`,
            };
          }
          if (match.status === "AMBIGUOUS") {
            return {
              success: false,
              ambiguous: true,
              matchedIndices: match.matchedIndices,
              spokenMessage: `I heard that, but it matches multiple choices. Please say Option A, Option B, Option C, or Option D.`,
            };
          }
        }
        const optionIndex = parseInt(args.optionIndex ?? args.choice ?? 0, 10);
        return {
          success: true,
          updatedSlots: slots,
          data: { optionIndex },
          spokenMessage: `Selected option ${optionIndex + 1}.`,
        };
      }

      case "get_current_lesson_status":
        return {
          success: true,
          updatedSlots: slots,
          data: { topic: slots.topic, classLevel: slots.classLevel },
          spokenMessage: `We are studying ${slots.topic} in Class ${slots.classLevel}.`,
        };

      default:
        return {
          success: false,
          error: `Unknown tool '${tool}'`,
        };
    }
  }

  /**
   * Intent resolver using Gemma with deterministic fallback.
   */
  async _resolveIntentWithAgnes(transcript, slots) {
    const text = transcript.toLowerCase();

    // Deterministic rule-based shortcut for common direct commands
    if (text.includes("pause") || text.includes("wait a minute") || text.includes("hold on")) {
      return { tool: "pause_lesson", args: {} };
    }
    if (text.includes("resume") || text.includes("continue") || text.includes("keep going")) {
      return { tool: "resume_lesson", args: {} };
    }
    if (text.includes("start") || text.includes("begin") || text.includes("ready")) {
      return { tool: "confirm_and_start", args: {} };
    }
    if (text.includes("repeat") || text.includes("say again") || text.includes("one more time")) {
      return { tool: "repeat_last_explanation", args: {} };
    }
    if (text.includes("simpler") || text.includes("more simply") || text.includes("easier") || text.includes("simplify")) {
      return { tool: "explain_more_simply", args: {} };
    }
    if (text.includes("board") || text.includes("whiteboard") || text.includes("diagram") || text.includes("describe")) {
      return { tool: "describe_whiteboard", args: {} };
    }
    if (text.includes("question") || text.includes("quiz") || text.includes("choices")) {
      return { tool: "read_quiz_question", args: {} };
    }
    if (text.match(/option\s*[a-f]/i) || text.match(/choice\s*[a-f]/i) || text.match(/^([a-d])$/i)) {
      const match = text.match(/(?:option|choice)?\s*([a-f])\b/i);
      const letter = match ? match[1].toUpperCase() : "A";
      const idx = OPTION_LETTERS.indexOf(letter);
      return { tool: "select_quiz_option", args: { choice: text, optionIndex: idx >= 0 ? idx : 0 } };
    }
    if (text.includes("slower") || text.includes("slow down") || text.includes("talk slower")) {
      return { tool: "set_speech_pace", args: { pace: 0.75 } };
    }
    if (text.includes("faster") || text.includes("speed up") || text.includes("talk faster")) {
      return { tool: "set_speech_pace", args: { pace: 1.1 } };
    }
    if (text.includes("status") || text.includes("where are we") || text.includes("what are we learning")) {
      return { tool: "get_current_lesson_status", args: {} };
    }

    const classMatch = text.match(/class\s*([1-4])/i) || text.match(/grade\s*([1-4])/i);
    if (classMatch) {
      return { tool: "set_class", args: { classLevel: parseInt(classMatch[1], 10) } };
    }

    if (text.includes("math")) return { tool: "set_subject", args: { subject: "Math" } };
    if (text.includes("science")) return { tool: "set_subject", args: { subject: "Science" } };
    if (text.includes("english")) return { tool: "set_subject", args: { subject: "English" } };
    if (text.includes("social studies")) return { tool: "set_subject", args: { subject: "Social Studies" } };

    if (text.includes("solar system") || text.includes("planets")) {
      return { tool: "set_topic", args: { topic: "The Solar System" } };
    }

    // Call Gemma for semantic tool resolution if client is live
    if (this.agnes && typeof this.agnes.generateJSON === "function") {
      try {
        const prompt = `You are the Vidhyadhirsti Voice Setup Agent.
Given a primary school learner's voice command: "${transcript}"
Current setup: Class ${slots.classLevel}, Subject ${slots.subject}, Topic: ${slots.topic}
Allowed tools: [${VOICE_TOOL_ALLOWLIST.join(", ")}]

Respond with JSON:
{
  "tool": "<one allowed tool name from allowlist>",
  "args": { ... },
  "confidence": 0.95
}`;
        const response = await this.agnes.generateJSON(prompt, { timeout: 3000 });
        if (response && VOICE_TOOL_ALLOWLIST.includes(response.tool)) {
          return { tool: response.tool, args: response.args || {} };
        }
      } catch (_) {
        // Fall back to clarification
      }
    }

    return {
      needsClarification: true,
      clarificationPrompt: "I didn't quite understand that. Would you like to choose your class, subject, or topic?",
    };
  }
}

module.exports = {
  VoiceSetupAgent,
  AGENT_STATES,
  CURRICULUM,
  TEACHER_PROFILES,
  LEARNING_MODES,
};
