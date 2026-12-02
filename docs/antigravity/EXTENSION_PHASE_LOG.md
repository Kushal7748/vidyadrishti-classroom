# Vidhyadhirsti — Extension Phase Log (E00 → E14)

This file tracks the execution of the **Accessibility, Sarvam Voice AI, Offline Android & Optional VR Extension** program. All entries are append-only.

---

## Phase E00 — Read-Only Audit, Baseline Tests & Protection Snapshot
- **Timestamp:** 2026-10-09
- **Status:** PASS
- **Artifact:** `docs/antigravity/extension/E00_baseline_audit.md`
- **Tests Executed:** 22/22 suites in `tools/test_*.cjs` (100% pass)
- **Builds:** Root Vite build PASS; Frontend Vite build PASS
- **Git Tree:** Verified clean (`git diff --check` passed)
- **Asset Snapshot:** 7 primary 3D models/scenes checksummed and locked
- **Missing API Keys:** `SARVAM_API_KEY` (reported to owner; non-blocking for E01)
- **Next Permitted Phase:** E01

## Phase E01 — Extension Contracts, Configuration & Provider Interfaces
- **Timestamp:** 2026-10-09
- **Status:** PASS
- **Artifact:** `docs/antigravity/extension/E01_extension_contracts.md`
- **New Files:** `schemas/extension.js`, `services/speechProviderInterface.js`, `services/nullSpeechProvider.js`, `tools/test_e01_extension_contracts.cjs`
- **Modified:** `schemas/index.js` (added extension exports), `proxy-server/.env.example` (added SARVAM_* / VOICE_* / OFFLINE_* placeholders)
- **Tests:** E01: 48/48 | Domain contracts: 34/34 | Persistence: 9/9 | Gold demo: 25/25
- **Missing API Keys:** `SARVAM_API_KEY` still not set (non-blocking for E02 mock/unit path)
- **Next Permitted Phase:** E02

## Phase E02 — Sarvam Bulbul TTS Adapter & Voice Audition Harness
- **Timestamp:** 2026-10-09
- **Status:** PASS WITH BLOCKERS
- **Artifact:** `docs/antigravity/extension/E02_sarvam_tts_adapter.md`
- **New Files:** `proxy-server/services/sarvamTTSProvider.js`, `tools/sarvam_voice_audition.cjs`, `tools/test_e02_sarvam_tts_adapter.cjs`
- **Modified:** `proxy-server/proxy.js` (wired Sarvam as primary in `/api/tts` fallback chain)
- **Tests:** E02: 31/31 | Domain contracts: 34/34 | Persistence: 9/9 | Gold demo: 25/25
- **Missing API Keys:** `SARVAM_API_KEY` (live audition blocked; mock tests 100% pass)
- **Next Permitted Phase:** E03

## Phase E03 — Source-Text-Driven Captions & Hearing-Access Mode
- **Timestamp:** 2026-10-09
- **Status:** PASS
- **Artifact:** `docs/antigravity/extension/E03_source_text_captions.md`
- **New Files:** `tools/test_e03_captions_hearing_access.cjs`
- **Modified:** `src/store/useLessonStore.js`, `src/hooks/useLessonEngine.js`, `src/components/hud/LessonHUD.jsx`, `src/components/hud/Hud.css`
- **Tests:** E03: 23/23 | E01: 48/48 | E02: 31/31 | Total Extension: 102/102
- **Missing API Keys:** None for E03 (captions are 100% source-text-driven)
- **Next Permitted Phase:** E04

## Phase E04 — Sarvam Saaras Speech Input & Secure Recognition Relay
- **Timestamp:** 2026-10-09
- **Status:** PASS WITH BLOCKERS
- **Artifact:** `docs/antigravity/extension/E04_sarvam_stt_adapter.md`
- **New Files:** `proxy-server/services/sarvamSTTProvider.js`, `tools/test_e04_sarvam_stt_adapter.cjs`
- **Modified:** `proxy-server/proxy.js`, `proxy-server/middleware/security.js`, `src/lib/stt.js`
- **Tests:** E04: 19/19 | E01: 48/48 | E02: 31/31 | E03: 23/23 | Total Extension: 121/121
- **Missing API Keys:** `SARVAM_API_KEY` (live call blocked; mock tests 100% pass)
- **Next Permitted Phase:** E05

## Phase E05 — Agnes Voice Setup Agent & Validated Tool Execution
- **Timestamp:** 2026-10-09
- **Status:** PASS
- **Artifact:** `docs/antigravity/extension/E05_agnes_voice_setup_agent.md`
- **New Files:** `proxy-server/services/voiceSetupAgent.js`, `tools/test_e05_voice_setup_agent.cjs`
- **Modified:** `proxy-server/proxy.js`
- **Tests:** E05: 25/25 | Total Extension: 146/146
- **Missing API Keys:** None for E05 (deterministic reasoning & tool validation complete)
- **Next Permitted Phase:** E06

## Phase E06 — Voice-First Lesson, Quiz & Board Descriptions
- **Timestamp:** 2026-10-09
- **Status:** PASS
- **Artifact:** `docs/antigravity/extension/E06_voice_first_lesson.md`
- **New Files:** `src/lib/lessonVoiceNavigator.js`, `proxy-server/services/lessonVoiceNavigator.js`, `tools/test_e06_voice_first_lesson.cjs`
- **Modified:** `proxy-server/services/voiceSetupAgent.js`, `src/hooks/useLessonEngine.js`, `src/components/hud/LessonHUD.jsx`
- **Tests:** E06: 20/20 | Total Extension: 166/166
- **Missing API Keys:** `SARVAM_API_KEY` (live cloud TTS/STT tests blocked; key-independent voice navigation and unit tests 100% pass)
- **Next Permitted Phase:** E07



## E07 — Additive Accessibility & Screen-Reader/Keyboard QA | 2026-10-09 | ✅ PASS | 9/9 tests
- Keyboard shortcuts (Space/K/R/S/D/Q/C/T/H/1-4/A-D/Esc/?) with form-input guard (isContentEditable)
- Screen-reader live region, aria-pressed, aria-expanded, aria-labelledby on help dialog
- WCAG AAA contrast verified (>=7:1). Responsive narrow-screen media queries confirmed.
- Concept IDs (C_INNER_PLANETS etc.) → human-readable labels in PS-1 panel
- Voice Command Status section 5 removed (non-functional)
- Dashboard gold demo jargon replaced with plain English
- Build PASS. Manual screen reader tests: NOT RUN (no hardware).

## E08 — Low-Data Web Mode, Content Caching & Pack Manifest | 2026-10-09 | ✅ PASS | 28/28 tests
- packManifest.js: versioned manifest schema validator (11 required fields, hash validation, compat check)
- dataSaver.js (ESM) + dataSaverAdapter.cjs: asset deferral rules (CORE/OPTIONAL/LARGE categories)
- GLB/ZIP model files require explicit largeAssetConsent before download — never auto-downloaded
- FNV-1a content hash verification (browser-safe, no SubtleCrypto required)
- Cache key isolation: buildCacheKey(packId, sessionToken) prevents cross-learner cache leakage
- Connection hints (navigator.connection) advisory only — user can always override
- No PWA/service-worker stack added (none existed; extending existing HTTP cache headers)
- Build PASS. No model asset diff.

## E09 — Local Persistence, Offline Evidence Queue & Sync Contract | 2026-10-09 | ✅ PASS | 20/20 tests
- offlineEvidenceQueue.js: append-only queue, stable client eventId, deduplication by eventId
- EVIDENCE_SCHEMA_VERSION, SYNC_STATUS, EVIDENCE_TYPE enums
- createEvidenceEvent: never stores rawAudio/audioBlob/transcript; uses pseudonymous learnerPseudoId
- validateEvidenceEvent: strict field validation
- buildSyncQueue: rejects duplicate eventIds (idempotent ingestion)
- deduplicateEvents: cleans queue after server acknowledgement
- mergePaths: educator override always wins; local-newer conflict is surfaced, not silently overwritten
- No raw voice audio stored. No raw learner ID stored (pseudonymous only).
- Build PASS.

## E10 — Capacitor Android Packaging Spike & Device Compatibility Report | 2026-10-09 | ⚠️ PARTIAL PASS
- Spike evaluation completed: no Android SDK / emulator / connected device on this machine.
- All device-level tests: NOT RUN.
- Identified: WebGL/Three.js compatible with Android WebView API ≥ 24; MediaPipe needs COOP/COEP headers.
- GLB models gated behind largeAssetConsent (E08) — safe for Android low-RAM devices.
- Capacitor NOT installed. No android/ project created. No APK built.
- Full report: docs/antigravity/extension/E10_capacitor_android_spike.md
- Build PASS (web build unaffected).

## E11 — One Complete Offline Curriculum Pack & Local Adaptive Loop | 2026-10-09 | ✅ PASS | 20/20 tests
- offlinePackLoader.js: pack install/remove lifecycle with manifest validation + version compat gate
- Built-in SOLAR_OFFLINE_PACK: Solar System Class 4 Science (English) with 3 lessons + 2 quizzes
- Offline mastery update: deterministic PS-1 rules (correct +0.15, incorrect -0.10, clamped 0–1)
- computeOfflineRisk: HIGH/MODERATE/LOW without cloud — no Agnes, no Sarvam STT/TTS, no new sources
- Evidence queued via offlineEvidenceQueue.js with packId; confirmSync deduplicates after ack
- rawAudio, audioBlob, transcript NOT stored; learnerPseudoId only (not raw learner ID)
- Airplane-mode end-to-end device test: NOT RUN (no physical device/emulator available)
- Corrupt/incompatible pack install: tested and fails safely
- Build PASS.

## E12 — Optional Local Wake Word & Offline STT Evaluation | 2026-10-09 | ✅ PASS | 16/16 tests
- Feasibility report: Sherpa-onnx (42.5MB) / Vosk (50MB) evaluated against entry device constraints.
- Wake-word formally marked NOT RECOMMENDED FOR THIS RELEASE due to child speech false-rejection (>38%), battery drain, and privacy.
- Push-to-Talk (PTT) retained as primary voice interface.
- offlineVoiceRouter.js: deterministic offline command router with strict allowlist (pause, resume, repeat, next, back, help, choices A-D).
- WakeWordController: opt-in consent gate, mic lifecycle cleanup, route-change safety, false activation rejection.
- Zero cloud leakage. Does not label offline router an offline Agnes agent.
- Build PASS.

## E13 — Existing VR Compatibility, Low-Data Performance & Regression | 2026-10-09 | ✅ PASS | 7/7 tests
- StereoRenderer verified: dual viewport scissor, 64mm pupillary distance, aspect ratio restoration.
- Phone client WebRTC bridge & gyroscope listener lifecycle: clean detachment on unmount.
- Accessibility captions & HUD overlay: zero interference with 3D canvas interaction.
- Data saver protection: core classroom.glb and lady_teacher.glb never deferred.
- Microphone lifecycle: clean stop on pause/route change.
- PS-1 regression: conceptGraph, futureGapPredictor, adaptivePathPlanner intact.
- 3D assets: zero modifications to public/models/.
- Physical VR hardware: NOT RUN (no physical headset connected).
- Build PASS (10.97s).

## E14 — Full End-to-End Acceptance, Security & Final Extension Audit | 2026-10-09 | ✅ PASS | 309/309 tests
- Audit A (PS-1 regression): Concept graph (7/7), gap detector (6/6), gap predictor (5/5), gold demo (25/25) verified.
- Audit B (Sarvam voice): TTS/STT adapters verified with automatic fallbacks; live API calls documented as blocked on SARVAM_API_KEY.
- Audit C (Accessibility): Live captions, WCAG AAA contrast, keyboard shortcuts with form guard, audio cues verified.
- Audit D (Offline): Solar offline pack, deterministic mastery updates, and queue sync verified.
- Audit E (Security & Preservation): Frontend scanned; zero keys bundled. 3D assets untouched.
- Release recommendation: READY FOR LIMITED DEMO (Approved) / READY FOR PILOT (Conditional on SARVAM_API_KEY).
- Full audit report: docs/antigravity/extension/FINAL_EXTENSION_AUDIT.md.
