# Antigravity Phase-Wise Prompts — Vidhyadhirsti Accessibility, Sarvam Voice AI & Offline Extension

**Companion specification:** `Vidhyadhirsti_Accessibility_Voice_Offline_Extension_Spec.md`  
**Programme:** E00 → E14. Run strictly in order.  
**Execution mode:** One phase per Antigravity task. Do not paste all phases into a single run.

> **Required owner-facing instruction:** “If any API keys are needed, ask me directly. Be truthful and no sugarcoating.”

---

# MASTER EXECUTION RULES — APPLY TO EVERY PHASE

Paste the relevant phase prompt below only after placing the companion continuation specification in the repository root.

You are modifying an existing, working Vidhyadhirsti 3D project. The extension must improve accessibility, voice interaction, low-data delivery and offline availability without rebuilding the current application from scratch.

## Non-negotiable preservation rules

1. Read `Vidhyadhirsti_Accessibility_Voice_Offline_Extension_Spec.md` fully enough to follow its contracts and acceptance gates.
2. Also read `Vidhyadhirsti_HR26_AI01_Integrated_Master_Build_Spec.md`, the original `README.md`, `docs/antigravity/FINAL_PS1_AUDIT.md`, `docs/antigravity/FINAL_GOLD_READINESS_REVIEW.md`, `docs/antigravity/PHASE_LOG.md`, and prior phase reports if present. Use actual filenames if the repository differs; report absent files rather than pretending they exist.
3. Preserve the completed PS-1 learner intelligence and existing gold demo pipeline. This extension is additive.
4. **Do not redesign, replace, or broadly restyle the existing frontend.** Minimal additive controls needed for accessibility and new capabilities are allowed; use current patterns and keep unrelated layout untouched.
5. **Do not modify or replace any existing 3D models, GLB/GLTF files, textures, character animations, classroom scene, or existing 3D assets.** At each phase verify the Git diff has no unintended changes to these files.
6. Preserve existing route/schema compatibility and current Orpheus/browser TTS fallback. Do not remove a fallback until it has been tested and deliberately approved.
7. Do not add another general-purpose LLM/agent without a concrete role. Agnes remains the PS-1 reasoning/tool-selection layer. Sarvam supplies speech recognition and natural speech synthesis.
8. **Captions come from the lesson's actual source text/events, not from re-transcribing Vidhyadhirsti's own generated narration.** Sarvam STT is for incoming user audio/voice commands and may internally return recognized text to the agent.
9. Never expose Sarvam/Agnes keys in browser code, client bundle, `VITE_*` variables, local storage, logs, or checked-in files.
10. If a key, account entitlement, app signing credential, physical device, or required API access is missing, state the exact blocker and ask the owner directly. Do all key-independent work. Never fake a live success, fabricate a test result or quietly replace Sarvam with another provider.
11. Keep feature claims honest. Do not claim complete offline Agnes reasoning, background always-listening, universal Android compatibility, best voice, or full accessibility unless tested and evidenced.
12. Do not proceed to the next phase if this phase fails its gate. Fix the phase or mark `BLOCKED` and ask for help; never bury failures in the report.

## Mandatory close-out for every phase

Before reporting completion:

- Run the tests relevant to changed code.
- Run the appropriate build/lint/type-check commands discovered from `package.json` and nested packages.
- Run regression tests for core classroom/gold demo functionality.
- Inspect `git diff --check` and the full diff.
- Confirm that no secrets were added and no 3D model/assets were altered.
- Add `docs/antigravity/EXTENSION_PHASE_LOG.md` (append-only) and a detailed report `docs/antigravity/extension/E##_<short-name>.md`.
- Report files changed, commands run, exact test counts, results, manual checks, missing API-key-dependent tests, known limitations, and gate status: `PASS`, `PASS WITH BLOCKERS`, or `FAIL`.
- The report must name the next allowed phase. A phase can proceed only after `PASS`; a documented external-key blocker may be `PASS WITH BLOCKERS` only when every key-independent test passes and the owner explicitly accepts the blocked live test.

Never write “tested” when only code inspection occurred. Use `NOT RUN` for checks that were not executed.

---

# E00 — Read-Only Audit, Baseline Tests & Protection Snapshot

## Prompt to Antigravity

Read the continuation spec and all relevant existing project docs. This phase is read-only except for its report files. Do not implement any feature yet.

1. Inspect the current branch, working tree, package scripts, `src/`, `frontend/`, `proxy-server/`, `orpheus-server/`, `public/`, assets, `.env.example`, deployment config and all `tools/test_*.cjs` tests.
2. Verify the report that the original 30 phases passed by actually running the available baseline suite now. Identify commands from the repository; do not assume they are unchanged.
3. Record current build output, existing test suite names/counts, existing provider integrations, current lesson schema and the existing TTS/provider fallback path.
4. Trace current line speech/caption possibilities through lesson data, TTS code, `useLessonEngine.js`, `useLessonStore.js`, dashboard and HUD without modifying them.
5. Inventory current environment variable names only; never print secret values. Confirm `.env` files are ignored by Git.
6. Record current 3D protected paths and hashes/working-tree status for `public/models/`, `.glb`, `.gltf`, textures and scene assets. Do not alter them.
7. Inspect the current mobile packaging, caching and service-worker status; report facts only.
8. Create `docs/antigravity/extension/E00_baseline_audit.md` and initialise `docs/antigravity/EXTENSION_PHASE_LOG.md`.

## Required tests and gate

- Run the current project build.
- Run all available `tools/test_*.cjs` suites (or document precisely why any cannot run).
- Run `git diff --check`.
- There must be no code changes in this phase.
- **PASS only if** the baseline is recorded truthfully and protected paths are identified. Existing failing tests must be reported, not silently fixed in this read-only phase.

Next phase only: E01.

---

# E01 — Extension Contracts, Configuration & Provider Interfaces

## Prompt to Antigravity

Implement only the integration contracts needed for the extension. Do not integrate live provider calls yet.

1. Define typed schemas/interfaces for `SpeechSynthesisRequest`, `SpeechSynthesisResult`, `RecognitionSession`, `RecognitionEvent`, `VoiceIntent`, `VoiceToolRequest`, `VoiceToolResult`, `CaptionEvent`, `OfflinePackManifest`, `OfflineEvidenceEvent`, and `SyncResult`, adapting names to the project's existing style.
2. Define a narrow server-only speech provider interface for synthesis, recognition-session open/close, capability discovery and health status. Sarvam must be a provider adapter, not imported directly by presentation components.
3. Define a strict allowlist for voice tools and tool argument schemas. Initial tool names must be limited to those in the continuation spec; do not enable arbitrary function names or code execution.
4. Define `VOICE_*`, `SARVAM_*` and optional pack/storage config names in `.env.example`, containing placeholders only. Do not request/print a key until a live provider phase needs it.
5. Add validation for language codes, persona IDs, supported pace range and maximum text/audio sizes based on the current official Sarvam contract. Keep version-specific values configurable and covered by tests.
6. Reuse current route/state conventions. Do not create duplicate API namespaces if an existing one can be extended safely.
7. Keep all contracts backward-compatible with current lesson generation, lesson schema, lesson engine and fallback TTS.

## Required tests and gate

- Unit tests for valid/invalid requests and unknown tool names.
- Tests that no client-facing contract contains secrets.
- Current build and existing core regression tests.
- Confirm no protected 3D assets change and no unrelated UI redesign occurs.
- PASS only when types/schemas are validated and no live provider is falsely claimed to be integrated.

Next phase only: E02.

---

# E02 — Sarvam Bulbul TTS Adapter & Voice Audition Harness

## Prompt to Antigravity

Integrate online text-to-speech through Sarvam Bulbul v4 Flash using the current official Sarvam API documentation. Do not guess endpoint fields, model IDs or persona IDs. Verify current docs before writing the adapter.

1. Implement the Sarvam provider on the server/backend only. Keep the API key server-side.
2. Use the project's existing TTS interface and route where possible. Do not have React components call Sarvam directly.
3. Preserve current Orpheus and browser speech fallback behavior. Make provider selection explicit and observable without revealing secrets.
4. Split long narration into bounded sentence/short-chunk requests within current provider limits. Preserve order, error propagation and caption chunk identifiers.
5. Add bounded timeout/retry/backoff for transient errors only; do not loop indefinitely or retry authentication/invalid request errors blindly.
6. Add safe caching by normalized text, language, model/version, valid speaker/persona and pace. Do not share/cache user-identifying text across learners. Avoid logging speech text by default.
7. Add a small voice-audition utility or documented local script using the same educational samples for English, Kannada and Hindi if those language variants are in the release scope. Check the live catalog before choosing personas. If `aparna_en_edtech` is not a current valid persona, do not use it.
8. Candidate pace values can start near 0.8–0.9 for instructional speech, but do not call this optimal until evaluated. Keep pace user-configurable within provider-supported bounds.
9. If `SARVAM_API_KEY`/subscription key is missing, finish mocks/unit tests, then ask the owner directly for access. Never fake the live request.

## Required tests and gate

- Adapter unit tests with mocked HTTP responses: success, invalid speaker/language, 400, 401/403, 429, 5xx, timeout, malformed response, invalid/empty audio.
- Validate returned audio is non-empty and decodable/playable using available tooling.
- If key is provided: one real short test in each target language; capture only sanitized latency/status/audio metadata.
- Test Orpheus/browser fallback when Sarvam fails.
- Core classroom lesson still advances after speech provider failure.
- Build, existing regression tests, `git diff --check`, protected asset diff check.
- PASS only if a live call succeeded or the report accurately marks it blocked by a missing key with no false success claim.

Next phase only: E03.

---

# E03 — Source-Text-Driven Captions & Hearing-Access Mode

## Prompt to Antigravity

Implement captions from the actual lesson/utterance text, not from speech-to-text recognition of Vidhyadhirsti's own narration. Preserve the existing frontend design and 3D models; add only the smallest overlay/control required.

1. Trace the current lesson sentence/line events, TTS playback queue and speaker identity. Extend the existing event path instead of creating a second lesson timeline.
2. Emit caption start/end or current-chunk events carrying a stable utterance ID, exact source text, speaker, language and time/order metadata.
3. Cover all scripted speaker lines: teacher, classmates, quiz prompts/feedback, doubt answer, recap, goodbye, voice confirmation and meaningful sound cues.
4. Add caption preferences for on/off, readable font size, high contrast/background and placement using the existing design system. Persist only user preference, not unnecessary child behavior.
5. Ensure the captions do not cover active MCQ options or important board content. Make visual alerts available for breaks/status/errors rather than audio-only signals.
6. For text returned by a live doubt service or Agnes voice response, use the exact validated spoken-text payload that is sent to TTS.
7. Do not use captions as an excuse to transcribe or store generated audio. Captions are source text with playback timing events.
8. Add a transcript/history if it fits the existing HUD; keep it accessible without replacing active captions.

## Required tests and gate

- Automated fixture test verifying each scripted spoken text event produces exactly matching caption text.
- Test speaker labels, punctuation, long text/chunk handling, rapid consecutive speakers and interruption/resume.
- Manual check for intro → teaching → peer question → doubt → recap → quiz → break → resume.
- Caption layout check at narrow viewport and large font size.
- Existing speech/whiteboard-sync/quiz/gold-demo tests and production build.
- PASS only when captions are tied to text events and not generated by ASR of the lesson audio.

Next phase only: E04.

---

# E04 — Sarvam Saaras Speech Input & Secure Recognition Relay

## Prompt to Antigravity

Implement Sarvam speech input for student voice commands. Use the current officially documented Sarvam realtime STT/WebSocket API; re-check the current supported Saaras realtime model, protocol, codecs, VAD and language-code list before coding.

1. Start with a reliable push-to-talk/short-command path. Add streaming partial updates only through a secure backend relay after the simpler path is tested.
2. The browser/app captures microphone audio only after permission and user interaction. Display a clear state indicator and cancellation control.
3. Keep the Sarvam key on the backend. If the realtime API is used, proxy/relay the stream through the backend; do not send the secret to the browser.
4. Use partial recognition only to update a `Listening` UI. Never execute application tools using partial/unstable text.
5. Only finalized recognized text is sent to the intent resolver. For a consequential/ambiguous action, require explicit confirmation.
6. Pass selected language hints and curriculum terms/keyterms only when supported by the current model/endpoint.
7. Handle denied permissions, empty speech, noisy input, connection loss, unsupported language and API limits. Offer retry, text input or accessible native controls.
8. Keep raw audio ephemeral; do not persist raw audio or full speech transcript by default.
9. If live credentials are absent, ask the owner exactly for the required Sarvam API access after key-independent code/tests are complete.

## Required tests and gate

- Unit tests for audio/session lifecycle, permission denied, cancellation, disconnect, partial/final event ordering, repeated final event and timeout.
- Verify partial events never trigger a tool.
- If key/device available: live English and one target Indic language utterance; test noisy-environment recovery.
- Check browser/device resource cleanup after the recognizer is closed.
- Build and existing core/gold-demo regression tests.
- PASS only if secrets remain server-side and recognition events cannot mutate app state directly.

Next phase only: E05.

---

# E05 — Agnes Voice Setup Agent & Validated Tool Execution

## Prompt to Antigravity

Build the real voice setup agent. Agnes is the reasoning and tool-selection layer; Sarvam provides speech input and natural speech output. Do not build a generic chatbot and do not allow the model to execute arbitrary code.

1. Implement the explicit agent states: `IDLE`, `LISTENING`, `RECOGNIZING`, `RESOLVING_INTENT`, `NEEDS_CLARIFICATION`, `CONFIRMING`, `EXECUTING_TOOL`, `SPEAKING_CONFIRMATION`, `ACTION_FAILED`, `OFFLINE`, `CANCELLED`.
2. Add/use the constrained tool allowlist from E01: setup options, class/subject/topic/language/teacher/mode/voice preferences, current setup, confirm/start, pause/resume/repeat/explain simply/describe board/current lesson status/quiz reading and option selection when safe.
3. Feed Agnes only minimum context: allowed choices, current config, known user preferences, required fields and tool descriptions. Do not include secrets or unrelated child records.
4. Parse tool calls into strict structured JSON and validate all fields server-side. Reject unknown tool names, invalid enum values, out-of-curriculum topics and malformed JSON. Use deterministic application methods for actual state changes.
5. Maintain a setup-slot record (class, subject, topic, language, teacher profile, learning mode, voice preference). Ask concise follow-ups for missing fields; confirm all selections before starting a lesson.
6. Add idempotency/request IDs so duplicate recognition/agent retries cannot start two lessons or mutate the path twice.
7. Acknowledge only after the tool result confirms success. When action fails, speak a truthful error and preserve the last valid state.
8. Keep existing dashboard controls fully functional. Voice and touch must reach the same existing app actions/state rather than parallel divergent state stores.
9. Enforce existing child-safe response rules, allowed-topic policy and confirmation rules. User speech cannot override system safety or add arbitrary tools.
10. Use Sarvam Bulbul for spoken confirmations and show matching caption text.

## Required tests and gate

- Tests for each allowed tool's happy path and invalid arguments.
- Test partial setup, ambiguity, cancellation, repeated commands, unsupported topic, invalid teacher/mode, tool timeout, Agnes malformed output and action failure.
- Integration test voice-selected setup equals manually selected setup state.
- Confirm no `confirm_and_start` action fires before required fields and confirmation are satisfied.
- Current lesson-generation, TTS, doubt, quiz, learner-model, prediction and gold-demo suites plus build.
- Live Agnes/Sarvam tests only with valid credentials; ask owner if missing.
- PASS only when a real deterministic tool action occurs and every success confirmation follows actual success.

Next phase only: E06.

---

# E06 — Voice-First Lesson, Quiz & Board Descriptions

## Prompt to Antigravity

Extend voice navigation beyond initial setup so blind/low-vision students can complete one supported lesson without relying on visual interpretation. Do not alter 3D assets/models.

1. Add safe voice actions for pause, resume, repeat, slower/faster within limits, explain more simply, describe board/diagram, read quiz question/options and select an option.
2. Read each quiz option with a stable accessible identifier (A/B/C/D or 1/2/3/4), then accept a recognized option only if it unambiguously matches. If ambiguous, repeat choices and ask again.
3. For board/diagram description, use structured lesson data (`boardPoints`, `visual.kind/items/caption`, `boardSteps`) as the source. Do not invent a visual description from an absent image or use a model to claim it saw visual data it did not receive.
4. If reliable descriptive data is unavailable, say that the description is unavailable and provide a teacher-authored/approved description entry path; don't silently skip the concept.
5. Announce quiz outcomes, evidence/mastery changes, predicted risk and adaptive path changes in clear short language. Preserve the accessible text equivalent.
6. Ensure voice actions follow the current lesson state machine: no unsafe skipping of prerequisite/mandatory material, no overlapping TTS requests, no state mutation after lesson teardown.
7. Include non-voice accessible alternatives for every new voice function.

## Required tests and gate

- A deterministic seeded lesson can be completed through voice-first controls using mock recognition plus mocked/provider test speech.
- Test quiz choices, ambiguity, repeat, pause/resume and board description for each visual type supported.
- Test interrupted/restarted speech with caption alignment and current lesson line intact.
- Confirm all path/evidence changes use the existing PS-1 engines and are persisted through their established APIs.
- Existing gold demo and build pass.
- PASS only after a complete voice-first test flow is demonstrated and limitations are documented.

Next phase only: E07.

---

# E07 — Additive Accessibility & Screen-Reader/Keyboard QA

## Prompt to Antigravity

Audit the new extension controls for accessibility and improve only what is needed. Do not redesign the old frontend or change 3D models.

1. Ensure semantic controls, accessible names, keyboard operation, focus visibility/order, status announcements and errors for Talk, caption settings, language/voice settings, data saver/download status and online/offline capability.
2. Keep visible controls discoverable to mouse, touch, keyboard and screen reader. Gesture control is optional; never require gesture recognition.
3. Ensure caption font/background/placement settings work on narrow screens and do not obscure critical controls.
4. Ensure speech/listening/mute/offline states are conveyed visually and through appropriate accessible status announcements.
5. Use correct headings, labels and button semantics; avoid nested interactive elements and focus traps.
6. Do not claim full deafblind accessibility. Add a known-limits note for unsupported Braille/tactile workflows.
7. Run automated accessibility tooling if already installed; manual screen-reader review is still required.

## Required tests and gate

- Keyboard-only test of each new control.
- Automated accessibility scan against changed UI.
- Manual screen reader test on a supported desktop browser and Android TalkBack when device available.
- Caption contrast/text-size review and narrow viewport check.
- Existing core tests and build pass.
- Report any checks not possible in this environment as `NOT RUN`, not PASS.

Next phase only: E08.

---

# E08 — Low-Data Web Mode, Content Caching & Pack Manifest

## Prompt to Antigravity

Implement low-data web behavior and define a versioned curriculum pack without changing the existing overall frontend design.

1. Audit existing caching/PWA/service-worker configuration. Extend it rather than installing a duplicate caching stack.
2. Add a minimal data-saver control/state. Defer optional large visual/solar/VR assets when possible; never block core text/quizzes/lesson content on optional 3D effects.
3. Implement a versioned content-pack manifest schema with pack ID, version, language, class/subject, lesson JSON, concept graph snapshot, trusted source snapshot/approval metadata, quiz, source-text captions, audio references, asset hashes, total size, compatibility version and creation timestamp.
4. Validate manifests and hashes before installing/loading content. Reject corrupt, incompatible or untrusted packs clearly.
5. Cache stable lesson assets and audio safely; ensure personalized text/audio doesn't leak across learner sessions via a shared cache key.
6. Provide pack size and current cache/download status. Avoid auto-downloading large content without user consent.
7. Use browser connection hints only as advisory; user can always override data-saver mode.
8. Keep offline claims limited until E11 airplane-mode tests pass.

## Required tests and gate

- Unit tests for manifest validation, pack version compatibility, content hash mismatch and cache key isolation.
- Verify data saver defers configured optional assets but still delivers core text/quiz content.
- Network throttling test if available; inspect requests for duplicate downloads.
- Current application build and core/gold-demo tests pass.
- Confirm no unintended model/asset diff.

Next phase only: E09.

---

# E09 — Local Persistence, Offline Evidence Queue & Sync Contract

## Prompt to Antigravity

Implement local data persistence and synchronization primitives required for offline learning. First inspect the persistence completed in the PS-1 build. Reuse the existing Supabase/server schema and do not create competing learner records.

1. Define a repository abstraction for local profile/preferences, approved content packs, evidence events, learner mastery/path snapshot and sync queue.
2. For web, use the project's established durable client storage (typically IndexedDB if appropriate). For Android, choose SQLite only if the selected Capacitor setup can support it reliably. Avoid parallel storage for identical data.
3. Give every offline evidence event a stable client-generated event ID, learner ID pseudonymous reference, concept ID, evidence type/value, timestamp, schema version and pack/source version. Never store raw voice audio by default.
4. Use an append-only event queue where feasible; deduplicate server ingestion by event ID.
5. Specify sync rules for connectivity loss, retries, partial errors, conflicting educator path/source updates and schema version changes.
6. Local evidence aggregation, mastery updates, predictor and path planner must reuse the completed PS-1 deterministic rules, not a second divergent implementation.
7. Show minimal sync status using additive UI. Offline learning must not block on cloud sync.
8. Do not claim sync success until backend acknowledgement is received. Preserve pending events after failures.

## Required tests and gate

- Local persist/reload tests, duplicate event tests, offline queue tests and sync retry tests.
- Conflict test: offline learner path vs newer educator path is surfaced/merged using documented rules, not silently overwritten.
- Test that local progress survives app/browser restart.
- Current PS-1 acceptance/gold demo tests and build pass.
- No secrets/raw voice recording added to storage/logs.

Next phase only: E10.

---

# E10 — Capacitor Android Packaging Spike & Device Compatibility Report

## Prompt to Antigravity

Investigate and implement a minimal Android packaging spike for the existing Vite/React application using Capacitor only if compatible. Do not rewrite the frontend into a separate native application and do not alter the 3D models.

1. Check WebGL/Three.js, camera/microphone permissions, TTS audio playback, local persistence, asset paths, service worker and current routing assumptions inside Android WebView.
2. Add Capacitor configuration and Android project only as needed. Keep changes isolated and documented.
3. Build a debug APK first; release signing is not needed for the spike. If a release keystore is required for a release build, ask the project owner at that phase only.
4. Add correct runtime permission explanations and graceful behavior when microphone/camera permissions are denied.
5. Confirm the app can start offline from bundled assets without trying to fetch the web application shell.
6. Document minimum tested Android version/device and known limitations. Do not claim universal support.
7. Test the 3D experience only as far as the device supports; if low-end hardware struggles, provide a graceful 2D/audio/low-graphics path rather than editing the assets.

## Required tests and gate

- Capacitor/Android build succeeds or exact toolchain/device blocker is documented.
- Install and launch on at least one actual Android device/emulator when available.
- Verify app boot, microphone permission flow, sound playback, local state and WebGL support.
- Test app restart and offline shell startup.
- Existing web build and gold-demo tests pass.
- If no device/emulator is available, report device checks as `NOT RUN` and do not claim device compatibility.

Next phase only: E11.

---

# E11 — One Complete Offline Curriculum Pack & Local Adaptive Loop

## Prompt to Antigravity

Implement one bounded, complete offline learning scenario. Do not claim that Agnes, Sarvam cloud TTS/STT, or online source resolution runs while disconnected.

1. Choose one existing curriculum scenario with educator-approved source content and a complete prerequisite graph. Reuse existing PS-1 gold demo content where appropriate; do not create contradictory duplicate curriculum logic.
2. Build a versioned pack containing lesson text/JSON, quiz items, caption text, structured board/visual descriptions, concept graph, approved source snapshot/provenance and any audio bundled for the lesson.
3. Implement local pack selection, validation, install/remove, size/status display and restart persistence.
4. The student must complete the lesson in airplane mode, using bundled/preloaded narration or a device TTS voice verified to function offline. Provide an accessible manual control path if local STT is not available yet.
5. Quiz evidence must update local mastery and trigger the actual deterministic future-risk calculation and adaptive path planner from the PS-1 build. Insert an intervention/checkpoint into the path; do not render a static fake recommendation.
6. Queue evidence changes for later sync. When connected, sync with deduplication and visibly confirm server acknowledgement.
7. Label any unavailable capability honestly, including fresh Agnes reasoning, online Sarvam STT/TTS if connectivity is off, new source ingestion and cloud conflict resolution.
8. Keep the original 3D frontend/3D models intact; pack install must not overwrite bundled model assets.

## Required tests and gate

- Real airplane-mode end-to-end run: launch → choose pack → caption/audio lesson → quiz → mastery update → path replan → app restart → evidence still present.
- Verify no external network call is required for the offline scenario after pack installation.
- Corrupt/mismatched pack test must fail safely.
- Reconnect and verify idempotent sync and truthful status.
- Run core PS-1 gold demo plus build.
- PASS only if offline behavior is tested on an actual device/emulator with network disabled. Otherwise mark as incomplete and document the missing hardware.

Next phase only: E12.

---

# E12 — Optional Local Wake Word & Offline STT Evaluation

## Prompt to Antigravity

This phase is conditional. Begin with a short feasibility/evaluation report and implement only if the chosen local engine, language packs, licences, size and target hardware are acceptable. Do not delay the existing push-to-talk implementation.

1. Evaluate local wake-word/keyword spotting and offline ASR options (for example sherpa-onnx or Vosk) against official project requirements and licence/model restrictions.
2. Measure APK/model size, RAM, CPU/battery impact, false activations, missed activations, language accuracy, noisy-room behavior and first-result latency on target hardware.
3. For wake word, require explicit opt-in, a visible microphone state, local detection and immediate off control. Do not upload always-on microphone audio.
4. Restrict background/foreground behavior to what Android platform rules and actual app configuration permit. Prefer app-active/foreground operation; do not invent an exception to OS restrictions.
5. Start by enabling offline speech commands only for a limited tested language/command set. Unknown utterances should fail safely and ask the learner to use a supported control.
6. Offline agent mode uses a small deterministic command router and known local actions. Do not label it an offline Agnes agent.
7. Keep Sarvam cloud STT as the online route and local ASR as an explicit offline alternative. Never silently switch from offline to cloud.

## Required tests and gate

- Unit tests for wake-word state/opt-in/mute and offline command allowlist.
- Device measurements with documented model version, language pack, device and test samples.
- Test false activation and no unintended tool/action on uncertain recognition.
- Test microphone state survives route changes correctly and recording stops when expected.
- If measured quality/resources are inadequate, do not ship wake word. Mark it `NOT RECOMMENDED FOR THIS RELEASE` and keep push-to-talk.
- Core regression tests and build pass.

Next phase only: E13.

---

# E13 — Existing VR Compatibility, Low-Data Performance & Regression

## Prompt to Antigravity

This phase validates existing VR/3D behavior alongside the extension. Do not add or replace any 3D models and do not redesign the classroom.

1. Run the current standard classroom path and the existing `?vr=true`/phone-client path if supported by the actual code.
2. Check that added caption overlays, microphone status, speech controls and accessibility settings do not block camera/gesture/VR interaction.
3. Check the app still exits VR and returns to normal mode, handles permission denied and device orientation unsupported states, and does not leave audio/microphone sessions running accidentally.
4. Verify data saver does not unload or break essential classroom components; optional visual assets may be deferred but core lesson content must remain accessible.
5. Measure load size/startup and frame behavior on one available representative desktop and one mobile/Android target if available.
6. Do not modernize the VR architecture as part of this phase unless a reproducible blocker exists. Report any WebXR/custom stereo distinction truthfully.

## Required tests and gate

- Existing VR/3D smoke test/manual walkthrough.
- Captions remain readable in standard mode and do not obstruct essential controls.
- Microphone closes on exit/pause according to documented behavior.
- Data saver/core lesson test, production build, all PS-1 acceptance/gold demo tests.
- Verify no protected model asset changed.
- Missing hardware means `NOT RUN`, not PASS.

Next phase only: E14.

---

# E14 — Full End-to-End Acceptance, Security & Final Extension Audit

## Prompt to Antigravity

Perform a hostile final audit of the complete extension. Do not add new features in this phase until defects are enumerated. Use evidence from actual code and test outputs, not README claims alone.

### Audit A — PS-1 regression

- Verify learner memory/evidence, concept graph, future-risk prediction, path mutation, source trust/conflict resolution, educator override and gold demo remain working.
- Ensure the extension does not fork or bypass the PS-1 intelligence engine.

### Audit B — Sarvam voice

- Confirm Sarvam TTS integration, validated persona/language/pace, fallback behavior, key security and live-provider test evidence.
- Confirm Saaras STT runs through the secure backend; partial events cannot invoke actions; final intent is schema-validated.
- Confirm the agent uses Agnes for reasoning and calls only the tool allowlist.
- If API keys are missing, list exact tests blocked and request the required key. Do not mark live functionality PASS.

### Audit C — accessibility

- Captions match source text across all supported lesson speakers.
- Voice-first tested scenario permits navigation, quiz completion and learning-feedback access without relying on vision.
- Screen reader/keyboard access works for all newly added controls.
- Visual descriptions come from structured data/approved content; unknown images are not hallucinated.
- Document known deafblind and other unimplemented accommodation boundaries.

### Audit D — offline Android

- Verify pack validation, airplane-mode lesson, local evidence/path replan, restart persistence, offline status and deduplicated sync.
- Clearly distinguish offline deterministic adaptation from cloud Agnes reasoning.
- Provide actual device/build evidence; label unavailable checks `NOT RUN`.

### Audit E — preservation and security

- Run current test suites, all extension tests, production builds and `git diff --check`.
- Scan frontend bundles for key-like strings and confirm keys are not bundled.
- Review logs/storage for child audio/transcript leakage.
- Inspect `git diff --name-only`; no unrelated UI redesign and no model/texture/scene asset changes.
- Confirm existing Orpheus/browser fallback and standard classroom path remain operational.

### Final outputs

Create:

- `docs/antigravity/extension/FINAL_EXTENSION_AUDIT.md`
- append final record to `docs/antigravity/EXTENSION_PHASE_LOG.md`
- an acceptance matrix with each item `PASS`, `FAIL`, `BLOCKED`, or `NOT RUN`;
- exact test counts and commands;
- list of known limitations and next actions;
- concise release recommendation: `READY FOR LIMITED DEMO`, `READY FOR PILOT`, or `NOT READY`.

Do not write “Gold ready” only because a build succeeds. Every claim must be tied to concrete test evidence.

## Final gate

No further phase follows E14. Report the real status, unresolved issues and the smallest next action. Do not sugarcoat.

---

# Owner API-key message template

Use this exact message when the next phase genuinely needs a key and key-independent work is complete:

> I have completed the key-independent implementation and tests for **[phase/provider]**. The live integration test is blocked because **[exact missing credential/permission]** is not configured. Please provide/configure **[specific key or access]** in **[server-side environment setting/location]**. Do not paste it into source code. Until it is configured, the live API behavior is unverified; I will not mark that test as passed.

---

# Suggested Antigravity operating procedure

1. Add both this phase prompt file and `Vidhyadhirsti_Accessibility_Voice_Offline_Extension_Spec.md` to the project root.
2. Start a new Antigravity task with **E00 only**.
3. Read the phase report and examine the diff before granting the next phase.
4. Paste E01 only after E00 reports `PASS`; continue sequentially.
5. For a `PASS WITH BLOCKERS`, resolve the credential/access blocker or explicitly decide to continue with the live test remaining blocked; do not represent the extension as production-ready.
6. Commit a known-good checkpoint after every passing phase.
7. If any phase proposes broad frontend redesign, 3D model changes, secret exposure, fake offline AI or untested claims, stop the run and direct the agent back to the non-negotiable rules.
