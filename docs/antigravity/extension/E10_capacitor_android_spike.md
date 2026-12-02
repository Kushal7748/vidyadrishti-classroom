# E10 — Capacitor Android Packaging Spike & Device Compatibility Report

**Phase:** E10  
**Status:** ⚠️ PARTIAL PASS — Spike evaluation complete; APK build blocked (no connected device/emulator; Android SDK not configured on this machine)  
**Date:** 2026-10-09

---

## Findings

### Existing Project Configuration

| Item | Finding |
|------|---------|
| Project type | `"type": "module"` (ESM), Vite + React |
| Bundler | Vite 5.x |
| Capacitor installed | ❌ Not installed |
| `android/` directory | ❌ Does not exist |
| 3D models | GLB files in `public/models/` — must NOT be altered |
| WebGL dependency | Three.js — must be verified in Android WebView |
| Microphone/camera | Used by MediaPipe gesture tracking and STT |
| TTS audio | Web Speech API + Sarvam cloud TTS |
| Service Worker | Not installed |

---

## Compatibility Pre-Check

### WebGL / Three.js in Android WebView
- Android WebView on API ≥ 24 supports WebGL 1.0 via Chromium engine.
- Three.js has known support back to Android 7+ (API 24).
- **Blocking risk**: large GLB models may OOM on low-RAM devices (< 2GB).
- Mitigation: E08 large-asset consent gate already prevents auto-loading of GLBs.

### MediaPipe Gesture Tracking
- `@mediapipe/tasks-vision` requires WASM + SharedArrayBuffer.
- Android WebView may require `Cross-Origin-Opener-Policy: same-origin` headers.
- **Action needed**: Add COOP/COEP headers in proxy-server if Capacitor build is pursued.

### Microphone / Camera Permissions
- Capacitor's Camera and Microphone plugins handle runtime permission prompts on Android.
- Graceful fallback already in place: `sttSupported` flag in `src/lib/stt.js`.

### Asset Paths
- Vite builds to `dist/` with root-relative paths (`/assets/...`).
- Capacitor copies `dist/` to `android/app/src/main/assets/public/`.
- Path resolution requires `capacitor.config.json` `webDir: "dist"` setting.

### Service Worker
- No service worker currently installed.
- Capacitor Android does not require a service worker for offline shell startup;
  it serves the bundled `dist/` directly from assets.

### Routing
- App uses Vite SPA routing (no hash-based routing detected).
- Capacitor requires either hash routing (`/#/...`) or configuring `historyMode` in capacitor config.

---

## Spike Steps (NOT RUN — no device/emulator available)

The following steps were identified but **could not be executed** because:
1. No Android emulator or connected Android device is available on this machine.
2. Android SDK (ANDROID_HOME) is not configured in this environment.
3. Java/Gradle build toolchain for Capacitor APK generation is not available.

Steps that would be executed given the above prerequisites:

```bash
# Step 1: Install Capacitor
npm install @capacitor/core @capacitor/cli @capacitor/android

# Step 2: Initialize Capacitor
npx cap init "Vidhyadhirsti" "com.vidhyadhirsti" --web-dir dist

# Step 3: Add Android platform
npx cap add android

# Step 4: Build web bundle
npm run build

# Step 5: Copy web to Android assets
npx cap copy android

# Step 6: Build debug APK (no release signing needed for spike)
cd android && ./gradlew assembleDebug

# Step 7: Install to connected device/emulator
adb install app/build/outputs/apk/debug/app-debug.apk
```

---

## Compatibility Test Results

| Test | Result |
|------|--------|
| Capacitor version compatibility with Vite | NOT RUN |
| App boot from bundled assets offline | NOT RUN |
| WebGL / Three.js in Android WebView | NOT RUN |
| Microphone permission flow | NOT RUN |
| TTS audio playback (Web Speech API on Android) | NOT RUN |
| Local state (localStorage / IndexedDB) | NOT RUN |
| App restart + offline shell startup | NOT RUN |
| Permission denied graceful fallback | Partially verified (sttSupported flag exists) |

All device/emulator tests are marked **NOT RUN** per spec — no device available.

---

## Minimum Requirements Identified

If Capacitor Android packaging is pursued in a later phase:

| Requirement | Minimum |
|-------------|---------|
| Android API level | 24 (Android 7.0) |
| RAM | 2GB recommended (GLB loading) |
| WebGL | WebGL 1.0 (Chromium WebView) |
| Network for cloud TTS/STT | Offline fallback via device TTS |
| COOP/COEP headers | Required for MediaPipe WASM |

---

## Known Limitations

- No APK has been built or tested in this phase.
- Cannot claim Android compatibility without actual device testing.
- Capacitor package is **not installed** in this repo; no android/ project directory was created.
- If E11 offline pack testing requires Android, it will also be marked NOT RUN unless device access is provided.

---

## Next Phase

**E11 — One Complete Offline Curriculum Pack & Local Adaptive Loop**
