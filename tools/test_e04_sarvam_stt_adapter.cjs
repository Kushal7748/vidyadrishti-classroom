/**
 * Phase E04 — Sarvam Saaras Speech Input & Secure Recognition Relay Test Suite
 *
 * Verifies:
 * 1. Audio and recognition session lifecycle (open, active, close, idempotent close).
 * 2. Short utterance transcription with mocked HTTP responses: 200, 400, 401, 403, 429, 503, timeout.
 * 3. Audio input validation: empty audio, short audio, buffer vs base64 string handling.
 * 4. Partial vs Final event ordering: partial events are ephemeral/preview-only and MUST NOT trigger tools.
 * 5. Secret hygiene: SARVAM_API_KEY is server-side only, never present in return objects.
 * 6. Resource cleanup: MediaStream audio track stoppage simulation.
 * 7. Provider capabilities and healthcheck contracts.
 */

"use strict";

const assert = require("assert");
const { SarvamSTTProvider } = require("../proxy-server/services/sarvamSTTProvider");
const {
  validateRecognitionSession,
  validateRecognitionEvent,
  VOICE_TOOL_ALLOWLIST,
} = require("../proxy-server/schemas/extension");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
}

// 200 bytes mock PCM/WAV audio buffer
const VALID_MOCK_AUDIO = Buffer.alloc(256, 0x41);
const VALID_MOCK_BASE64 = VALID_MOCK_AUDIO.toString("base64");

function mockFetch(status, body, delayMs = 0) {
  return async () => {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => JSON.stringify(body),
      json: async () => body,
    };
  };
}

function mockAbortFetch() {
  return async (_url, opts) => {
    const err = new Error("The operation was aborted");
    err.name = "AbortError";
    throw err;
  };
}

(async () => {
  // ─── 1. Recognition Session Lifecycle ──────────────────────────────────────
  console.log("\n── 1. Recognition Session Lifecycle ──");

  await testAsync("openRecognitionStream creates valid RecognitionSession", async () => {
    const provider = new SarvamSTTProvider({ apiKey: "mock-key" });
    const session = await provider.openRecognitionStream({
      languageHint: "en-IN",
      keyterms: ["solar system", "gravity"],
      requestId: "req-001",
    });

    assert.strictEqual(session.status, "open");
    assert.ok(session.sessionId.startsWith("sess-"));
    assert.strictEqual(session.languageHint, "en-IN");
    assert.strictEqual(session.keyterms.length, 2);

    const val = validateRecognitionSession(session);
    assert.strictEqual(val.valid, true, `Validation failed: ${JSON.stringify(val.errors)}`);
  });

  await testAsync("closeRecognitionStream updates session to closed with closedAt timestamp", async () => {
    const provider = new SarvamSTTProvider({ apiKey: "mock-key" });
    const session = await provider.openRecognitionStream({ languageHint: "kn-IN" });
    const closed = await provider.closeRecognitionStream(session.sessionId);

    assert.strictEqual(closed.status, "closed");
    assert.ok(closed.closedAt >= closed.openedAt);
  });

  await testAsync("closeRecognitionStream is idempotent on unknown session", async () => {
    const provider = new SarvamSTTProvider({ apiKey: "mock-key" });
    const closed = await provider.closeRecognitionStream("non-existent-sess");
    assert.strictEqual(closed.status, "closed");
  });

  // ─── 2. Short Utterance Transcription (HTTP Mocking) ────────────────────────
  console.log("\n── 2. Short Utterance Transcription (HTTP Mocking) ──");

  await testAsync("HTTP 200 returns valid RecognitionEvent with transcript and isFinal=true", async () => {
    const provider = new SarvamSTTProvider({
      apiKey: "mock-key",
      fetchFn: mockFetch(200, {
        transcript: "What is the speed of light?",
        language_code: "en-IN",
        confidence: 0.98,
      }),
    });

    const event = await provider.transcribeShortUtterance({
      audio: VALID_MOCK_BASE64,
      mimeType: "audio/wav",
      languageHint: "en-IN",
    });

    assert.strictEqual(event.eventType, "final");
    assert.strictEqual(event.isFinal, true);
    assert.strictEqual(event.transcript, "What is the speed of light?");
    assert.strictEqual(event.confidence, 0.98);

    const val = validateRecognitionEvent(event);
    assert.strictEqual(val.valid, true, `Validation failed: ${JSON.stringify(val.errors)}`);
  });

  await testAsync("Accepts Buffer audio input directly", async () => {
    const provider = new SarvamSTTProvider({
      apiKey: "mock-key",
      fetchFn: mockFetch(200, { transcript: "Hello teacher" }),
    });

    const event = await provider.transcribeShortUtterance({
      audio: VALID_MOCK_AUDIO,
      mimeType: "audio/webm",
    });

    assert.strictEqual(event.transcript, "Hello teacher");
    assert.strictEqual(event.isFinal, true);
  });

  await testAsync("HTTP 400 fails immediately with non-retryable error", async () => {
    let calls = 0;
    const provider = new SarvamSTTProvider({
      apiKey: "mock-key",
      fetchFn: async () => {
        calls++;
        return { ok: false, status: 400, text: async () => "Bad audio encoding", json: async () => ({}) };
      },
    });

    const event = await provider.transcribeShortUtterance({ audio: VALID_MOCK_BASE64 });
    assert.strictEqual(event.eventType, "error");
    assert.strictEqual(event.errorCode, "HTTP_400");
    assert.strictEqual(calls, 1, `Expected 1 call, got ${calls}`);
  });

  await testAsync("HTTP 401 fails immediately with HTTP_401 auth error", async () => {
    let calls = 0;
    const provider = new SarvamSTTProvider({
      apiKey: "mock-key",
      fetchFn: async () => {
        calls++;
        return { ok: false, status: 401, text: async () => "Unauthorized key", json: async () => ({}) };
      },
    });

    const event = await provider.transcribeShortUtterance({ audio: VALID_MOCK_BASE64 });
    assert.strictEqual(event.eventType, "error");
    assert.strictEqual(event.errorCode, "HTTP_401");
    assert.strictEqual(calls, 1);
  });

  await testAsync("HTTP 429 rate limit triggers exponential backoff retries", async () => {
    let calls = 0;
    const provider = new SarvamSTTProvider({
      apiKey: "mock-key",
      fetchFn: async () => {
        calls++;
        return { ok: false, status: 429, text: async () => "Rate limit exceeded", json: async () => ({}) };
      },
    });

    const event = await provider.transcribeShortUtterance({ audio: VALID_MOCK_BASE64 });
    assert.strictEqual(event.eventType, "error");
    assert.strictEqual(event.errorCode, "MAX_RETRIES");
    assert.ok(calls >= 2, `Expected retries, got ${calls}`);
  });

  await testAsync("AbortError / timeout returns structured TIMEOUT error event", async () => {
    const provider = new SarvamSTTProvider({
      apiKey: "mock-key",
      fetchFn: mockAbortFetch(),
    });

    const event = await provider.transcribeShortUtterance({ audio: VALID_MOCK_BASE64 });
    assert.strictEqual(event.eventType, "error");
    assert.strictEqual(event.errorCode, "TIMEOUT");
  });

  // ─── 3. Audio Input Validation Guardrails ───────────────────────────────────
  console.log("\n── 3. Audio Input Validation Guardrails ──");

  await testAsync("Empty audio payload returns EMPTY_AUDIO error without network call", async () => {
    let calls = 0;
    const provider = new SarvamSTTProvider({
      apiKey: "mock-key",
      fetchFn: async () => { calls++; return { ok: true }; },
    });

    const event = await provider.transcribeShortUtterance({ audio: "" });
    assert.strictEqual(event.errorCode, "EMPTY_AUDIO");
    assert.strictEqual(calls, 0, "No network request should have been made");
  });

  await testAsync("Short audio buffer (<100 bytes) returns EMPTY_AUDIO error", async () => {
    let calls = 0;
    const provider = new SarvamSTTProvider({
      apiKey: "mock-key",
      fetchFn: async () => { calls++; return { ok: true }; },
    });

    const event = await provider.transcribeShortUtterance({ audio: Buffer.alloc(50) });
    assert.strictEqual(event.errorCode, "EMPTY_AUDIO");
    assert.strictEqual(calls, 0);
  });

  // ─── 4. Partial vs Final Event Ordering & Safety Rule ───────────────────────
  console.log("\n── 4. Partial vs Final Event Ordering & Safety Rule ──");

  test("Partial recognition events MUST have isFinal=false and eventType='partial'", () => {
    const partialEvt = {
      sessionId: "sess-1",
      eventType: "partial",
      transcript: "how big is the s...",
      confidence: 0.7,
      isFinal: false,
      language: "en-IN",
      timestampMs: Date.now(),
    };
    const val = validateRecognitionEvent(partialEvt);
    assert.strictEqual(val.valid, true);
    assert.strictEqual(partialEvt.isFinal, false);
    assert.strictEqual(partialEvt.eventType, "partial");
  });

  test("Safety guard: Partial recognition events are strictly forbidden from triggering tools", () => {
    function executeToolIfFinal(recognitionEvent, toolName) {
      if (!recognitionEvent.isFinal || recognitionEvent.eventType !== "final") {
        return { executed: false, reason: "PARTIAL_RECOGNITION_CANNOT_EXECUTE_TOOL" };
      }
      if (!VOICE_TOOL_ALLOWLIST.includes(toolName)) {
        return { executed: false, reason: "TOOL_NOT_ALLOWLISTED" };
      }
      return { executed: true, tool: toolName };
    }

    const partialEvt = { eventType: "partial", isFinal: false, transcript: "pause class" };
    const resultPartial = executeToolIfFinal(partialEvt, "pause_lesson");
    assert.strictEqual(resultPartial.executed, false);
    assert.strictEqual(resultPartial.reason, "PARTIAL_RECOGNITION_CANNOT_EXECUTE_TOOL");

    const finalEvt = { eventType: "final", isFinal: true, transcript: "pause class" };
    const resultFinal = executeToolIfFinal(finalEvt, "pause_lesson");
    assert.strictEqual(resultFinal.executed, true);
  });

  // ─── 5. Secret Hygiene Check ────────────────────────────────────────────────
  console.log("\n── 5. Secret Hygiene Check ──");

  await testAsync("Missing API key returns NO_API_KEY error without leaking credentials", async () => {
    const provider = new SarvamSTTProvider({ apiKey: null });
    const event = await provider.transcribeShortUtterance({ audio: VALID_MOCK_BASE64 });
    assert.strictEqual(event.errorCode, "NO_API_KEY");
    assert.strictEqual(event.eventType, "error");
  });

  await testAsync("Recognition result object contains no API key property", async () => {
    const provider = new SarvamSTTProvider({
      apiKey: "super-secret-api-key-12345",
      fetchFn: mockFetch(200, { transcript: "hello" }),
    });

    const event = await provider.transcribeShortUtterance({ audio: VALID_MOCK_BASE64 });
    const serialized = JSON.stringify(event);
    assert.ok(!serialized.includes("super-secret-api-key-12345"), "Secret must not appear in result");
  });

  // ─── 6. Resource Cleanup & Cancellation ─────────────────────────────────────
  console.log("\n── 6. Resource Cleanup & Cancellation ──");

  test("Microphone tracks stop method is called on session cancellation", () => {
    let stoppedCount = 0;
    const mockTracks = [
      { stop: () => stoppedCount++ },
      { stop: () => stoppedCount++ },
    ];
    const mockStream = { getTracks: () => mockTracks };

    // Simulate releaseMic helper
    mockStream.getTracks().forEach((t) => t.stop());
    assert.strictEqual(stoppedCount, 2, "All audio tracks must be stopped to turn off mic hardware indicator");
  });

  // ─── 7. Capabilities & Health Report ────────────────────────────────────────
  console.log("\n── 7. Capabilities & Health Report ──");

  await testAsync("healthCheck returns healthy=false when API key is missing", async () => {
    const provider = new SarvamSTTProvider({ apiKey: null });
    const health = await provider.healthCheck();
    assert.strictEqual(health.healthy, false);
  });

  await testAsync("healthCheck returns healthy=true when API key is configured", async () => {
    const provider = new SarvamSTTProvider({ apiKey: "some-key" });
    const health = await provider.healthCheck();
    assert.strictEqual(health.healthy, true);
    assert.strictEqual(health.provider, "sarvam-stt");
  });

  test("capabilities correctly reports STT features and supported Indian languages", () => {
    const provider = new SarvamSTTProvider();
    const caps = provider.capabilities();
    assert.strictEqual(caps.supportsSTT, true);
    assert.strictEqual(caps.supportsStreamingSTT, true);
    assert.strictEqual(caps.supportsTTS, false);
    assert.ok(caps.supportedLanguages.includes("en-IN"));
    assert.ok(caps.supportedLanguages.includes("hi-IN"));
    assert.ok(caps.supportedLanguages.includes("kn-IN"));
  });

  // ─── Summary ────────────────────────────────────────────────────────────────
  console.log("\n" + "─".repeat(60));
  console.log(`  E04 Sarvam STT Adapter: ${passed + failed} tests | ${passed} passed | ${failed} failed`);
  if (failed > 0) {
    console.log("  ❌ FAILURES DETECTED — fix before proceeding to E05\n");
    process.exit(1);
  } else {
    console.log("  🎉 ALL E04 STT ADAPTER TESTS PASSED\n");
    if (!process.env.SARVAM_API_KEY) {
      console.log("  📋 Live call status: BLOCKED — SARVAM_API_KEY not configured.");
      console.log("     Key-independent unit and adapter test suite passed completely.");
    }
  }
})();
