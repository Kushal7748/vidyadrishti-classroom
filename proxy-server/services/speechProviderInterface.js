/**
 * E01 — Speech Provider Interface (Server-Only)
 *
 * Defines the provider adapter contract for speech synthesis and recognition.
 * Sarvam is a provider adapter — presentation components must not import it directly.
 *
 * All implementations of this interface must:
 *  - Keep API keys server-side only
 *  - Return structured results conforming to extension.js schemas
 *  - Support health/capability discovery
 *  - Never expose secrets to the client or logs
 */

"use strict";

/**
 * Abstract base class / interface contract for speech providers.
 * Each concrete provider (SarvamProvider, OrpheusProvider, BrowserTTSProvider)
 * must implement all methods below.
 *
 * This file defines the interface only. No live calls are made here.
 */
class SpeechProviderInterface {
  /**
   * Synthesize text to audio.
   * @param {object} params
   * @param {string} params.text            - Normalized source text (pre-chunked)
   * @param {string} params.language        - BCP-47 language code e.g. "en-IN"
   * @param {string} [params.voiceId]       - Provider-specific persona/voice ID
   * @param {number} [params.pace]          - Speech pace within provider bounds
   * @param {string} [params.requestId]     - Idempotency / tracing ID
   * @param {string} [params.utteranceId]   - Caption event correlation ID
   * @param {number} [params.chunkIndex]    - Position of this chunk in a multi-chunk narration
   * @param {number} [params.totalChunks]   - Total chunks for this utterance
   * @returns {Promise<SpeechSynthesisResult>}
   */
  async synthesize(params) {
    throw new Error("SpeechProviderInterface.synthesize() not implemented");
  }

  /**
   * Open a streaming speech recognition session.
   * @param {object} params
   * @param {string} [params.languageHint]  - BCP-47 language hint
   * @param {string[]} [params.keyterms]    - Curriculum terms to hint recognition
   * @param {string} [params.requestId]     - Idempotency ID for this session open
   * @returns {Promise<RecognitionSession>}  - Contains sessionId for subsequent calls
   */
  async openRecognitionStream(params) {
    throw new Error("SpeechProviderInterface.openRecognitionStream() not implemented");
  }

  /**
   * Close an active recognition session.
   * @param {string} sessionId
   * @returns {Promise<void>}
   */
  async closeRecognitionStream(sessionId) {
    throw new Error("SpeechProviderInterface.closeRecognitionStream() not implemented");
  }

  /**
   * Check provider availability and latency.
   * @returns {Promise<{ healthy: boolean, latencyMs: number, provider: string, error?: string }>}
   */
  async healthCheck() {
    throw new Error("SpeechProviderInterface.healthCheck() not implemented");
  }

  /**
   * Return provider capability metadata.
   * @returns {Promise<ProviderCapabilities>}
   */
  async capabilities() {
    throw new Error("SpeechProviderInterface.capabilities() not implemented");
  }
}

/**
 * @typedef {object} ProviderCapabilities
 * @property {string}   provider            - Provider name e.g. "sarvam", "orpheus"
 * @property {boolean}  supportsTTS         - Whether TTS is available
 * @property {boolean}  supportsSTT         - Whether STT is available
 * @property {boolean}  supportsStreaming    - Whether realtime streaming STT is available
 * @property {string[]} supportedLanguages  - Language codes this provider handles
 * @property {string[]} availableVoiceIds   - Known persona IDs (not validated live, indicative)
 * @property {number}   maxTextChars        - Max synthesis text length
 * @property {number}   paceMin             - Minimum pace multiplier
 * @property {number}   paceMax             - Maximum pace multiplier
 * @property {string}   modelVersion        - Provider model version string
 */

/**
 * Provider registry — maps provider names to adapter instances.
 * Populated at boot by proxy.js after loading adapters.
 */
const _providerRegistry = {};

/**
 * Register a provider adapter under a named key.
 * @param {string} name - "sarvam", "orpheus", "browser"
 * @param {SpeechProviderInterface} adapter
 */
function registerProvider(name, adapter) {
  if (!(adapter instanceof SpeechProviderInterface)) {
    throw new Error(`Provider '${name}' must extend SpeechProviderInterface`);
  }
  _providerRegistry[name] = adapter;
}

/**
 * Retrieve a registered provider by name.
 * @param {string} name
 * @returns {SpeechProviderInterface}
 */
function getProvider(name) {
  const p = _providerRegistry[name];
  if (!p) throw new Error(`Speech provider '${name}' not registered`);
  return p;
}

/**
 * List registered provider names.
 * @returns {string[]}
 */
function listProviders() {
  return Object.keys(_providerRegistry);
}

/**
 * Provider priority order for automatic selection.
 * Configured via VOICE_PROVIDER_ORDER env var (comma-separated).
 */
const PROVIDER_ORDER = (process.env.VOICE_PROVIDER_ORDER || "sarvam,orpheus,browser")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/**
 * Select the first healthy provider from the priority list.
 * Falls back down the chain silently, logging the switch reason.
 * @returns {Promise<{ provider: SpeechProviderInterface, name: string }>}
 */
async function selectProvider() {
  for (const name of PROVIDER_ORDER) {
    if (!_providerRegistry[name]) continue;
    try {
      const result = await _providerRegistry[name].healthCheck();
      if (result.healthy) {
        return { provider: _providerRegistry[name], name };
      }
    } catch {
      // continue to next
    }
  }
  throw new Error(
    `No healthy speech provider available. Checked: [${PROVIDER_ORDER.join(", ")}]`
  );
}

module.exports = {
  SpeechProviderInterface,
  registerProvider,
  getProvider,
  listProviders,
  selectProvider,
  PROVIDER_ORDER,
};
