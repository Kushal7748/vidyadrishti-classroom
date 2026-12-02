/**
 * E01 — Null (Stub) Speech Provider
 *
 * A safe stub that implements the full SpeechProviderInterface.
 * Used when no live provider is configured, or during testing.
 * Returns structured errors/null results without making network calls.
 *
 * Replace or supplement with SarvamProvider in E02.
 */

"use strict";

const { SpeechProviderInterface } = require("./speechProviderInterface");
const { SUPPORTED_LANGUAGE_CODES } = require("../schemas/extension");

class NullSpeechProvider extends SpeechProviderInterface {
  constructor() {
    super();
    this.name = "null";
  }

  async synthesize(params) {
    return {
      requestId: params.requestId || "null-request",
      utteranceId: params.utteranceId || null,
      status: "failed",
      provider: "null",
      error: "NullSpeechProvider: no TTS provider configured. Set VOICE_PROVIDER_ORDER and configure a provider.",
      fallbackReason: "no_provider",
    };
  }

  async openRecognitionStream(params) {
    return {
      sessionId: `null-session-${Date.now()}`,
      requestId: params.requestId || null,
      languageHint: params.languageHint || null,
      status: "error",
      openedAt: Date.now(),
      errorCode: "NO_PROVIDER",
      errorMessage: "NullSpeechProvider: no STT provider configured.",
    };
  }

  async closeRecognitionStream(_sessionId) {
    // No-op
  }

  async healthCheck() {
    return {
      healthy: false,
      latencyMs: 0,
      provider: "null",
      error: "NullSpeechProvider: not a real provider",
    };
  }

  async capabilities() {
    return {
      provider: "null",
      supportsTTS: false,
      supportsSTT: false,
      supportsStreaming: false,
      supportedLanguages: SUPPORTED_LANGUAGE_CODES,
      availableVoiceIds: [],
      maxTextChars: 0,
      paceMin: 0.5,
      paceMax: 1.5,
      modelVersion: "null/0.0",
    };
  }
}

module.exports = { NullSpeechProvider };
