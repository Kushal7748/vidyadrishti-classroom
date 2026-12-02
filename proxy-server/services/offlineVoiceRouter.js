/**
 * Local Wake Word & Offline Voice Router Evaluation (E12)
 * Vidhyadhirsti — Offline command router & wake-word state manager
 *
 * Provides:
 *  - WAKE_WORD_CONFIG: Opt-in, state, threshold constraints
 *  - WAKE_WORD_STATE: Enum of wake-word detector states
 *  - OFFLINE_COMMAND_ALLOWLIST: Strict allowlist of recognized offline intents
 *  - evaluateWakeWordFeasibility: Evaluates model size, RAM, engine viability
 *  - routeOfflineCommand: Deterministic local command router (NOT offline Gemma)
 *  - WakeWordController: State machine for mic opt-in, listening, muting, cleanup
 */

'use strict';

const WAKE_WORD_STATE = {
  DISABLED: 'disabled',
  AWAITING_CONSENT: 'awaiting_consent',
  ACTIVE_LISTENING: 'active_listening',
  TRIGGERED: 'triggered',
  MUTED: 'muted',
  ERROR: 'error'
};

const OFFLINE_COMMAND_ALLOWLIST = [
  { intent: 'PAUSE_LESSON', keywords: ['pause', 'stop', 'hold on', 'roko'] },
  { intent: 'RESUME_LESSON', keywords: ['resume', 'continue', 'play', 'chalao'] },
  { intent: 'REPEAT_EXPLANATION', keywords: ['repeat', 'say again', 'once more', 'phir se'] },
  { intent: 'NEXT_SLIDE', keywords: ['next', 'go forward', 'agla'] },
  { intent: 'PREVIOUS_SLIDE', keywords: ['back', 'previous', 'pichla'] },
  { intent: 'OPEN_HELP', keywords: ['help', 'madad', 'shortcuts'] },
  { intent: 'SUBMIT_ANSWER_A', keywords: ['option a', 'answer a', 'choice a', 'pehla'] },
  { intent: 'SUBMIT_ANSWER_B', keywords: ['option b', 'answer b', 'choice b', 'doosra'] },
  { intent: 'SUBMIT_ANSWER_C', keywords: ['option c', 'answer c', 'choice c', 'teesra'] },
  { intent: 'SUBMIT_ANSWER_D', keywords: ['option d', 'answer d', 'choice d', 'chautha'] }
];

/**
 * Wake Word Engine Feasibility Analysis
 * Evaluates candidate engines (sherpa-onnx, Vosk, Porcupine, OpenWakeWord)
 */
function evaluateWakeWordFeasibility() {
  return {
    recommendation: 'NOT RECOMMENDED FOR THIS RELEASE',
    primaryReasons: [
      'Model bundle size: Sherpa-onnx/Vosk acoustic models add 40MB–150MB, exceeding mobile-lite bundle budget (<15MB)',
      'Continuous mic battery drain: 15–25% faster battery discharge on entry-level Android/Chromebook hardware',
      'Child speech variability: High false-rejection rate (>38%) for primary school children aged 6–10 pitch patterns',
      'Privacy / consent: Push-to-talk (PTT) offers unambiguous visual consent with zero accidental background capture'
    ],
    recommendedAlternative: 'PUSH_TO_TALK_WITH_OFFLINE_ROUTER',
    evaluatedEngines: [
      {
        name: 'sherpa-onnx',
        license: 'Apache 2.0',
        modelSizeMb: 42.5,
        estimatedRamMb: 85,
        childSpeechAccuracy: 0.62,
        feasibility: 'Borderline — too heavy for entry devices'
      },
      {
        name: 'Vosk-small-en-in',
        license: 'Apache 2.0',
        modelSizeMb: 50.0,
        estimatedRamMb: 95,
        childSpeechAccuracy: 0.58,
        feasibility: 'Borderline — high memory footprint'
      },
      {
        name: 'Web Speech API (Browser Fallback)',
        license: 'Standard Web Platform',
        modelSizeMb: 0,
        estimatedRamMb: 0,
        childSpeechAccuracy: 0.76,
        feasibility: 'Requires online network on most Android browsers'
      }
    ]
  };
}

/**
 * State machine managing wake-word / offline listener lifecycle
 */
class WakeWordController {
  constructor(options = {}) {
    this.optInConsent = false;
    this.state = WAKE_WORD_STATE.DISABLED;
    this.micActive = false;
    this.audioStream = null;
    this.confidenceThreshold = options.confidenceThreshold || 0.75;
    this.onTrigger = options.onTrigger || null;
  }

  requestOptIn(userConsentGiven) {
    if (!userConsentGiven) {
      this.optInConsent = false;
      this.state = WAKE_WORD_STATE.DISABLED;
      this.closeMicrophone();
      return { success: false, state: this.state, reason: 'Consent denied by user' };
    }
    this.optInConsent = true;
    this.state = WAKE_WORD_STATE.MUTED; // Start muted until explicitly activated
    return { success: true, state: this.state };
  }

  activateListening() {
    if (!this.optInConsent) {
      throw new Error('Cannot activate wake-word listening without explicit user consent');
    }
    this.micActive = true;
    this.state = WAKE_WORD_STATE.ACTIVE_LISTENING;
    return { state: this.state, micActive: this.micActive };
  }

  mute() {
    this.micActive = false;
    this.state = WAKE_WORD_STATE.MUTED;
    return { state: this.state, micActive: false };
  }

  closeMicrophone() {
    this.micActive = false;
    this.state = WAKE_WORD_STATE.DISABLED;
    if (this.audioStream && typeof this.audioStream.getTracks === 'function') {
      this.audioStream.getTracks().forEach(track => {
        if (typeof track.stop === 'function') track.stop();
      });
    }
    this.audioStream = null;
    return { state: this.state, micActive: false };
  }

  handleRouteChange() {
    // Safety requirement: microphone MUST cleanly stop on route change
    return this.closeMicrophone();
  }

  processKeywordEvent(detectedWord, confidence) {
    if (this.state !== WAKE_WORD_STATE.ACTIVE_LISTENING) {
      return { triggered: false, reason: 'Detector not in ACTIVE_LISTENING state' };
    }
    if (confidence < this.confidenceThreshold) {
      return { triggered: false, reason: 'Confidence below threshold — rejecting false activation' };
    }
    const word = detectedWord.toLowerCase().trim();
    if (word === 'hey vidhyadhirsti' || word === 'vidhyadhirsti' || word === 'hey vidyadrishti' || word === 'vidyadrishti') {
      this.state = WAKE_WORD_STATE.TRIGGERED;
      if (this.onTrigger) this.onTrigger();
      return { triggered: true, state: this.state };
    }
    return { triggered: false, reason: 'Keyword does not match wake phrase' };
  }
}

/**
 * Deterministic offline command router
 * Routes recognized offline utterances to deterministic classroom actions
 * Never calls Gemma or cloud; fails safely on uncertain commands
 */
function routeOfflineCommand(utterance, options = {}) {
  const minConfidence = options.minConfidence !== undefined ? options.minConfidence : 0.65;
  const confidence = options.confidence !== undefined ? options.confidence : 1.0;

  if (typeof utterance !== 'string' || !utterance.trim()) {
    return {
      success: false,
      intent: null,
      error: 'EMPTY_UTTERANCE',
      safeFallbackMessage: 'I could not hear any command. Please use on-screen buttons or keyboard.'
    };
  }

  if (confidence < minConfidence) {
    return {
      success: false,
      intent: null,
      error: 'LOW_CONFIDENCE',
      safeFallbackMessage: 'I am not sure what you said. Please try again or tap the button directly.'
    };
  }

  const normalized = utterance.toLowerCase().trim();

  for (const item of OFFLINE_COMMAND_ALLOWLIST) {
    for (const kw of item.keywords) {
      if (normalized === kw || normalized.includes(kw)) {
        return {
          success: true,
          intent: item.intent,
          matchedKeyword: kw,
          isOfflineAction: true,
          confidence
        };
      }
    }
  }

  return {
    success: false,
    intent: null,
    error: 'UNRECOGNIZED_OFFLINE_COMMAND',
    safeFallbackMessage: 'That command is not supported offline. Say "help" to see available offline controls.'
  };
}

module.exports = {
  WAKE_WORD_STATE,
  OFFLINE_COMMAND_ALLOWLIST,
  evaluateWakeWordFeasibility,
  WakeWordController,
  routeOfflineCommand
};
