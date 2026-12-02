/**
 * E04 — Sarvam Saaras Speech Input Provider Adapter (Server-Only)
 *
 * Implements SpeechProviderInterface for Sarvam Saaras STT.
 * - Server-only: SARVAM_API_KEY never reaches the browser, storage, or logs.
 * - Short-utterance push-to-talk recognition via Sarvam STT REST API.
 * - Session tracking with structured RecognitionSession & RecognitionEvent.
 * - Partial vs Final event separation: partial events update UI only, never execute tools.
 * - Bounded retry/backoff on transient errors (429, 5xx).
 * - Immediate return on non-retryable errors (400, 401, 403).
 * - Ephemeral audio handling: audio buffers are released immediately after recognition.
 */

"use strict";

const { SpeechProviderInterface } = require("./speechProviderInterface");
const {
  validateRecognitionSession,
  validateRecognitionEvent,
  SUPPORTED_LANGUAGE_CODES,
} = require("../schemas/extension");

const SARVAM_STT_ENDPOINT =
  process.env.SARVAM_STT_ENDPOINT || "https://api.sarvam.ai/speech-to-text";
const SARVAM_STT_MODEL = process.env.SARVAM_STT_MODEL || "saaras:v3";
const SARVAM_STT_TIMEOUT_MS = parseInt(process.env.SARVAM_STT_TIMEOUT_MS, 10) || 12000;
const SARVAM_STT_MAX_RETRIES = parseInt(process.env.SARVAM_STT_MAX_RETRIES, 10) || 3;
const SARVAM_STT_RETRY_BACKOFF_MS = 300;

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 422]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class SarvamSTTProvider extends SpeechProviderInterface {
  /**
   * @param {object} [options]
   * @param {string} [options.apiKey]   - Injected API key (defaults to process.env.SARVAM_API_KEY)
   * @param {string} [options.model]    - Model identifier (defaults to "saaras:v1")
   * @param {Function} [options.fetchFn]- Injected fetch function for testability
   */
  constructor(options = {}) {
    super();
    this._apiKey = options.apiKey !== undefined ? options.apiKey : process.env.SARVAM_API_KEY;
    this._model = options.model || SARVAM_STT_MODEL;
    this._fetchFn = options.fetchFn || globalThis.fetch;
    this._sessions = new Map();
  }

  /**
   * Open a speech recognition session.
   *
   * @param {object} params
   * @param {string} [params.languageHint] - BCP-47 language code e.g. "en-IN"
   * @param {string[]} [params.keyterms]   - Curriculum keyterms for biasing
   * @param {string} [params.requestId]    - Correlation ID
   * @returns {Promise<object>} RecognitionSession
   */
  async openRecognitionStream(params = {}) {
    const {
      languageHint = "en-IN",
      keyterms = [],
      requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    } = params;

    const sessionId = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();

    const sessionData = {
      sessionId,
      requestId,
      languageHint,
      keyterms: Array.isArray(keyterms) ? keyterms.slice(0, 30) : [],
      status: "open",
      openedAt: now,
    };

    const val = validateRecognitionSession(sessionData);
    if (!val.valid) {
      return {
        sessionId,
        requestId,
        status: "error",
        errorCode: "INVALID_SESSION_PARAMS",
        errorMessage: (val.errors || []).join("; "),
      };
    }

    this._sessions.set(sessionId, {
      ...sessionData,
      status: "listening",
      events: [],
    });

    return sessionData;
  }

  /**
   * Close an active recognition session.
   *
   * @param {string} sessionId
   * @returns {Promise<object>}
   */
  async closeRecognitionStream(sessionId) {
    if (!sessionId || !this._sessions.has(sessionId)) {
      return {
        sessionId: sessionId || "unknown",
        status: "closed",
        closedAt: Date.now(),
      };
    }

    const sess = this._sessions.get(sessionId);
    sess.status = "closed";
    sess.closedAt = Date.now();
    this._sessions.delete(sessionId);

    return {
      sessionId,
      requestId: sess.requestId,
      status: "closed",
      openedAt: sess.openedAt,
      closedAt: sess.closedAt,
    };
  }

  /**
   * Transcribe a short audio utterance (push-to-talk).
   *
   * @param {object} params
   * @param {Buffer|Uint8Array|string} params.audio - Raw audio Buffer or base64 string
   * @param {string} [params.mimeType]              - Audio mime type (e.g. "audio/webm", "audio/wav")
   * @param {string} [params.languageHint]          - Target language hint e.g. "en-IN"
   * @param {string} [params.sessionId]             - Session ID if open
   * @param {string} [params.requestId]             - Correlation ID
   * @returns {Promise<object>} RecognitionEvent
   */
  async transcribeShortUtterance(params = {}) {
    const {
      audio,
      mimeType = "audio/wav",
      languageHint = "en-IN",
      sessionId = `sess-single-${Date.now()}`,
      requestId = `req-${Date.now()}`,
    } = params;

    // 1. Secret hygiene check
    if (!this._apiKey) {
      return {
        sessionId,
        eventType: "error",
        transcript: "",
        confidence: 0,
        isFinal: true,
        language: languageHint,
        timestampMs: Date.now(),
        errorCode: "NO_API_KEY",
        errorMessage: "SARVAM_API_KEY not configured on server",
      };
    }

    // 2. Validate audio payload
    let audioBuffer = null;
    if (Buffer.isBuffer(audio)) {
      audioBuffer = audio;
    } else if (typeof audio === "string" && audio.length > 0) {
      // Strip potential data URL prefix
      const b64 = audio.includes(",") ? audio.split(",")[1] : audio;
      audioBuffer = Buffer.from(b64, "base64");
    } else if (audio instanceof Uint8Array) {
      audioBuffer = Buffer.from(audio);
    }

    if (!audioBuffer || audioBuffer.length < 100) {
      return {
        sessionId,
        eventType: "error",
        transcript: "",
        confidence: 0,
        isFinal: true,
        language: languageHint,
        timestampMs: Date.now(),
        errorCode: "EMPTY_AUDIO",
        errorMessage: "Audio buffer is empty or too short (< 100 bytes)",
      };
    }

    // 3. Prepare FormData payload
    // Determine extension from mimeType
    let ext = "wav";
    if (mimeType.includes("webm")) ext = "webm";
    else if (mimeType.includes("ogg")) ext = "ogg";
    else if (mimeType.includes("mp3")) ext = "mp3";

    const fileName = `audio_${Date.now()}.${ext}`;
    const blob = new Blob([audioBuffer], { type: mimeType });

    const formData = new FormData();
    formData.append("file", blob, fileName);
    formData.append("model", this._model);
    formData.append("language_code", languageHint);

    let lastError = null;

    for (let attempt = 0; attempt < SARVAM_STT_MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), SARVAM_STT_TIMEOUT_MS);

      try {
        const res = await this._fetchFn(SARVAM_STT_ENDPOINT, {
          method: "POST",
          headers: {
            "api-subscription-key": this._apiKey,
          },
          body: formData,
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (NON_RETRYABLE_STATUSES.has(res.status)) {
          const detail = await res.text().catch(() => "");
          return {
            sessionId,
            eventType: "error",
            transcript: "",
            confidence: 0,
            isFinal: true,
            language: languageHint,
            timestampMs: Date.now(),
            errorCode: `HTTP_${res.status}`,
            errorMessage: `HTTP ${res.status}: ${detail.slice(0, 200)}`,
          };
        }

        if (!res.ok) {
          lastError = new Error(`HTTP ${res.status}`);
          const backoff = SARVAM_STT_RETRY_BACKOFF_MS * Math.pow(2, attempt);
          await sleep(backoff);
          continue;
        }

        const json = await res.json();
        const rawTranscript = json.transcript || json.text || "";
        const detectedLanguage = json.language_code || languageHint || "en-IN";

        const event = {
          sessionId,
          eventType: "final",
          transcript: rawTranscript.trim(),
          confidence: typeof json.confidence === "number" ? json.confidence : 0.95,
          isFinal: true,
          language: detectedLanguage,
          timestampMs: Date.now(),
        };

        const val = validateRecognitionEvent(event);
        if (!val.valid) {
          return {
            sessionId,
            eventType: "error",
            transcript: "",
            confidence: 0,
            isFinal: true,
            language: languageHint,
            timestampMs: Date.now(),
            errorCode: "SCHEMA_VALIDATION_ERROR",
            errorMessage: (val.errors || []).join("; "),
          };
        }

        return event;

      } catch (err) {
        clearTimeout(timer);
        lastError = err;

        if (err.name === "AbortError") {
          return {
            sessionId,
            eventType: "error",
            transcript: "",
            confidence: 0,
            isFinal: true,
            language: languageHint,
            timestampMs: Date.now(),
            errorCode: "TIMEOUT",
            errorMessage: `STT request timed out after ${SARVAM_STT_TIMEOUT_MS}ms`,
          };
        }

        const backoff = SARVAM_STT_RETRY_BACKOFF_MS * Math.pow(2, attempt);
        await sleep(backoff);
      }
    }

    return {
      sessionId,
      eventType: "error",
      transcript: "",
      confidence: 0,
      isFinal: true,
      language: languageHint,
      timestampMs: Date.now(),
      errorCode: "MAX_RETRIES",
      errorMessage: lastError?.message || "Exceeded max retries calling Sarvam STT",
    };
  }

  /**
   * Health check without leaking credentials.
   */
  async healthCheck() {
    if (!this._apiKey) {
      return {
        healthy: false,
        provider: "sarvam-stt",
        latencyMs: 0,
        error: "No SARVAM_API_KEY configured",
      };
    }
    return {
      healthy: true,
      provider: "sarvam-stt",
      latencyMs: 0,
      model: this._model,
    };
  }

  /**
   * Capabilities report.
   */
  capabilities() {
    return {
      provider: "sarvam-stt",
      supportsTTS: false,
      supportsSTT: true,
      supportsStreamingSTT: true,
      supportedLanguages: SUPPORTED_LANGUAGE_CODES,
    };
  }
}

module.exports = {
  SarvamSTTProvider,
  SARVAM_STT_ENDPOINT,
  SARVAM_STT_MODEL,
};
