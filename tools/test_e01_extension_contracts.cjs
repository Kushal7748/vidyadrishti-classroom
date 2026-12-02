/**
 * E01 — Extension Contracts Test Suite
 *
 * Tests:
 * 1.  SpeechSynthesisRequest: valid, missing text, invalid language, text too long, bad pace
 * 2.  SpeechSynthesisResult: valid, missing fields
 * 3.  RecognitionSession: valid, invalid status
 * 4.  RecognitionEvent: valid, partial/final ordering
 * 5.  VoiceIntent: valid, allowlist enforcement (unknown tool rejected)
 * 6.  VoiceToolRequest: valid, unknown tool rejected, missing required fields
 * 7.  VoiceToolResult: valid, bad status enum
 * 8.  CaptionEvent: valid, missing speaker
 * 9.  OfflinePackManifest: valid, missing packId
 * 10. OfflineEvidenceEvent: valid, invalid syncStatus
 * 11. SyncResult: valid, invalid status
 * 12. No client-facing contract contains secrets
 * 13. VOICE_TOOL_ALLOWLIST completeness check
 * 14. SUPPORTED_LANGUAGE_CODES are valid BCP-47 format
 * 15. NullSpeechProvider interface compliance
 */

"use strict";

const assert = require("assert");

const {
  VOICE_TOOL_ALLOWLIST,
  SUPPORTED_LANGUAGE_CODES,
  TTS_MAX_TEXT_CHARS,
  validateSpeechSynthesisRequest,
  validateSpeechSynthesisResult,
  validateRecognitionSession,
  validateRecognitionEvent,
  validateVoiceIntent,
  validateVoiceToolRequest,
  validateVoiceToolResult,
  validateCaptionEvent,
  validateOfflinePackManifest,
  validateOfflineEvidenceEvent,
  validateSyncResult,
} = require("../proxy-server/schemas/extension");

const {
  SpeechProviderInterface,
  registerProvider,
  getProvider,
  listProviders,
} = require("../proxy-server/services/speechProviderInterface");

const { NullSpeechProvider } = require("../proxy-server/services/nullSpeechProvider");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (e) {
    console.error(`  ❌ ${name}`);
    console.error(`     ${e.message}`);
    failed++;
  }
}

// ─── 1. SpeechSynthesisRequest ────────────────────────────────────────────────
console.log("\n── 1. SpeechSynthesisRequest ──");

test("Valid request passes", () => {
  const r = validateSpeechSynthesisRequest({ text: "Hello class!", language: "en-IN" });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Missing text is rejected", () => {
  const r = validateSpeechSynthesisRequest({ language: "en-IN" });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("text")));
});

test("Missing language is rejected", () => {
  const r = validateSpeechSynthesisRequest({ text: "Hello" });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("language")));
});

test("Unsupported language code is rejected", () => {
  const r = validateSpeechSynthesisRequest({ text: "Hello", language: "xx-ZZ" });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("SUPPORTED_LANGUAGE_CODES")));
});

test("Text exceeding max chars is rejected", () => {
  const longText = "A".repeat(TTS_MAX_TEXT_CHARS + 1);
  const r = validateSpeechSynthesisRequest({ text: longText, language: "en-IN" });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("max length")));
});

test("Pace below minimum is rejected", () => {
  const r = validateSpeechSynthesisRequest({ text: "Hi", language: "en-IN", pace: 0.1 });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("pace")));
});

test("Pace above maximum is rejected", () => {
  const r = validateSpeechSynthesisRequest({ text: "Hi", language: "en-IN", pace: 99 });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("pace")));
});

test("Valid Hindi request passes", () => {
  const r = validateSpeechSynthesisRequest({ text: "नमस्ते", language: "hi-IN", pace: 0.85 });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

// ─── 2. SpeechSynthesisResult ─────────────────────────────────────────────────
console.log("\n── 2. SpeechSynthesisResult ──");

test("Valid result passes", () => {
  const r = validateSpeechSynthesisResult({ requestId: "req-1", status: "ok", provider: "sarvam" });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Missing requestId is rejected", () => {
  const r = validateSpeechSynthesisResult({ status: "ok" });
  assert.strictEqual(r.valid, false);
});

test("Invalid status enum is rejected", () => {
  const r = validateSpeechSynthesisResult({ requestId: "req-1", status: "unknown_status" });
  assert.strictEqual(r.valid, false);
});

// ─── 3. RecognitionSession ────────────────────────────────────────────────────
console.log("\n── 3. RecognitionSession ──");

test("Valid open session passes", () => {
  const r = validateRecognitionSession({ sessionId: "sess-1", status: "open", openedAt: Date.now() });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Invalid status enum is rejected", () => {
  const r = validateRecognitionSession({ sessionId: "sess-1", status: "flying" });
  assert.strictEqual(r.valid, false);
});

test("Missing sessionId is rejected", () => {
  const r = validateRecognitionSession({ status: "open" });
  assert.strictEqual(r.valid, false);
});

// ─── 4. RecognitionEvent ──────────────────────────────────────────────────────
console.log("\n── 4. RecognitionEvent ──");

test("Valid partial event passes", () => {
  const r = validateRecognitionEvent({ sessionId: "s-1", eventType: "partial", transcript: "I want", isFinal: false });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Valid final event passes", () => {
  const r = validateRecognitionEvent({ sessionId: "s-1", eventType: "final", transcript: "Class 4 Science", isFinal: true, confidence: 0.93 });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Unknown eventType is rejected", () => {
  const r = validateRecognitionEvent({ sessionId: "s-1", eventType: "streaming" });
  assert.strictEqual(r.valid, false);
});

test("Confidence out of range [0,1] is rejected", () => {
  const r = validateRecognitionEvent({ sessionId: "s-1", eventType: "final", confidence: 1.5 });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("confidence")));
});

// ─── 5. VoiceIntent ───────────────────────────────────────────────────────────
console.log("\n── 5. VoiceIntent ──");

test("Valid intent with allowlisted tool passes", () => {
  const r = validateVoiceIntent({ transcript: "Class 4 Science", resolvedTool: "set_class", confidence: 0.9 });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Unknown tool name is rejected", () => {
  const r = validateVoiceIntent({ transcript: "drop all tables", resolvedTool: "exec_sql", confidence: 0.99 });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("allowlist")));
});

test("All 18 spec tools are in the allowlist", () => {
  const requiredTools = [
    "get_setup_options", "set_class", "set_subject", "set_topic", "set_language",
    "set_teacher_profile", "set_learning_mode", "set_voice_preferences", "get_current_setup",
    "confirm_and_start", "pause_lesson", "resume_lesson", "repeat_last_explanation",
    "set_speech_pace", "explain_more_simply", "describe_whiteboard",
    "read_quiz_question", "select_quiz_option", "get_current_lesson_status",
  ];
  for (const tool of requiredTools) {
    assert.ok(VOICE_TOOL_ALLOWLIST.includes(tool), `Tool '${tool}' missing from VOICE_TOOL_ALLOWLIST`);
  }
});

// ─── 6. VoiceToolRequest ──────────────────────────────────────────────────────
console.log("\n── 6. VoiceToolRequest ──");

test("Valid tool request passes", () => {
  const r = validateVoiceToolRequest({
    requestId: "req-100",
    tool: "set_subject",
    arguments: { subject: "Science" },
    actor: "learner",
  });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Unknown tool name in VoiceToolRequest is rejected", () => {
  const r = validateVoiceToolRequest({
    requestId: "req-101",
    tool: "delete_learner",
    arguments: {},
  });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("allowlist")));
});

test("Missing requestId is rejected", () => {
  const r = validateVoiceToolRequest({ tool: "set_class", arguments: {} });
  assert.strictEqual(r.valid, false);
});

test("Missing arguments is rejected", () => {
  const r = validateVoiceToolRequest({ requestId: "req-102", tool: "set_class" });
  assert.strictEqual(r.valid, false);
});

// ─── 7. VoiceToolResult ───────────────────────────────────────────────────────
console.log("\n── 7. VoiceToolResult ──");

test("Valid success result passes", () => {
  const r = validateVoiceToolResult({ requestId: "req-200", tool: "set_class", status: "success", spokenResponse: "Great, Class 4!" });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Invalid status enum is rejected", () => {
  const r = validateVoiceToolResult({ requestId: "req-201", tool: "set_class", status: "maybe" });
  assert.strictEqual(r.valid, false);
});

// ─── 8. CaptionEvent ──────────────────────────────────────────────────────────
console.log("\n── 8. CaptionEvent ──");

test("Valid caption event passes", () => {
  const r = validateCaptionEvent({
    utteranceId: "utt-1",
    text: "Today we will learn about fractions.",
    speaker: "Teacher",
    language: "en-IN",
    chunkIndex: 0,
    totalChunks: 1,
  });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Missing speaker is rejected", () => {
  const r = validateCaptionEvent({ utteranceId: "utt-2", text: "Hello" });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("speaker")));
});

test("Missing text is rejected", () => {
  const r = validateCaptionEvent({ utteranceId: "utt-3", speaker: "Teacher" });
  assert.strictEqual(r.valid, false);
});

// ─── 9. OfflinePackManifest ───────────────────────────────────────────────────
console.log("\n── 9. OfflinePackManifest ──");

test("Valid manifest passes", () => {
  const r = validateOfflinePackManifest({
    packId: "pack-001",
    version: "1.0.0",
    language: "en-IN",
    contentVersion: "2026-10-01",
    assets: [{ path: "lesson.json", sha256: "abc123", sizeBytes: 4096, type: "lesson" }],
    compatibilityVersion: "1.0.0",
  });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Missing packId is rejected", () => {
  const r = validateOfflinePackManifest({
    version: "1.0.0", language: "en-IN", contentVersion: "2026-10-01",
    assets: [], compatibilityVersion: "1.0.0",
  });
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some((e) => e.includes("packId")));
});

// ─── 10. OfflineEvidenceEvent ─────────────────────────────────────────────────
console.log("\n── 10. OfflineEvidenceEvent ──");

test("Valid offline evidence event passes", () => {
  const r = validateOfflineEvidenceEvent({
    eventId: "evt-001",
    learnerId: "learner-1",
    conceptId: "C_FRACTIONS",
    eventType: "quiz_response",
    createdAt: new Date().toISOString(),
    syncStatus: "local_only",
    score: 0.8,
    isCorrect: true,
  });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Invalid syncStatus is rejected", () => {
  const r = validateOfflineEvidenceEvent({
    eventId: "evt-002", learnerId: "learner-1", conceptId: "C_FRACTIONS",
    eventType: "quiz_response", createdAt: new Date().toISOString(), syncStatus: "flying",
  });
  assert.strictEqual(r.valid, false);
});

// ─── 11. SyncResult ───────────────────────────────────────────────────────────
console.log("\n── 11. SyncResult ──");

test("Valid sync result passes", () => {
  const r = validateSyncResult({
    learnerId: "learner-1", status: "success", syncedAt: new Date().toISOString(),
    eventsSynced: 5, eventsSkipped: 0, conflictsDetected: 0,
  });
  assert.strictEqual(r.valid, true, JSON.stringify(r.errors));
});

test("Invalid status is rejected", () => {
  const r = validateSyncResult({ learnerId: "learner-1", status: "uploaded", syncedAt: new Date().toISOString() });
  assert.strictEqual(r.valid, false);
});

// ─── 12. No secrets in contract module ───────────────────────────────────────
console.log("\n── 12. Secret hygiene check ──");

test("extension.js module does not contain any API key value", () => {
  const fs = require("fs");
  const src = fs.readFileSync(require.resolve("../proxy-server/schemas/extension"), "utf8");
  // Check no raw key patterns like 'sk-', 'Bearer ', etc.
  assert.ok(!/sk-[A-Za-z0-9]{10,}/.test(src), "Found possible API key in extension.js");
  assert.ok(!/Bearer [A-Za-z0-9_\-]{10,}/.test(src), "Found Bearer token in extension.js");
  assert.ok(!src.includes("your_sarvam_api_key_here"), "Found placeholder key in extension.js");
});

test("speechProviderInterface.js does not reference env keys", () => {
  const fs = require("fs");
  const src = fs.readFileSync(require.resolve("../proxy-server/services/speechProviderInterface"), "utf8");
  assert.ok(!/sk-[A-Za-z0-9]{10,}/.test(src), "Found possible API key in interface");
  assert.ok(!src.includes("SARVAM_API_KEY"), "speechProviderInterface should not reference SARVAM_API_KEY directly");
});

// ─── 13. VOICE_TOOL_ALLOWLIST uniqueness ──────────────────────────────────────
console.log("\n── 13. Tool allowlist ──");

test("No duplicate entries in VOICE_TOOL_ALLOWLIST", () => {
  const unique = new Set(VOICE_TOOL_ALLOWLIST);
  assert.strictEqual(unique.size, VOICE_TOOL_ALLOWLIST.length, "Duplicate tool names found in allowlist");
});

test("All allowlist entries are non-empty strings", () => {
  for (const t of VOICE_TOOL_ALLOWLIST) {
    assert.ok(typeof t === "string" && t.trim().length > 0, `Invalid entry in allowlist: '${t}'`);
  }
});

// ─── 14. SUPPORTED_LANGUAGE_CODES format ─────────────────────────────────────
console.log("\n── 14. Language codes format ──");

test("Language codes match BCP-47 pattern (xx-XX)", () => {
  const bcp47 = /^[a-z]{2,3}-[A-Z]{2,3}$/;
  for (const code of SUPPORTED_LANGUAGE_CODES) {
    assert.ok(bcp47.test(code), `Language code '${code}' does not match BCP-47 pattern`);
  }
});

test("en-IN is always supported", () => {
  assert.ok(SUPPORTED_LANGUAGE_CODES.includes("en-IN"), "en-IN missing from SUPPORTED_LANGUAGE_CODES");
});

// ─── 15. NullSpeechProvider interface compliance ──────────────────────────────
console.log("\n── 15. NullSpeechProvider ──");

test("NullSpeechProvider is an instance of SpeechProviderInterface", () => {
  const p = new NullSpeechProvider();
  assert.ok(p instanceof SpeechProviderInterface);
});

test("NullSpeechProvider.synthesize returns failed status", async () => {
  const p = new NullSpeechProvider();
  const result = await p.synthesize({ text: "hello", language: "en-IN", requestId: "test-1" });
  assert.strictEqual(result.status, "failed");
  assert.ok(result.error && result.error.length > 0);
});

test("NullSpeechProvider.healthCheck returns healthy=false", async () => {
  const p = new NullSpeechProvider();
  const result = await p.healthCheck();
  assert.strictEqual(result.healthy, false);
  assert.strictEqual(result.provider, "null");
});

test("NullSpeechProvider.capabilities returns supportsTTS=false", async () => {
  const p = new NullSpeechProvider();
  const result = await p.capabilities();
  assert.strictEqual(result.supportsTTS, false);
  assert.strictEqual(result.supportsSTT, false);
});

test("NullSpeechProvider can be registered and retrieved", () => {
  registerProvider("null-test", new NullSpeechProvider());
  const retrieved = getProvider("null-test");
  assert.ok(retrieved instanceof NullSpeechProvider);
  assert.ok(listProviders().includes("null-test"));
});

test("registerProvider rejects non-SpeechProviderInterface objects", () => {
  assert.throws(() => {
    registerProvider("bad", { synthesize: () => {} });
  }, /must extend SpeechProviderInterface/);
});

// ─── Final Summary ─────────────────────────────────────────────────────────────
console.log(`\n${"─".repeat(60)}`);
console.log(`  E01 Extension Contracts: ${passed + failed} tests | ${passed} passed | ${failed} failed`);
if (failed === 0) {
  console.log("  🎉 ALL E01 CONTRACT TESTS PASSED");
} else {
  console.log("  ❌ FAILURES DETECTED — fix before proceeding to E02");
  process.exit(1);
}
