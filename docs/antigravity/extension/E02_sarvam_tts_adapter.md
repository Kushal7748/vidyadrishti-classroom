# Phase E02 — Sarvam Bulbul TTS Adapter & Voice Audition Harness

**Phase:** E02  
**Date:** 2026-10-09  
**Status:** PASS WITH BLOCKERS (Live call blocked on `SARVAM_API_KEY`; all 31 unit/adapter tests PASS)  
**Next Permitted Phase:** E03  

---

## Changes Made

### New Files
| File | Purpose |
|---|---|
| `proxy-server/services/sarvamTTSProvider.js` | Server-only adapter for Sarvam Bulbul TTS (`bulbul:v1`). Implements `SpeechProviderInterface`. Sentence-boundary text chunking (<=500 chars), SHA-256 keyed TTL cache, bounded retry/backoff for transient HTTP errors (429, 5xx), non-retryable immediate return (400, 401, 403), strict secret hygiene (never logs `api-subscription-key` or exposes key to browser). |
| `tools/sarvam_voice_audition.cjs` | Voice audition utility supporting 10 Indian educational test prompts across speakers and languages (`en-IN`, `hi-IN`, `kn-IN`). Saves audio samples to `artifacts/audition/` with summary table. |
| `tools/test_e02_sarvam_tts_adapter.cjs` | Comprehensive 31-test mock acceptance test suite for Sarvam Bulbul TTS adapter. |

### Modified Files
| File | Change |
|---|---|
| `proxy-server/proxy.js` | Imported and initialized `SarvamTTSProvider`. Placed Sarvam as first option in the `/api/tts` fallback chain (`sarvam -> orpheus -> gemini`). Added fail-streak detection (cooldown on consecutive failures), non-retryable error fast-path, and silent fallback when key is absent or failing. |

---

## Test Results

### E02 Test Suite
```
node tools/test_e02_sarvam_tts_adapter.cjs
E02 TTS Adapter: 31 tests | 31 passed | 0 failed
🎉 ALL E02 ADAPTER TESTS PASSED
```

Tested scenarios:
1. `chunkText`: Short text, exact boundary text, multi-chunk split, content preservation.
2. `makeCacheKey`: Parameter normalization, language sensitivity, speaker sensitivity, whitespace collapsing.
3. Secret hygiene: Key gated server-side, no key in error/return objects, `SARVAM_API_KEY` presence checks.
4. HTTP 200: Audio output validation, non-empty base64 string.
5. HTTP 400: Non-retryable immediate return.
6. HTTP 401/403: Auth error fast failure with `fallbackReason: http_401` / `http_403`.
7. HTTP 429: Exponential backoff retry up to max retries.
8. HTTP 503: Transient error retry up to max retries.
9. AbortError / Timeout: Structured timeout failure with `fallbackReason: timeout`.
10. Malformed payload: Missing `audios` array rejection.
11. Empty audio: Detection and rejection.
12. Multi-chunk synthesis: Sequenced chunk execution with ordered assembly.
13. Cache: Secondary call with identical parameters returns cached result without network request.
14. Pace clamping: Enforces valid range (`0.5` to `1.5`).
15. Health check: Structured healthy/unhealthy reports.
16. Capabilities: Correctly identifies TTS support and flags STT as deferred.
17. Fallback behavior: Structured error payload allows seamless fallback in `/api/tts`.

### Regression Tests (PS-1 Core)
- `test_domain_contracts.cjs`: 34/34 passed (100%)
- `test_supabase_persistence.cjs`: 9/9 passed (100%)
- `test_gold_demo_orchestration.cjs`: 25/25 passed (100%)

### Builds & Sanity Checks
- Root Vite build (`npm run build`): PASS (10.12s)
- Frontend Vite build (`npm --prefix frontend run build`): PASS (808ms)
- `git diff --check`: PASS (clean)
- Protected 3D models: Untouched

---

## Blockers & Missing API Keys

- `SARVAM_API_KEY`: Not set in environment.
  - Live API call is accurately reported as **BLOCKED / NOT RUN** (no simulated or false success).
  - Adapter, fallback chain, chunking, caching, and unit tests are 100% complete.
  - Once user provides `SARVAM_API_KEY`, live audition can be run immediately via:
    ```bash
    SARVAM_API_KEY=<key> node tools/sarvam_voice_audition.cjs en-IN
    ```

---

## Gate Assessment

- Status: **PASS WITH BLOCKERS**
- All key-independent requirements fulfilled.
- Next permitted phase: **E03 (Source-Text-Driven Captions & Hearing-Access Mode)**.
