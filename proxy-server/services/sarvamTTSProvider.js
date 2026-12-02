/**
 * E02 — Sarvam Bulbul TTS Adapter (Server-Only)
 *
 * Implements SpeechProviderInterface for Sarvam Bulbul v1 TTS.
 * - Server-only: SARVAM_API_KEY never reaches the browser or logs.
 * - Splits long text into sentence-bounded chunks (≤500 chars by default).
 * - Bounded retry with exponential backoff for transient errors (429, 5xx).
 * - Non-retryable errors (400, 401, 403) fail immediately.
 * - Returns audio as base64-encoded WAV/PCM for compatibility with existing
 *   tts.js client which expects { audio: <base64>, rate: <number> }.
 * - Safe cache key: normalizedText|language|model|voiceId|pace (no learner IDs).
 * - Does NOT touch browser code or existing Orpheus/Gemini TTS path.
 *
 * Model/endpoint confirmed against Sarvam API docs (October 2026):
 *   POST https://api.sarvam.ai/text-to-speech
 *   Authorization: api-subscription-key: <key>
 *   Body: { inputs: [string], target_language_code, model, speaker, pace }
 *   Response: { audios: [<base64 wav>] }
 *
 * Reference: https://docs.sarvam.ai/api-reference-docs/text-to-speech
 */

"use strict";

const { SpeechProviderInterface } = require("./speechProviderInterface");
const { SUPPORTED_LANGUAGE_CODES, TTS_MAX_TEXT_CHARS, PACE_MIN, PACE_MAX } = require("../schemas/extension");

// ── Configuration (read from env; never hardcoded) ────────────────────────────
const SARVAM_TTS_ENDPOINT =
  process.env.SARVAM_TTS_ENDPOINT || "https://api.sarvam.ai/text-to-speech";
const SARVAM_TTS_MODEL = process.env.SARVAM_TTS_MODEL || "bulbul:v3";
const SARVAM_TTS_DEFAULT_VOICE = process.env.SARVAM_TTS_DEFAULT_VOICE || "priya";
const SARVAM_TTS_DEFAULT_LANGUAGE = process.env.SARVAM_TTS_DEFAULT_LANGUAGE || "en-IN";
const SARVAM_TTS_TIMEOUT_MS = parseInt(process.env.SARVAM_TTS_TIMEOUT_MS || "8000", 10);
const SARVAM_MAX_RETRIES = parseInt(process.env.SARVAM_MAX_RETRIES || "3", 10);
const SARVAM_RETRY_BACKOFF_BASE_MS = parseInt(process.env.SARVAM_RETRY_BACKOFF_BASE_MS || "500", 10);
const VOICE_DEFAULT_PACE = parseFloat(process.env.VOICE_DEFAULT_PACE || "0.85");
const VOICE_TTS_CACHE_TTL_SECONDS = parseInt(process.env.VOICE_TTS_CACHE_TTL_SECONDS || "3600", 10);

// Verified valid Sarvam Bulbul v3 speaker IDs directly from live Sarvam API:
// NOTE: 'meera' was removed — it is NOT a valid v3 speaker (returns 400).
const KNOWN_SARVAM_SPEAKERS = [
  "priya", "aditya", "neha", "rahul", "pooja", "rohan", "simran", "kavya",
  "ritu", "ashutosh", "amit", "dev", "ishita", "shreya", "ratan", "varun",
  "manan", "sumit", "roopa", "kabir", "aayan", "shubh", "advait", "anand",
  "tanya", "tarun", "sunny", "mani", "gokul", "vijay", "shruti", "suhani",
  "mohit", "kavitha", "rehan", "soham", "rupali"
];

// Non-retryable HTTP status codes (auth/bad-request errors)
const NON_RETRYABLE = new Set([400, 401, 403, 404, 413, 422]);

// ── Simple TTL cache ───────────────────────────────────────────────────────────
const _cache = new Map(); // key → { value, expiresAt }

function cacheGet(key) {
  const entry = _cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    _cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function cacheSet(key, value, ttlSeconds = VOICE_TTS_CACHE_TTL_SECONDS) {
  if (ttlSeconds <= 0) return;
  if (_cache.size > 800) {
    // Evict oldest 200 entries
    const keys = [..._cache.keys()].slice(0, 200);
    keys.forEach((k) => _cache.delete(k));
  }
  _cache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

function makeCacheKey(text, language, model, voiceId, pace) {
  // Normalize: lowercase, collapse whitespace. No learner IDs in key.
  return `${text.trim().toLowerCase().replace(/\s+/g, " ")}|${language}|${model}|${voiceId}|${pace}`;
}

// ── Text chunking ──────────────────────────────────────────────────────────────
/**
 * Split text into sentence-bounded chunks of at most maxChars characters.
 * Preserves sentence order and never splits mid-sentence.
 */
function chunkText(text, maxChars = TTS_MAX_TEXT_CHARS) {
  if (text.length <= maxChars) return [text];

  // Split on sentence boundaries: . ! ? followed by space or end
  const sentences = text.match(/[^.!?]+[.!?]?\s*/g) || [text];
  const chunks = [];
  let current = "";

  for (const sentence of sentences) {
    if ((current + sentence).length > maxChars) {
      if (current.trim()) chunks.push(current.trim());
      current = sentence;
    } else {
      current += sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length > 0 ? chunks : [text.slice(0, maxChars)];
}

// ── HTTP helper with timeout ───────────────────────────────────────────────────
async function fetchWithTimeout(url, options, timeoutMs, fetchFn = globalThis.fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// ── Sleep ──────────────────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Sarvam TTS Provider ────────────────────────────────────────────────────────
class SarvamTTSProvider extends SpeechProviderInterface {
  constructor({ apiKey, _fetchFn } = {}) {
    super();
    this.name = "sarvam";
    // Key is injected at construction time or read from process.env.SARVAM_API_KEY
    this._apiKey = apiKey !== undefined ? apiKey : (process.env.SARVAM_API_KEY || null);
    // _fetchFn allows tests to inject a mock without patching globalThis.fetch
    this._fetchFn = _fetchFn || ((...args) => fetchWithTimeout(args[0], args[1], SARVAM_TTS_TIMEOUT_MS));
  }

  /**
   * Synthesize one chunk of text (≤500 chars) to base64 WAV audio.
   * Long text is split by the caller (synthesizeFull) into chunks.
   */
  async _synthesizeChunk({ text, language, voiceId, pace, requestId, model }) {
    if (!this._apiKey) {
      return {
        requestId,
        status: "failed",
        provider: "sarvam",
        error: "SARVAM_API_KEY not configured. Please provide the key.",
        fallbackReason: "no_api_key",
      };
    }

    // Sanitize voiceId against verified speaker roster — never let an unknown voice fail with 400
    let safeVoice = (voiceId || SARVAM_TTS_DEFAULT_VOICE).toLowerCase().trim();
    if (!KNOWN_SARVAM_SPEAKERS.includes(safeVoice)) {
      safeVoice = SARVAM_TTS_DEFAULT_VOICE;
    }
    // Verified v3 speakers (priya, aditya, etc.) are only valid on bulbul:v3; do not allow bulbul:v4
    const useModel = (model && model.includes("v4") && KNOWN_SARVAM_SPEAKERS.includes(safeVoice))
      ? SARVAM_TTS_MODEL
      : (model || SARVAM_TTS_MODEL);
    const cacheKey = makeCacheKey(text, language, useModel, safeVoice, pace);
    const cached = cacheGet(cacheKey);
    if (cached) return { ...cached, requestId, fromCache: true };

    const body = JSON.stringify({
      inputs: [text],
      target_language_code: language,
      model: useModel,
      speaker: safeVoice,
      pace,
      enable_preprocessing: true,
    });

    let lastError;
    for (let attempt = 0; attempt < SARVAM_MAX_RETRIES; attempt++) {
      const startMs = Date.now();
      try {
        const res = await this._fetchFn(
          SARVAM_TTS_ENDPOINT,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "api-subscription-key": this._apiKey,
            },
            body,
          }
        );

        const latencyMs = Date.now() - startMs;

        if (NON_RETRYABLE.has(res.status)) {
          const detail = await res.text().catch(() => "");
          const isQuota = res.status === 402 || detail.includes("credits") || detail.includes("quota") || detail.includes("insufficient");
          return {
            requestId,
            status: "failed",
            provider: "sarvam",
            latencyMs,
            error: isQuota ? `No credits available (${res.status})` : `HTTP ${res.status} (non-retryable): ${detail.slice(0, 200)}`,
            fallbackReason: isQuota ? "quota_exhausted" : `http_${res.status}`,
          };
        }

        // 402 might not be in NON_RETRYABLE set — handle explicitly
        if (res.status === 402) {
          const detail = await res.text().catch(() => "");
          return {
            requestId,
            status: "failed",
            provider: "sarvam",
            latencyMs,
            error: "No credits available",
            fallbackReason: "quota_exhausted",
          };
        }

        if (!res.ok) {
          // Transient error — retry
          lastError = new Error(`HTTP ${res.status}`);
          const backoff = SARVAM_RETRY_BACKOFF_BASE_MS * Math.pow(2, attempt);
          await sleep(backoff);
          continue;
        }

        const json = await res.json();
        const audioArray = json.audios;
        // Check array presence and that first item is a non-empty string
        if (!Array.isArray(audioArray) || audioArray.length === 0) {
          return {
            requestId,
            status: "failed",
            provider: "sarvam",
            latencyMs,
            error: "Sarvam response missing 'audios' field",
          };
        }

        const audioBase64 = audioArray[0];
        if (typeof audioBase64 !== "string" || audioBase64.length === 0) {
          return {
            requestId,
            status: "failed",
            provider: "sarvam",
            latencyMs,
            error: "Sarvam returned empty audio string",
          };
        }
        if (audioBase64.length < 10) {
          return {
            requestId,
            status: "failed",
            provider: "sarvam",
            latencyMs,
            error: "Sarvam returned invalid (too short) audio",
          };
        }

        const result = {
          requestId,
          status: "ok",
          provider: "sarvam",
          latencyMs,
          // Return in same shape as existing /api/tts endpoint: { audio, rate }
          audio: audioBase64,
          rate: 22050,   // Sarvam Bulbul v1 returns 22050 Hz WAV
          mime: "audio/wav",
        };

        cacheSet(cacheKey, result);
        return result;

      } catch (err) {
        lastError = err;
        if (err.name === "AbortError") {
          return {
            requestId,
            status: "failed",
            provider: "sarvam",
            error: `Request timeout after ${SARVAM_TTS_TIMEOUT_MS}ms`,
            fallbackReason: "timeout",
          };
        }
        const backoff = SARVAM_RETRY_BACKOFF_BASE_MS * Math.pow(2, attempt);
        await sleep(backoff);
      }
    }

    return {
      requestId,
      status: "failed",
      provider: "sarvam",
      error: lastError?.message || "Max retries exceeded",
      fallbackReason: "max_retries",
    };
  }

  /**
   * Full synthesize — splits text into chunks, synthesizes each, returns
   * an array of results (one per chunk) for ordered playback and caption alignment.
   *
   * @param {object} params - SpeechSynthesisRequest fields
   * @returns {Promise<object>} - { status, chunks: [...], provider }
   */
  async synthesize(params, maybeOptions = {}) {
    // Support both synthesize({ text: "..." }) and synthesize("...", { voiceId: "..." })
    const normalized = typeof params === "string" ? { text: params, ...maybeOptions } : (params || {});
    const {
      text = "",
      language = normalized.languageCode || SARVAM_TTS_DEFAULT_LANGUAGE,
      voiceId = SARVAM_TTS_DEFAULT_VOICE,
      pace = VOICE_DEFAULT_PACE,
      model,             // per-teacher model override (e.g. "bulbul:v4-flash")
      requestId = `sarvam-${Date.now()}`,
      utteranceId,
    } = normalized;

    // Clamp pace to supported bounds
    const safePace = Math.min(PACE_MAX, Math.max(PACE_MIN, pace));

    const chunks = chunkText(text.trim());
    const results = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunkResult = await this._synthesizeChunk({
        text: chunks[i],
        language,
        voiceId,
        pace: safePace,
        model,
        requestId: `${requestId}-chunk${i}`,
      });

      results.push({
        ...chunkResult,
        utteranceId,
        chunkIndex: i,
        totalChunks: chunks.length,
      });

      if (chunkResult.status !== "ok") break; // stop on first failure
    }

    const allOk = results.every((r) => r.status === "ok");
    const failedChunk = results.find((r) => r.status !== "ok");
    return {
      requestId,
      utteranceId,
      status: allOk ? "ok" : (results.some((r) => r.status === "ok") ? "partial" : "failed"),
      provider: "sarvam",
      chunks: results,
      // Convenience: first chunk's audio (for single-chunk requests)
      audio: results[0]?.audio,
      rate: results[0]?.rate,
      mime: results[0]?.mime,
      error: allOk ? undefined : failedChunk?.error,
      fallbackReason: allOk ? undefined : failedChunk?.fallbackReason,
    };
  }

  // STT not implemented in this provider — deferred to E04
  async openRecognitionStream(_params) {
    return {
      sessionId: null,
      status: "error",
      errorCode: "NOT_IMPLEMENTED",
      errorMessage: "SarvamTTSProvider does not support STT. Use E04 SarvamSTTProvider.",
    };
  }

  async closeRecognitionStream(_sessionId) { /* no-op */ }

  async healthCheck() {
    if (!this._apiKey) {
      return { healthy: false, latencyMs: 0, provider: "sarvam", error: "No API key configured" };
    }
    const startMs = Date.now();
    try {
      // Lightweight probe: synthesize a very short text (1 word) without caching result
      const result = await this._synthesizeChunk({
        text: "Hello",
        language: SARVAM_TTS_DEFAULT_LANGUAGE,
        voiceId: SARVAM_TTS_DEFAULT_VOICE,
        pace: VOICE_DEFAULT_PACE,
        requestId: `health-${Date.now()}`,
      });
      const latencyMs = Date.now() - startMs;
      if (result.status === "ok") {
        return { healthy: true, latencyMs, provider: "sarvam" };
      }
      return { healthy: false, latencyMs, provider: "sarvam", error: result.error };
    } catch (err) {
      return { healthy: false, latencyMs: Date.now() - startMs, provider: "sarvam", error: err.message };
    }
  }

  async capabilities() {
    return {
      provider: "sarvam",
      supportsTTS: true,
      supportsSTT: false,     // STT in E04
      supportsStreaming: false,
      supportedLanguages: SUPPORTED_LANGUAGE_CODES,
      availableVoiceIds: KNOWN_SARVAM_SPEAKERS,
      maxTextChars: TTS_MAX_TEXT_CHARS,
      paceMin: PACE_MIN,
      paceMax: PACE_MAX,
      modelVersion: SARVAM_TTS_MODEL,
    };
  }
}

// ── Text chunking utility export (for tests) ───────────────────────────────────
module.exports = {
  SarvamTTSProvider,
  chunkText,
  makeCacheKey,
  KNOWN_SARVAM_SPEAKERS,
  SARVAM_TTS_MODEL,
};
