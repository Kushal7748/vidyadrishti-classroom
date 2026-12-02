/**
 * E02 — Sarvam Bulbul TTS Adapter Test Suite
 *
 * All tests use _fetchFn injection — no global fetch patching.
 * No live network calls are made.
 */

"use strict";

const assert = require("assert");
const { SarvamTTSProvider, chunkText, makeCacheKey, KNOWN_SARVAM_SPEAKERS } = require("../proxy-server/services/sarvamTTSProvider");
const { PACE_MIN, PACE_MAX, TTS_MAX_TEXT_CHARS } = require("../proxy-server/schemas/extension");

let passed = 0;
let failed = 0;
const allTests = [];

function test(name, fn) {
  const p = Promise.resolve().then(() => fn()).then(() => {
    console.log(`  ✅ ${name}`);
    passed++;
  }).catch((e) => {
    console.error(`  ❌ ${name}: ${e.message}`);
    failed++;
  });
  allTests.push(p);
  return p;
}

// ── Mock fetch factories ───────────────────────────────────────────────────────
function mockFetch(status, body) {
  return async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    json: async () => (typeof body === "object" ? body : JSON.parse(body)),
  });
}

function mockAbortFetch() {
  return async () => {
    const e = new Error("The operation was aborted");
    e.name = "AbortError";
    throw e;
  };
}

function makeProvider(fetchFn, key = "test-key-not-real") {
  return new SarvamTTSProvider({ apiKey: key, _fetchFn: fetchFn });
}

const VALID_AUDIO_B64 = Buffer.from("RIFF\x24\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x22\x56\x00\x00\x44\xac\x00\x00\x02\x00\x10\x00data\x00\x00\x00\x00").toString("base64");

// ─── 1. chunkText ──────────────────────────────────────────────────────────────
console.log("\n── 1. chunkText ──");

test("Short text returns as single chunk", () => {
  const chunks = chunkText("Hello class!", 500);
  assert.strictEqual(chunks.length, 1);
  assert.strictEqual(chunks[0], "Hello class!");
});

test("Text at exact max length returns single chunk", () => {
  const text = "A".repeat(TTS_MAX_TEXT_CHARS);
  const chunks = chunkText(text, TTS_MAX_TEXT_CHARS);
  assert.strictEqual(chunks.length, 1);
});

test("Long text is split into multiple chunks", () => {
  const sentences = Array.from({ length: 20 }, (_, i) => `Sentence number ${i + 1} about fractions.`);
  const chunks = chunkText(sentences.join(" "), 100);
  assert.ok(chunks.length > 1, `Expected >1 chunk, got ${chunks.length}`);
  for (const c of chunks) {
    assert.ok(c.length <= 115, `Chunk too long: ${c.length}`);
  }
});

test("All chunks reconstitute original content", () => {
  const original = "First sentence. Second sentence. Third sentence! Fourth sentence? Fifth ends.";
  const chunks = chunkText(original, 30);
  const joined = chunks.join("").replace(/\s+/g, " ").trim();
  assert.ok(joined.length >= original.trim().replace(/\s+/g, " ").length * 0.9);
});

// ─── 2. makeCacheKey ──────────────────────────────────────────────────────────
console.log("\n── 2. makeCacheKey ──");

test("Same inputs produce same key", () => {
  const a = makeCacheKey("Hello class!", "en-IN", "bulbul:v1", "meera", 0.85);
  const b = makeCacheKey("Hello class!", "en-IN", "bulbul:v1", "meera", 0.85);
  assert.strictEqual(a, b);
});

test("Different language produces different key", () => {
  const a = makeCacheKey("Hello", "en-IN", "bulbul:v1", "meera", 0.85);
  const b = makeCacheKey("Hello", "hi-IN", "bulbul:v1", "meera", 0.85);
  assert.notStrictEqual(a, b);
});

test("Different speaker produces different key", () => {
  const a = makeCacheKey("Hello", "en-IN", "bulbul:v1", "meera", 0.85);
  const b = makeCacheKey("Hello", "en-IN", "bulbul:v1", "kiran", 0.85);
  assert.notStrictEqual(a, b);
});

test("Key normalizes whitespace", () => {
  const a = makeCacheKey("Hello  class!", "en-IN", "bulbul:v1", "meera", 0.85);
  const b = makeCacheKey("Hello class!", "en-IN", "bulbul:v1", "meera", 0.85);
  assert.strictEqual(a, b);
});

// ─── 3. Missing API key ───────────────────────────────────────────────────────
console.log("\n── 3. Missing API key ──");

test("Missing key returns structured failure (no fetch needed)", async () => {
  const provider = new SarvamTTSProvider({ apiKey: null });
  const result = await provider.synthesize({ text: "Hello", language: "en-IN" });
  assert.strictEqual(result.status, "failed");
  assert.ok(result.error && result.error.toLowerCase().includes("key"), `Error: ${result.error}`);
});

// ─── 4. HTTP 200 success ──────────────────────────────────────────────────────
console.log("\n── 4. HTTP 200 success ──");

test("200 response returns ok status with audio", async () => {
  const provider = makeProvider(mockFetch(200, { audios: [VALID_AUDIO_B64] }));
  const result = await provider.synthesize({ text: "Hello class!", language: "en-IN", requestId: "t4a" });
  assert.strictEqual(result.status, "ok");
  assert.ok(result.audio && result.audio.length > 0);
  assert.strictEqual(result.provider, "sarvam");
});

test("200 response audio is non-empty base64", async () => {
  const provider = makeProvider(mockFetch(200, { audios: [VALID_AUDIO_B64] }));
  const result = await provider.synthesize({ text: "Hello2", language: "en-IN", requestId: "t4b" });
  const decoded = Buffer.from(result.audio, "base64");
  assert.ok(decoded.length > 0);
});

// ─── 5. HTTP 400 (non-retryable) ─────────────────────────────────────────────
console.log("\n── 5. HTTP 400 (non-retryable) ──");

test("HTTP 400 fails immediately without retry", async () => {
  let callCount = 0;
  const provider = makeProvider(async () => {
    callCount++;
    return { ok: false, status: 400, text: async () => "bad request", json: async () => ({}) };
  });
  const result = await provider.synthesize({ text: "t400", language: "en-IN", requestId: "t5a" });
  assert.strictEqual(result.status, "failed");
  assert.ok(result.error.includes("400"), `Error: ${result.error}`);
  assert.strictEqual(callCount, 1, `Expected 1 call, got ${callCount}`);
});

// ─── 6. HTTP 401/403 auth errors ──────────────────────────────────────────────
console.log("\n── 6. HTTP 401/403 auth errors ──");

test("HTTP 401 fails immediately with fallbackReason http_401", async () => {
  let callCount = 0;
  const provider = makeProvider(async () => {
    callCount++;
    return { ok: false, status: 401, text: async () => "unauthorized", json: async () => ({}) };
  });
  const result = await provider.synthesize({ text: "t401", language: "en-IN", requestId: "t6a" });
  assert.strictEqual(result.status, "failed");
  assert.strictEqual(callCount, 1, `Expected 1 call, got ${callCount}`);
  assert.strictEqual(result.fallbackReason, "http_401", `fallbackReason: ${result.fallbackReason}`);
});

test("HTTP 403 fails immediately", async () => {
  const provider = makeProvider(async () => ({
    ok: false, status: 403, text: async () => "forbidden", json: async () => ({})
  }));
  const result = await provider.synthesize({ text: "t403", language: "en-IN", requestId: "t6b" });
  assert.strictEqual(result.status, "failed");
  assert.strictEqual(result.fallbackReason, "http_403");
});

// ─── 7. HTTP 429 (transient, retried) ────────────────────────────────────────
console.log("\n── 7. HTTP 429 transient ──");

test("HTTP 429 is retried and eventually fails after max retries", async () => {
  let callCount = 0;
  const provider = makeProvider(async () => {
    callCount++;
    return { ok: false, status: 429, text: async () => "rate limit", json: async () => ({}) };
  });
  const result = await provider.synthesize({ text: "unique-429-text", language: "en-IN", requestId: "t7a" });
  assert.strictEqual(result.status, "failed");
  assert.ok(callCount >= 2, `Expected retry, got ${callCount} call(s)`);
});

// ─── 8. HTTP 5xx (transient, retried) ────────────────────────────────────────
console.log("\n── 8. HTTP 5xx transient ──");

test("HTTP 503 is retried up to max", async () => {
  let callCount = 0;
  const provider = makeProvider(async () => {
    callCount++;
    return { ok: false, status: 503, text: async () => "service unavailable", json: async () => ({}) };
  });
  const result = await provider.synthesize({ text: "unique-503-text", language: "en-IN", requestId: "t8a" });
  assert.strictEqual(result.status, "failed");
  assert.ok(callCount >= 2, `Expected retry, got ${callCount}`);
});

// ─── 9. Timeout (AbortError) ─────────────────────────────────────────────────
console.log("\n── 9. Timeout ──");

test("AbortError returns timeout failure with fallbackReason=timeout", async () => {
  const provider = makeProvider(mockAbortFetch());
  const result = await provider.synthesize({ text: "unique-timeout-text", language: "en-IN", requestId: "t9a" });
  assert.strictEqual(result.status, "failed");
  assert.strictEqual(result.fallbackReason, "timeout", `fallbackReason: ${result.fallbackReason}`);
  assert.ok(result.error && result.error.toLowerCase().includes("timeout"), `Error: ${result.error}`);
});

// ─── 10. Malformed response ───────────────────────────────────────────────────
console.log("\n── 10. Malformed response ──");

test("Missing audios field returns structured failure", async () => {
  const provider = makeProvider(mockFetch(200, { result: "ok" }));
  const result = await provider.synthesize({ text: "malformed", language: "en-IN", requestId: "t10a" });
  assert.strictEqual(result.status, "failed");
  assert.ok(result.error && result.error.includes("audios"), `Error: ${result.error}`);
});

// ─── 11. Empty audio string ───────────────────────────────────────────────────
console.log("\n── 11. Empty audio ──");

test("Empty audio string returns structured failure", async () => {
  const provider = makeProvider(mockFetch(200, { audios: [""] }));
  const result = await provider.synthesize({ text: "empty-audio-test", language: "en-IN", requestId: "t11a" });
  assert.strictEqual(result.status, "failed");
  assert.ok(result.error && result.error.toLowerCase().includes("empty"), `Error: ${result.error}`);
});

// ─── 12. Multi-chunk synthesis ────────────────────────────────────────────────
console.log("\n── 12. Multi-chunk synthesis ──");

test("Long text is chunked and all chunk results returned as ok", async () => {
  let callCount = 0;
  const provider = makeProvider(async () => {
    callCount++;
    return { ok: true, status: 200, json: async () => ({ audios: [VALID_AUDIO_B64] }) };
  });
  const longText = Array.from({ length: 20 }, (_, i) => `Sentence ${i + 1} about water cycles.`).join(" ");
  const result = await provider.synthesize({ text: longText, language: "en-IN", requestId: "t12a" });
  assert.ok(result.chunks && result.chunks.length >= 1, "chunks should be present");
  assert.ok(callCount >= 1, "at least 1 network call");
  assert.strictEqual(result.status, "ok");
});

// ─── 13. Cache hit ────────────────────────────────────────────────────────────
console.log("\n── 13. Cache hit ──");

test("Second call with identical params does not hit the network", async () => {
  let callCount = 0;
  const provider = makeProvider(async () => {
    callCount++;
    return { ok: true, status: 200, json: async () => ({ audios: [VALID_AUDIO_B64] }) };
  });
  const params = { text: "cache hit test unique 9834", language: "en-IN", voiceId: "meera", pace: 0.85 };
  const r1 = await provider.synthesize({ ...params, requestId: "cache-1" });
  const r2 = await provider.synthesize({ ...params, requestId: "cache-2" });
  assert.strictEqual(r1.status, "ok");
  assert.strictEqual(r2.status, "ok");
  assert.strictEqual(callCount, 1, `Expected 1 network call (cache hit), got ${callCount}`);
});

// ─── 14. Pace clamping ────────────────────────────────────────────────────────
console.log("\n── 14. Pace clamping ──");

test("Pace below PACE_MIN is clamped", async () => {
  let capturedBody = null;
  const provider = makeProvider(async (url, opts) => {
    capturedBody = JSON.parse(opts.body);
    return { ok: true, status: 200, json: async () => ({ audios: [VALID_AUDIO_B64] }) };
  });
  await provider.synthesize({ text: "clamp-low", language: "en-IN", pace: 0.01, requestId: "t14a" });
  assert.ok(capturedBody.pace >= PACE_MIN, `pace ${capturedBody.pace} should be >= ${PACE_MIN}`);
});

test("Pace above PACE_MAX is clamped", async () => {
  let capturedBody = null;
  const provider = makeProvider(async (url, opts) => {
    capturedBody = JSON.parse(opts.body);
    return { ok: true, status: 200, json: async () => ({ audios: [VALID_AUDIO_B64] }) };
  });
  await provider.synthesize({ text: "clamp-high", language: "en-IN", pace: 99, requestId: "t14b" });
  assert.ok(capturedBody.pace <= PACE_MAX, `pace ${capturedBody.pace} should be <= ${PACE_MAX}`);
});

// ─── 15. healthCheck ─────────────────────────────────────────────────────────
console.log("\n── 15. healthCheck ──");

test("healthCheck returns healthy=false without key", async () => {
  const provider = new SarvamTTSProvider({ apiKey: null });
  const result = await provider.healthCheck();
  assert.strictEqual(result.healthy, false);
  assert.ok(result.error && result.error.toLowerCase().includes("key"));
});

test("healthCheck returns healthy=true when synthesize succeeds", async () => {
  const provider = makeProvider(mockFetch(200, { audios: [VALID_AUDIO_B64] }));
  const result = await provider.healthCheck();
  assert.strictEqual(result.healthy, true);
  assert.ok(result.latencyMs >= 0);
});

// ─── 16. capabilities ────────────────────────────────────────────────────────
console.log("\n── 16. capabilities ──");

test("capabilities returns correct TTS/STT flags", async () => {
  const provider = makeProvider(mockFetch(200, {}));
  const caps = await provider.capabilities();
  assert.strictEqual(caps.supportsTTS, true);
  assert.strictEqual(caps.supportsSTT, false);
  assert.ok(caps.supportedLanguages.includes("en-IN"));
  assert.ok(caps.availableVoiceIds.includes("priya"));
  assert.ok(caps.maxTextChars > 0);
});

// ─── 17. openRecognitionStream NOT_IMPLEMENTED ────────────────────────────────
console.log("\n── 17. openRecognitionStream deferred ──");

test("openRecognitionStream returns NOT_IMPLEMENTED (STT deferred to E04)", async () => {
  const provider = makeProvider(mockFetch(200, {}));
  const result = await provider.openRecognitionStream({ languageHint: "en-IN" });
  assert.strictEqual(result.errorCode, "NOT_IMPLEMENTED");
});

// ─── 18. Fallback behavior ────────────────────────────────────────────────────
console.log("\n── 18. Fallback behavior ──");

test("proxy.js gates Sarvam on SARVAM_API_KEY env var presence", () => {
  const fs = require("fs");
  const proxySrc = fs.readFileSync(
    require("path").join(__dirname, "../proxy-server/proxy.js"), "utf8"
  );
  assert.ok(proxySrc.includes("process.env.SARVAM_API_KEY"), "proxy.js must check SARVAM_API_KEY");
  assert.ok(proxySrc.includes("Orpheus"), "proxy.js must still have Orpheus fallback");
  assert.ok(proxySrc.includes("geminiKey"), "proxy.js must still have Gemini fallback");
});

// ─── 19. Secret hygiene ───────────────────────────────────────────────────────
console.log("\n── 19. Secret hygiene ──");

test("sarvamTTSProvider.js does not hardcode or log API keys", () => {
  const fs = require("fs");
  const src = fs.readFileSync(
    require("path").join(__dirname, "../proxy-server/services/sarvamTTSProvider.js"), "utf8"
  );
  assert.ok(!/sk-[A-Za-z0-9]{10,}/.test(src), "Found real API key pattern");
  assert.ok(!src.includes("console.log(this._apiKey)"), "Must not log API key");
});

test("synthesize result does not contain the injected API key", async () => {
  const KEY = "test-key-not-real";
  const provider = makeProvider(mockFetch(200, { audios: [VALID_AUDIO_B64] }), KEY);
  const result = await provider.synthesize({ text: "secret check", language: "en-IN", requestId: "t19b" });
  const serialized = JSON.stringify(result);
  assert.ok(!serialized.includes(KEY), "API key must not appear in result");
});

test("KNOWN_SARVAM_SPEAKERS is non-empty and all strings", () => {
  assert.ok(KNOWN_SARVAM_SPEAKERS.length > 0);
  for (const s of KNOWN_SARVAM_SPEAKERS) {
    assert.ok(typeof s === "string" && s.trim().length > 0);
  }
});

// ─── Wait and summarize ───────────────────────────────────────────────────────
Promise.all(allTests).then(() => {
  console.log(`\n${"─".repeat(60)}`);
  console.log(`  E02 TTS Adapter: ${passed + failed} tests | ${passed} passed | ${failed} failed`);
  if (failed === 0) {
    console.log("  🎉 ALL E02 ADAPTER TESTS PASSED");
    console.log("\n  📋 Live call status: BLOCKED — SARVAM_API_KEY not set.");
    console.log("     Please provide the Sarvam API key to run live TTS tests.");
    console.log("     Run: SARVAM_API_KEY=<key> node tools/sarvam_voice_audition.cjs en-IN");
  } else {
    console.log("  ❌ FAILURES DETECTED — fix before proceeding to E03");
    process.exit(1);
  }
});
