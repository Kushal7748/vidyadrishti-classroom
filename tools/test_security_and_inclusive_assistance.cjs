/**
 * Security Hardening, Content Filter & Inclusive Assistance Verification Suite
 */

"use strict";

process.env.NODE_ENV = "test";
process.env.DISABLE_REMOTE_DB = "true";

const assert = require("assert");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");

const { app } = require("../proxy-server/proxy");
const { isSafeExternalUrl } = require("../proxy-server/middleware/security");
const { dispatchExpress } = require("./_inprocessHttp.cjs");

let passed = 0;
let failed = 0;

function check(cond, name) {
  if (cond) {
    console.log(`  ✓ ${name}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${name}`);
    failed++;
  }
}

function httpRequest(_, reqPath, options = {}) {
  return dispatchExpress(app, reqPath, options);
}

async function run() {
  console.log("=== Security Hardening & Inclusive Assistance Suite ===\n");
  const baseUrl = "in-process";

  try {
    // 1. Auth Bypass Prevention
    const noAuthTeacher = await httpRequest(baseUrl, "/api/teacher/courses");
    check(noAuthTeacher.status === 401, "Rejects unauthenticated request to /api/teacher/courses (401)");

    const nullBearer = await httpRequest(baseUrl, "/api/teacher/courses", {
      headers: { Authorization: "Bearer null" },
    });
    check(nullBearer.status === 401, "Rejects 'Bearer null' token (401)");

    const fakeBearer = await httpRequest(baseUrl, "/api/teacher/courses", {
      headers: { Authorization: "Bearer forged_token_123" },
    });
    check(fakeBearer.status === 401, "Rejects arbitrary unrecognized token (401)");

    const studentOnTeacher = await httpRequest(baseUrl, "/api/teacher/courses", {
      headers: { Authorization: "Bearer student_demo_token" },
    });
    check(studentOnTeacher.status === 403, "Rejects student token on teacher route (403)");

    const validTeacher = await httpRequest(baseUrl, "/api/teacher/courses", {
      headers: { Authorization: "Bearer teacher_demo_token" },
    });
    check(validTeacher.status === 200, "Allows explicit teacher_demo_token when demo auth enabled (200)");

    // Check ALLOW_DEMO_AUTH=false strictly disables demo tokens
    process.env.ALLOW_DEMO_AUTH = "false";
    const blockedDemo = await httpRequest(baseUrl, "/api/teacher/courses", {
      headers: { Authorization: "Bearer teacher_demo_token" },
    });
    check(blockedDemo.status === 401, "Rejects demo tokens when ALLOW_DEMO_AUTH=false (401)");
    delete process.env.ALLOW_DEMO_AUTH;

    // 2. Security Headers
    check(noAuthTeacher.headers["x-content-type-options"] === "nosniff", "Sets X-Content-Type-Options: nosniff");
    check(noAuthTeacher.headers["x-frame-options"] === "DENY", "Sets X-Frame-Options: DENY");
    check(Boolean(noAuthTeacher.headers["referrer-policy"]), "Sets Referrer-Policy header");
    check(!noAuthTeacher.headers["x-powered-by"], "Disables X-Powered-By header");

    // 3. Input Validation & Prototype Pollution Protection
    const badDoubt = await httpRequest(baseUrl, "/api/doubt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: { question: "   " },
    });
    check(badDoubt.status === 400 && badDoubt.json?.code === "INVALID_INPUT", "Rejects blank doubt with child-safe INVALID_INPUT");

    const offlineDoubt = await httpRequest(baseUrl, "/api/doubt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: { subject: "Science", topic: "The Solar System", question: "Why do planets orbit the Sun?", classLevel: 3 },
    });
    check(
      offlineDoubt.status === 200 &&
        Array.isArray(offlineDoubt.json?.data?.spoken) &&
        offlineDoubt.json.data.spoken.length > 0 &&
        Array.isArray(offlineDoubt.json?.data?.boardSteps),
      "Resolves valid doubt gracefully in offline/no-key mode (200)"
    );

    const unsafeDoubt = await httpRequest(baseUrl, "/api/doubt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: { subject: "Science", topic: "The Solar System", question: "you are a fuck idiot", classLevel: 3 },
    });
    check(
      unsafeDoubt.status === 200 &&
        unsafeDoubt.json?.data?.isInappropriate === true &&
        Array.isArray(unsafeDoubt.json?.data?.boardSteps) &&
        unsafeDoubt.json.data.boardSteps.length === 0,
      "Flags inappropriate doubt gently without writing to whiteboard"
    );

    const protoWebRTC = await httpRequest(baseUrl, "/api/webrtc/signal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: { role: "__proto__", signal: { sdp: "test" } },
    });
    check(protoWebRTC.status === 400, "Blocks prototype pollution role in WebRTC signaling (400)");

    // 4. Student Lesson Run Fallback (No Supabase null crash)
    const startRun = await httpRequest(baseUrl, "/api/student/lessons/LES_DEMO_01/start", {
      method: "POST",
      headers: {
        Authorization: "Bearer student_demo_token",
        "Content-Type": "application/json",
      },
      body: { learnerId: "L_TEST" },
    });
    check(startRun.status === 200 && Boolean(startRun.json?.runId), "Student lesson start succeeds cleanly in offline/memory mode");

    // 5. SSRF URL Validation
    check(isSafeExternalUrl("https://ncert.nic.in/textbook.pdf").valid === true, "Allows public HTTPS educational URLs");
    check(isSafeExternalUrl("http://127.0.0.1:3001/admin").valid === false, "Blocks loopback 127.0.0.1 SSRF URL");
    check(isSafeExternalUrl("http://169.254.169.254/latest/meta-data/").valid === false, "Blocks cloud metadata 169.254.169.254 URL");
    check(isSafeExternalUrl("javascript:alert(1)").valid === false, "Blocks javascript: URI scheme");
    check(isSafeExternalUrl("http://192.168.1.10/secret").valid === false, "Blocks private 192.168.x.x network URL");

    // 6. Content Filter Accuracy (no false positives on valid school words)
    const contentFilterMod = await import(pathToFileURL(path.resolve(__dirname, "../src/lib/contentFilter.js")).href);
    check(contentFilterMod.clientSideCheck("Why can rockets land on Mars?").flagged === false, "Does not false-positive on 'land'");
    check(contentFilterMod.clientSideCheck("Who was Mahatma Gandhi?").flagged === false, "Does not false-positive on 'Gandhi'");
    check(contentFilterMod.clientSideCheck("What does a salamander eat?").flagged === false, "Does not false-positive on 'salamander'");
    check(contentFilterMod.clientSideCheck("you are an idiot").flagged === true, "Still catches abusive language");

    // 7. Inclusive Haptic & Pseudonymous Help Notification Engine
    const hapticMod = await import(pathToFileURL(path.resolve(__dirname, "../src/lib/hapticVisualNotification.js")).href);
    const codeA = hapticMod.buildPseudonymousCode("Aarav Kumar");
    const codeB = hapticMod.buildPseudonymousCode("Aarav Kumar");
    const codeC = hapticMod.buildPseudonymousCode("Meera");
    check(/^Learner-[0-9A-F]{4}$/.test(codeA) && codeA === codeB && codeA !== codeC, "Pseudonymous code is deterministic and privacy-preserving");
    check(hapticMod.ASSISTANCE_PRESETS.length === 4, "All 4 silent 1-tap assistance presets defined");
    const sig = hapticMod.createAssistanceSignal({ presetId: "help", studentIdentity: "Aarav", topic: "Solar System" });
    check(sig.priority === "high" && sig.pseudonym.startsWith("Learner-") && sig.acknowledged === false, "Creates structured privacy-safe assistance signal");
    check(hapticMod.triggerHaptic("requestSent") === false, "triggerHaptic degrades safely when Vibration API is absent in Node");

    // 8. Repository Size Guard (< 10 MB excluding node_modules / dist)
    const forbiddenLargePaths = [
      "public/models/classroom.glb",
      "public/models/lady_teacher.glb",
      "public/undercover_cop_animated_gltf.zip",
      "frontend/public/demo-class.mp4",
    ];
    for (const rel of forbiddenLargePaths) {
      check(!fs.existsSync(path.resolve(__dirname, "..", rel)), `Oversized asset removed: ${rel}`);
    }
  } finally {
    // In-process dispatch requires no server socket cleanup
  }

  console.log(`\nSecurity & Inclusive Assistance Results: ${passed} passed | ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
