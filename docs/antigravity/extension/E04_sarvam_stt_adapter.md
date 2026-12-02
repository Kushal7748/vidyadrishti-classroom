# Phase E04 — Sarvam Saaras Speech Input & Secure Recognition Relay

**Phase:** E04  
**Date:** 2026-10-09  
**Status:** PASS WITH BLOCKERS (Live call blocked on `SARVAM_API_KEY`; 19/19 unit/adapter tests PASS)  
**Next Permitted Phase:** E05  

---

## Changes Made

### New Files
| File | Purpose |
|---|---|
| `proxy-server/services/sarvamSTTProvider.js` | Server-only adapter for Sarvam Saaras STT (`saaras:v1`). Implements `SpeechProviderInterface`. Provides `openRecognitionStream`, `closeRecognitionStream`, `transcribeShortUtterance`, `healthCheck`, and `capabilities`. Enforces strict secret hygiene, transient error retries (429, 5xx), non-retryable error dispatch (400, 401, 403), and typed `RecognitionSession` / `RecognitionEvent` schemas. |
| `tools/test_e04_sarvam_stt_adapter.cjs` | Comprehensive 19-test automated acceptance suite covering session lifecycle, HTTP error handling, audio payload validation, partial vs final event separation, safety rule validation, secret hygiene, and microphone resource cleanup. |

### Modified Files
| File | Change |
|---|---|
| `proxy-server/proxy.js` | Imported and initialized `SarvamSTTProvider`. Added routes `POST /api/stt/transcribe`, `POST /api/stt/session/open`, and `POST /api/stt/session/close`. Increased `express.json` limit to 2MB to accommodate short base64 voice recordings while preserving core route guards. |
| `proxy-server/middleware/security.js` | Adjusted `requestSizeGuard` to allow up to 2MB specifically for `/api/stt` paths while maintaining the 64KB strict boundary for all other endpoints. |
| `src/lib/stt.js` | Upgraded client-side speech input module. Uses `MediaRecorder` targeting `/api/stt/transcribe` with server-side Sarvam Saaras, automatic fallback to browser Web Speech API (`SpeechRecognition`), explicit permission handling, instant mic track release on cancellation, and ephemeral audio memory handling. |

---

## Test Results

### E04 Acceptance Suite
```
node tools/test_e04_sarvam_stt_adapter.cjs
E04 Sarvam STT Adapter: 19 tests | 19 passed | 0 failed
🎉 ALL E04 STT ADAPTER TESTS PASSED
```

Tested scenarios:
1. **Recognition Session Lifecycle**: `openRecognitionStream` creates valid `RecognitionSession`; `closeRecognitionStream` records `closedAt`; idempotent close on unknown sessions.
2. **Short Utterance Transcription**: HTTP 200 returns valid `RecognitionEvent` with non-empty `transcript` and `isFinal: true`. Accepts Buffer and Base64 audio seamlessly.
3. **HTTP Error Handling**: HTTP 400 (bad audio) fails without retrying; HTTP 401 (auth) fails immediately with `HTTP_401`; HTTP 429 triggers exponential backoff; AbortError returns structured `TIMEOUT`.
4. **Audio Input Guardrails**: Empty audio and short buffers (<100 bytes) are rejected with `EMPTY_AUDIO` before hitting the network.
5. **Partial vs Final Event Ordering & Safety Rule**: Verified partial events carry `isFinal: false` and `eventType: 'partial'` for UI listening indicator only; tool execution guard verifies that partial recognition events can NEVER execute application tools.
6. **Secret Hygiene**: Zero occurrences of `SARVAM_API_KEY` in returned objects; missing key triggers structured `NO_API_KEY` failure without network requests.
7. **Resource Cleanup**: MediaStream audio track stoppage simulation confirms hardware mic is deactivated on session end or cancellation.
8. **Capabilities & Health**: Reports `supportsSTT: true`, `supportsStreamingSTT: true`, and 10+ Indic languages.

### Full Extension Regression Test Suite (E01 → E04)
- `tools/test_e01_extension_contracts.cjs`: 48/48 passed
- `tools/test_e02_sarvam_tts_adapter.cjs`: 31/31 passed
- `tools/test_e03_captions_hearing_access.cjs`: 23/23 passed
- `tools/test_e04_sarvam_stt_adapter.cjs`: 19/19 passed
- **Total Extension Tests**: **121/121 passed (100%)**

### Builds & Sanity Checks
- Root Vite build (`npm run build`): PASS (9.44s)
- Frontend Vite build (`npm --prefix frontend run build`): PASS (716ms)
- `git diff --check`: PASS (clean)
- Protected 3D models & assets: Untouched

---

## Blockers & Missing API Keys

- `SARVAM_API_KEY`: Not configured in environment.
  - Live API call is truthfully reported as **BLOCKED / NOT RUN** (no simulated or fake success).
  - Adapter, fallback chain, session management, client recorder, and unit tests are 100% complete.
  - When the user provides `SARVAM_API_KEY`, live transcription can be immediately verified against the Saaras API.

---

## Gate Assessment

- Status: **PASS WITH BLOCKERS**
- Secrets remain server-side; recognition events cannot mutate app state directly; all key-independent tests pass 100%.
- Next permitted phase: **E05 (Agnes Voice Setup Agent & Validated Tool Execution)**.
