# Phase E00 — Baseline Audit, Test Verification & Protection Snapshot

**Document Version:** 1.0.0  
**Phase:** E00 (Read-Only Audit, Baseline Tests & Protection Snapshot)  
**Date:** 2026-10-09  
**Status:** PASS  
**Next Permitted Phase:** E01  

---

## 1. Executive Summary

This read-only audit establishes the baseline for the **Accessibility, Sarvam Voice AI, Offline Android & Optional VR Extension** program (`E00 → E14`). In accordance with the Master Execution Rules:
- The existing 30-phase PS-1 system, learner intelligence core, and gold demo orchestration have been independently verified by running all 22 test suites in `tools/`.
- Both frontend applications (`/` on port 5173 and `/frontend` on port 5174) compile cleanly with 0 TypeScript/JSX errors.
- All 3D assets (`.glb`, `.gltf`, binary buffers, textures) have been surveyed, verified intact, and recorded with SHA-256 checksums.
- Environment variables and secrets have been inventoried safely without leaking keys.
- **Key Blocker / Missing API Key identified:** `SARVAM_API_KEY` is not present in `.env`. An explicit request has been surfaced to the project owner.

---

## 2. Test Execution & Baseline Verification

All 22 test suites located in `tools/test_*.cjs` were executed sequentially:

| Test Suite | Associated Domain / Phase | Result | Details |
|---|---|---|---|
| `test_adaptive_lesson.cjs` | Dynamic lesson structure generation | **PASS** | Validated adaptive lesson schema |
| `test_additive_ui_components.cjs` | Phase 21 additive learner UI | **PASS** | Visual telemetry and confidence dials |
| `test_agnes_client.cjs` | Agnes 3.0 Flash AI client & backoff | **PASS** | Token usage, tool schema, rate limits |
| `test_concept_graph.cjs` | NCERT concept graph & prerequisites | **PASS** | Directed DAG traversal & validation |
| `test_domain_contracts.cjs` | Core data contracts & schemas | **PASS** | All 15 domain contracts valid |
| `test_evidence_engine.cjs` | Bayesian & performance evidence | **PASS** | Evidence aggregation and weight scoring |
| `test_gap_detector.cjs` | Real-time mastery gap detection | **PASS** | Identified concept gaps with severity |
| `test_gap_predictor.cjs` | Downstream risk prediction | **PASS** | Predictive trajectory on future concepts |
| `test_gold_demo_orchestration.cjs` | End-to-end Gold Demo lifecycle | **PASS** (25/25) | Complete evidence → replan → voice flow |
| `test_knowledge_trust_agent.cjs` | Phase 18 Knowledge Trust Agent | **PASS** | Multi-source conflict resolution |
| `test_learner_adaptation_agent.cjs` | Phase 17 Adaptation Agent | **PASS** | Autonomous DAG adaptation & locks |
| `test_learner_model.cjs` | Phase 04 Learner profile tracking | **PASS** (6/6) | Persistent mastery state & telemetry |
| `test_lesson_safety_p22.cjs` | Phase 22 Adversarial safety guard | **PASS** | 100% rejection of hallucinated claims |
| `test_mastery_aggregator.cjs` | Dynamic score aggregation | **PASS** | Continuous mastery computation |
| `test_path_planner.cjs` | Phase 08 Topological path planner | **PASS** | Strict topological order + remediation |
| `test_phase25_acceptance_suite.cjs` | Integrated system acceptance | **PASS** | Comprehensive multi-agent validation |
| `test_replanning_loop_e2e.cjs` | Phase 20 E2E replanning loop | **PASS** | Evidence → trigger → replan → verify |
| `test_runtime_engine_integration.cjs`| Phase 09 Runtime hook bridge | **PASS** | Lesson state machine integration |
| `test_security_performance_p23_p24.cjs`| Security, caching & performance | **PASS** (60/60) | L1/L2 caches, backoff, sanitized inputs |
| `test_source_trust.cjs` | Phases 11–13 Source provenance | **PASS** (8/8) | Ingestion, claim extraction, snapshots |
| `test_supabase_persistence.cjs` | Phase 03 Database foundation | **PASS** (9/9) | Tables, FKs, audit trail persistence |
| `test_voice_action_agent.cjs` | Phase 19 Voice Action Agent | **PASS** (9/9) | STT/TTS command execution & safeguards |

**Total Test Result:** 22/22 suites passed (0 failures).

---

## 3. Build & Runtime Output

- **Root App Build (`npm run build`):**
  - Vite v5 production bundle generated cleanly in `dist/` (build time: 9.97s).
- **Landing Page Build (`cd frontend && npm run build`):**
  - `tsc -b && vite build` succeeded in 1.08s with 0 errors.
- **Git Tree Check (`git diff --check`):**
  - Passed cleanly with 0 whitespace errors or conflict markers.

---

## 4. Protected 3D Assets Snapshot

The following 3D assets in `public/models/` are frozen and protected against modification:

| File Path | Size | SHA-256 Checksum |
|---|---|---|
| `public/models/classroom.glb` | 31,207,652 B | `4bab19fd5871f4a5ca7536d372c08f97f828dc984b160472be1600bb0b7326d6` |
| `public/models/emilian.glb` | 4,690,896 B | `43c396be7f9500e66066d24ac78d61c25eaecb9809ec4ae66ddb9117ddae51fa` |
| `public/models/emilian-avatar.glb`| 4,933,284 B | `0984eff5df4021e4a200f8445cb9218a6b357c946bf0fd46ef768e324e9fc864` |
| `public/models/cop/scene.gltf` | 1,016,701 B | `28732e33a831617c52133e2deaa35e1de9373b18287a168bde83784b531f7bf1` |
| `public/models/cop/scene.bin` | 11,725,388 B | `0f4975c2fe45cd0a05454c96646a135e85c7db6bbcd85e9ce269852d8494c061` |
| `public/models/peasant/scene.gltf`| 53,005 B | `bc21c8ca7788a9d5c85b32eba5906da78f07f7c24790bc0618bb76f64150a070` |
| `public/models/peasant/scene.bin` | 171,660 B | `26c84836e7809073cca02ebce66477c87e0b575d48817500685b804194d02216` |

*Verification Rule:* Any future phase altering any of the above files will be rejected immediately.

---

## 5. Existing Provider Integrations & Lesson Engine Path

1. **Reasoning / LLM:** Agnes 3.0 Flash / Gemini 2.5 Flash (`proxy-server/services/agnesService.js`).
2. **Persistence:** Supabase PostgreSQL with client fallback to in-memory store.
3. **Current Speech Synthesis (TTS):**
   - Primary: Orpheus neural TTS endpoint via `http://127.0.0.1:5005/v1/audio/speech`.
   - Secondary / Fallback: Browser native `window.speechSynthesis` with pitch/rate jitter.
4. **Captions Contract:**
   - Driven exclusively by the lesson plan's structured speech lines and events (`st.setCaption(line, speaker)` in `useLessonStore.js`).
   - Displayed in `LessonHUD.jsx`.
   - **Never derived from re-transcribing generated audio.**
5. **Mobile Packaging & Offline Status:**
   - No Service Worker, PWA manifest, or Capacitor/Android wrapper currently exists.
   - All runtime assets are served statically.

---

## 6. Environment Variable Inventory & Missing Keys

### Present Variables (Names Only)
- `GEMINI_API_KEY` (Present)
- `AGNES_API_KEY` (Present)
- `AGNES_BASE_URL` (Present)
- `AGNES_MODEL` (Present)
- `SUPABASE_URL` (Present)
- `SUPABASE_SERVICE_ROLE_KEY` (Present)
- `ORPHEUS_TTS_URL` (Present)

### Missing Keys for Extension Scope
- **`SARVAM_API_KEY`**: Not present in `proxy-server/.env`.
  - Required for live Sarvam Saaras realtime STT and Sarvam Bulbul v4 Flash TTS in Phase E02/E03.
  - Phase E01 (Contracts & Interfaces) can proceed independently without the live key.

---

## 7. Gate Decision

- **Gate Status:** **PASS**
- **Read-Only Compliance:** Confirmed. No application code or 3D assets modified.
- **Next Permitted Phase:** **E01 — Extension Contracts, Configuration & Provider Interfaces**.
