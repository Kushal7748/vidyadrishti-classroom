# Phase E01 — Extension Contracts, Configuration & Provider Interfaces

**Phase:** E01  
**Date:** 2026-10-09  
**Status:** PASS  
**Next Permitted Phase:** E02  

---

## Changes Made

### New Files
| File | Purpose |
|---|---|
| `proxy-server/schemas/extension.js` | 11 new typed schemas: `SpeechSynthesisRequest`, `SpeechSynthesisResult`, `RecognitionSession`, `RecognitionEvent`, `VoiceIntent`, `VoiceToolRequest`, `VoiceToolResult`, `CaptionEvent`, `OfflinePackManifest`, `OfflineEvidenceEvent`, `SyncResult` |
| `proxy-server/services/speechProviderInterface.js` | Abstract `SpeechProviderInterface` class + provider registry (`registerProvider`, `getProvider`, `selectProvider`) |
| `proxy-server/services/nullSpeechProvider.js` | Safe stub provider — all methods return structured error/null results, no network calls |
| `tools/test_e01_extension_contracts.cjs` | 48-test E01 acceptance suite |

### Modified Files
| File | Change |
|---|---|
| `proxy-server/schemas/index.js` | Added imports and exports for all 11 extension schemas + constants |
| `proxy-server/.env.example` | Added all `SARVAM_*`, `VOICE_*` and `OFFLINE_*` config placeholders |

---

## Test Results

```
E01 Extension Contracts: 48 tests | 48 passed | 0 failed
🎉 ALL E01 CONTRACT TESTS PASSED
```

Regression checks (PS-1 core):
- `test_domain_contracts.cjs`: 34/34 passed
- `test_supabase_persistence.cjs`: 9/9 passed  
- `test_gold_demo_orchestration.cjs`: 25/25 passed

Builds: Root `npm run build` ✓ (10.76s) | Frontend `npm run build` ✓ (750ms)  
`git diff --check`: PASS  
3D assets: Untouched (verified by checksums from E00)

---

## Key Contracts Established

- **VOICE_TOOL_ALLOWLIST**: 19 tools, strict allowlist enforcement — unknown tool names rejected at validation
- **SUPPORTED_LANGUAGE_CODES**: 10 Indian language codes (BCP-47), configurable via env
- **TTS chunking**: 500 char max per request (configurable)
- **Pace bounds**: 0.5–1.5 (configurable), default 0.85 for instructional speech
- **Caption contract**: `utteranceId` + exact `text` + `speaker` — never from ASR of lesson audio
- **Provider registry**: `selectProvider()` falls back through `sarvam → orpheus → browser`

---

## Missing Keys (Status)
- `SARVAM_API_KEY`: Not yet set. **Required for E02 live TTS test.**  
  Owner query from E00 remains open. E02 key-independent adapter and mock tests can proceed immediately.

## Gate: PASS → Next: E02
