# Vidhyadhirsti — Accessibility, Sarvam Voice AI, Offline Android & Optional VR Extension

**Document type:** Continuation build specification  
**Project:** Vidhyadhirsti / HR26-AI-01  
**Status:** Proposed implementation contract for Antigravity IDE agents  
**Date:** 9 October 2026  
**Primary goal:** Extend the completed Vidhyadhirsti PS-1 system without rebuilding the existing product, changing its established frontend design, or altering existing 3D models/assets.

> **Direct instruction to the coding agent:** “If any API keys are needed, ask me directly. Be truthful and do not sugarcoat.” If a key, account permission, paid plan, device, model download, signing credential, or deployment secret is missing, stop at the relevant gate and ask the project owner plainly. Do not fabricate keys, silently switch providers, pretend a live call succeeded, write secrets to the repository, or mark a feature verified when it could not be tested.

---

## 0. How this document relates to the existing project

This is a **continuation**, not a replacement for the HR26-AI-01 build. Before making changes, read these project files if present:

1. `Vidhyadhirsti_HR26_AI01_Integrated_Master_Build_Spec.md`
2. `Vidhyadhirsti_HR26_AI01_Gold_Target.md`
3. `Vidhyadhirsti_Antigravity_Phasewise_Build_Prompts.md`
4. `README.md`
5. `docs/antigravity/FINAL_PS1_AUDIT.md`
6. `docs/antigravity/FINAL_GOLD_READINESS_REVIEW.md`
7. `docs/antigravity/PHASE_LOG.md`
8. Current `package.json`, Vite configuration, source tree, `proxy-server/`, `orpheus-server/`, `tools/test_*.cjs`, and deployment configuration.

The team reports that the original 30-phase programme is complete, with a gold demo pipeline and test suites. Treat that as **reported status**, not as a substitute for running the current repository tests. Preserve existing passing tests and re-run a baseline before changing code.

### Source-of-truth order

1. The official HR26-AI-01 brief for PS requirements and Agnes model constraints.
2. Current code and actual runtime behavior.
3. The existing Gold Target and Integrated Master Build Spec.
4. This continuation spec for accessibility, Sarvam voice, offline and optional VR scope.
5. Official current provider/platform documentation linked in Section 19.

If two docs conflict, report the conflict and take the least destructive route. Do not replace one architecture wholesale without asking.

---

## 1. Final product agreement

### Product statement

**Vidhyadhirsti is one predictive adaptive learning system with multiple accessible delivery modes.** It must adapt to learner needs and constraints instead of offering separate levels of educational quality based on the student's income or device.

The intelligence core remains shared:

- learner model and persistent progress;
- structured performance evidence;
- concept/prerequisite graph;
- current-gap detection;
- future-gap prediction;
- validated adaptive path replanning;
- source ingestion, claim provenance and conflict/trust resolution;
- educator control and explainability;
- Agnes-based agentic reasoning/tool selection;
- evidence → decision → action → re-observation loop.

The extension adds four delivery capabilities:

1. **Accessible standard web** — existing browser classroom, with additive captions and accessible controls.
2. **Voice-first access** — voice-led setup and lesson navigation; complete audio descriptions of necessary visual content.
3. **Low-data and offline learning** — downloadable lessons/content packs and a future Android APK path that works without continuous internet.
4. **Optional immersive VR** — retain the existing browser-based 3D/VR experience and verify compatibility; do not make VR necessary to learn.

### Non-negotiable preservation requirements

- Do not redesign, replace, or refactor the whole existing frontend.
- Do not change, regenerate, replace, rename, rescale, or re-export existing 3D models, textures, scene assets, or character animations.
- Do not remove current dashboard fields or established interactions.
- Do not rewrite the lesson state machine unless a small, justified integration seam is required.
- Prefer new service modules, provider adapters, hooks, and additive controls.
- Minimal UI additions are permitted where required for accessibility, a talk button, microphone state, caption preferences, download/offline status, and accessible mode selection. Use existing design patterns and do not restyle unrelated screens.
- Preserve the existing AI lesson schema and speech/whiteboard synchronization contract unless a versioned, backward-compatible extension is necessary.
- Keep the existing Orpheus/browser TTS fallback while adding Sarvam. Do not remove fallback before comparative device tests pass.
- Do not alter the completed PS-1 learner intelligence pipeline to implement this extension. Add to it and reuse its APIs/contracts.
- No visual-only or hardcoded mock is allowed to masquerade as a working capability.

---

## 2. Important speech architecture clarification

The requirement is to use **Sarvam AI for real speech processing and natural Indian-language narration**, not to make the student experience depend on a transcript-only chatbot.

However, if the user speaks a command and Agnes is used for reasoning, the system needs a speech-recognition bridge that converts the incoming audio into an intent representation. Sarvam Saaras performs that bridge. This internal recognition result is not the student-facing experience and does not replace natural spoken interaction.

Likewise, **do not transcribe Vidhyadhirsti's own generated narration to create captions**. The app already has the lesson text and each spoken line. Captions must be driven from those source text events, aligned with speech playback. Speech recognition is for the learner's incoming voice; lesson text is the source of truth for captions.

### Agreed provider responsibilities

| Capability | Primary | Responsibility | Fallback / limitation |
|---|---|---|---|
| Reasoning, tool choice, structured decisions | Agnes 3.0 Flash | Interpret recognized intent, choose an allowed tool, interpret source/learner context, propose path or lesson changes | If Agnes is unavailable, do not claim cloud agentic reasoning; allow supported non-AI controls/local learning behavior |
| Student speech input | Sarvam Saaras realtime STT, current supported realtime model | Stream microphone audio and return partial/final recognition results | Push-to-talk + short utterance mode; if provider unavailable, show a clear retry/type/assistive-input option |
| Student narration and spoken response | Sarvam Bulbul v4 Flash TTS | Generate natural speech with language, voice/persona and pace controls | Existing Orpheus/browser TTS online fallback; installed Android TTS or bundled audio offline |
| Lesson captions | Existing lesson JSON/spoken lines | Display the exact text that the teacher/student voice is about to speak or has spoken | Never require ASR of generated lesson audio |
| Wake word | Local wake-word detector, only where explicitly enabled and supported | Detect “Hey Vidhyadhirsti” while the app is active or within a permitted foreground session | Always offer a visible Talk button; no promise of background always-listening on all devices |
| Offline learner adaptation | Existing deterministic learner evidence/predictor/planner, using cached concept data | Update local learner model and replan with locally available graph/content | No new cloud Agnes call offline; no claim that cloud reasoning is functioning disconnected |

**Model identifiers and API request shapes must be confirmed against current official Sarvam and Agnes documentation at implementation time.** Do not hardcode assumptions from blog examples. Prefer a provider adapter so the chosen version can be changed from server configuration.

---

## 3. Scope and release tiers

Do not build every delivery mode at once. Build in the sequence below while preserving a useful demo at every stage.

### Tier A — required first

- Sarvam TTS integrated through the backend; existing TTS remains a fallback.
- Caption system from lesson source text, including speaker labels and key non-speech cues.
- Accessible `Talk to Vidhyadhirsti` push-to-talk setup agent.
- Validated tool calls that really change class, subject, topic, language, teacher profile and learning mode.
- Voice commands for pause/resume/repeat/explain simply/describe the board when supported by the current lesson.
- Accessible controls and screen-reader-safe navigation for the new features.
- Language/voice preferences saved per learner, with consent and user control.
- API key hygiene, error states, observability and test coverage.

### Tier B — required for the inclusion story

- Voice-first classroom path that does not require sight to configure or complete the tested lesson.
- Board/diagram/visual descriptions from structured lesson content; if an image lacks a trustworthy description, say so and provide educator-authored/approved description instead of inventing details.
- Low-data mode: lower-res assets when possible, defer optional visual modules, cache lesson content, avoid repeatedly downloading the same model/media.
- Offline lesson pack format and local progress storage.
- Android packaging spike and a tested APK prototype.
- Offline completion of a bounded, explicitly supported curriculum pack, quiz and deterministic adaptive path update.
- Clear offline/online capability indicators and sync conflict handling.

### Tier C — optional after Tier A/B are stable

- Local wake-word detection and hands-free interaction during a user-enabled active session.
- Offline speech recognition using a verified on-device model for supported languages.
- More downloadable curriculum packs and teacher-managed school distribution.
- Richer VR testing and optional device-specific controls.
- Expanded multilingual voice audition and child/teacher usability evaluations.

**Do not delay basic captions or voice accessibility because wake word, VR, or on-device model work is unfinished.**

---

## 4. Accessibility requirements

Accessibility is a first-class delivery mode, not a new 3D skin. The original classroom still exists; students must not be required to see or hear to access the core tested learning journey.

### 4.1 Captions and hearing-access mode

Implement:

- Captions for all teacher narration, virtual-classmate dialogue, quiz prompts, feedback, doubt answers and confirmations.
- Speaker labels (`Teacher`, `Meera`, `Student`, `Vidhyadhirsti`) and meaningful non-speech cues where relevant.
- Caption timing driven by the lesson speech events and chunk boundaries.
- Adjustable caption size, contrast, background opacity and placement.
- A transcript/lesson-text history that is navigable, but do not make that history the only way to follow the active lesson.
- All important alerts and break transitions communicated visually and not audio-only.
- Keyboard, pointer and supported gesture parity for interactive quiz/control actions.
- Ensure caption overlay does not obscure essential quiz options, emergency/stop controls, or required whiteboard information.

**Source of truth:**

- Existing lesson sentence: use its exact sentence.
- Agent confirmation: caption exactly the confirmation text supplied to TTS.
- Live doubt answer: caption the validated spoken answer text returned by the backend.
- If audio is dynamically changed after generation, update the associated text event; do not let visual text drift from speech.

### 4.2 Blind/low-vision voice-first mode

Implement:

- An accessible mode selector and a reliable `Talk to Vidhyadhirsti` button before optional wake word.
- Correct semantic labels, focus order, visible focus state, accessible errors and no mouse-only action for all added controls.
- Voice confirmation for class, subject, topic, language, teacher and mode before launching a lesson.
- Spoken confirmation when a selection is ambiguous or when the command is only partially understood.
- Quiz question and each answer option read aloud in sequence; allow selection by voice and accessible non-voice controls.
- Announce correctness, mastery update and path change without requiring a visual dashboard.
- Spoken board descriptions sourced from structured text/diagram data.
- Voice commands: repeat, slower/faster within supported bounds, pause, resume, next (only when safe), describe board, explain more simply, and stop.
- Preserve accessible reading order and focus on the existing browser/app shell.
- Do not announce a success until the corresponding action succeeded.

### 4.3 Low-vision and cognitive accessibility

- Adjustable text size and contrast for new controls/captions.
- Plain language, one question at a time, clear confirmation and recovery options.
- Optional reduced-motion behavior for the newly added interface; do not alter the 3D scene globally without testing.
- Do not infer a disability from camera, face detection, gesture history or voice. Accessibility mode is chosen by the learner/educator.

### 4.4 Deafblind support boundary

Captions plus audio do not fully solve deafblind access. Do not advertise complete deafblind accessibility in this extension. Keep controls compatible with assistive technologies and document this as a future co-designed workstream with users and accessibility specialists.

---

## 5. Voice AI product experience

### 5.1 Target setup flow

Example:

1. Student presses `Talk to Vidhyadhirsti` or enables an available wake-word mode.
2. Student: “I want Class 4 Science in Kannada.”
3. Saaras recognizes the utterance.
4. Agnes extracts intent/slots and chooses `set_class`, `set_subject`, and `set_language` tools.
5. Backend validates every argument against current curriculum and allowed options.
6. Application state is updated through existing configuration/state actions.
7. Vidhyadhirsti speaks: “Class 4 Science in Kannada. Which topic would you like to learn?”
8. Repeat until all required fields are valid.
9. Confirm the whole setup; only then call `confirm_and_start`.
10. Existing lesson-generation and lesson-state-machine route starts the lesson.

No model can directly run arbitrary code or mutate the database without a validated tool/API layer.

### 5.2 Allowed tool set

Expose a narrow, typed, schema-validated tool set. Reuse existing equivalent functions where they exist; do not create duplicate state pathways.

- `get_setup_options`
- `set_class`
- `set_subject`
- `set_topic`
- `set_language`
- `set_teacher_profile`
- `set_learning_mode`
- `set_voice_preferences`
- `get_current_setup`
- `confirm_and_start`
- `pause_lesson`
- `resume_lesson`
- `repeat_last_explanation`
- `set_speech_pace`
- `explain_more_simply`
- `describe_whiteboard`
- `read_quiz_question`
- `select_quiz_option`
- `get_current_lesson_status`

Each tool must have:

- JSON Schema or equivalent runtime validation;
- allowlisted enum values where possible;
- current-session authorization;
- idempotency where the same command may be retried;
- structured success/failure response;
- audit log that excludes raw audio by default;
- tests for invalid/ambiguous arguments.

### 5.3 Agent states

Use an explicit state machine, not an unconstrained conversation:

`IDLE → LISTENING → RECOGNIZING → RESOLVING_INTENT → CONFIRMING → EXECUTING_TOOL → SPEAKING_CONFIRMATION → IDLE`

Alternative branches:

- `NEEDS_CLARIFICATION`: ask a simple follow-up.
- `RECOGNITION_FAILED`: offer retry/type/accessible control.
- `ACTION_FAILED`: say the action failed and preserve the last valid state.
- `CANCELLED`: discard pending changes.
- `OFFLINE`: use only supported local intents/actions and explicitly report limitations.

### 5.4 Wake word

Build the push-to-talk version first. Wake-word support is a separate phase and must not be used as a reason to delay accessible voice control.

- Wake-word model must run locally if technically supported.
- It must not upload always-on microphone audio to the cloud.
- Show microphone/listening state and give an immediate mute/disable control.
- Default to off unless the user explicitly enables it.
- Limit the promise to app-active/foreground use unless platform policy and target-device tests establish a safe, compliant implementation.
- Do not use webcam attention detection as a proxy for consent or wake-word activation.
- Measure false activations and missed detections on noisy rooms and Indian-English/Indian-language utterances.

---

## 6. Sarvam provider integration

### 6.1 TTS

Use **Sarvam Bulbul v4 Flash** as the first TTS integration candidate for online interactive narration because the official docs describe it as their low-latency v4 tier for voice agents and interactive workloads. Confirm current availability, voice catalog, request limits and pricing at implementation time.

- Use supported language code, model ID, voice/persona and pace explicitly.
- Start educational speech pace testing around 0.8–0.9 as a candidate, then choose based on learner comprehension and teacher feedback.
- Do not hardcode a persona until the current official voice catalog has been checked. If `aparna_en_edtech` is present in the current catalogue, include it in auditions; otherwise audition valid English education-appropriate personas. Also audition the target Kannada/Hindi voice catalog; do not assume an English persona works for every language.
- Keep each call within documented text limits. Split lesson narration into sentence/short paragraph chunks to preserve responsiveness and caption alignment.
- Cache TTS audio using a safe cache key including normalized text, language, model/version, speaker and relevant settings. Do not cache personalized child-identifying text to shared storage.
- Add timeout, bounded retry with backoff, provider status, metrics and fallback selection.
- Never write audio-provider keys into browser code, local storage, `VITE_*` build variables or logs.

### 6.2 STT / incoming voice

Use Sarvam Saaras realtime streaming for interactive voice input after a short-utterance prototype confirms the end-to-end provider setup. Official docs currently identify the realtime WebSocket endpoint and partial transcript events for voice-agent/live transcription scenarios. Confirm the exact current model ID, endpoint, audio format, VAD parameters and SDK behavior before implementation.

- Audio capture happens in the user app only after user action/permission.
- The browser/app streams audio to the project backend; the backend holds the Sarvam secret and relays audio to Sarvam. Do not expose the API key to the client.
- Use final recognized text for an action unless partial text is specifically needed for a listening indicator. Do not execute irreversible state changes from unstable partial text.
- Use class/topic/teacher names as supported keyterms when the chosen model/API version supports keyterm prompting.
- Handle language selection and code-mixed language honestly. If recognition confidence or final result is unreliable, ask the student to repeat or use a visible accessible alternative.
- Keep microphone chunks and raw audio ephemeral by default; do not persist raw audio unless the user/educator explicitly consents and a documented requirement justifies it.

### 6.3 Agnes remains the decision layer

Sarvam speech services do not replace the PS-1 agent. The architecture is:

`Microphone audio → Saaras STT → recognized intent text → Agnes 3.0 Flash → validated tool call → app state change → Bulbul TTS → source-text caption event`

- Agnes gets only the minimal context needed: setup options, current setup/session state, current path and allowed tools.
- Agent outputs must conform to a strict typed schema. Reject unknown tool names, invalid arguments, out-of-range settings and unsupported combinations.
- Deterministic code executes application changes and decides whether setup is complete.
- Do not add a second general-purpose LLM to perform the same reasoning task without a measured reason.
- If the official competition requirements mandate Agnes as the primary model for the main PS-1 intelligence, keep that integration unchanged.

### 6.4 Provider contract

Create/extend a common server-only speech provider interface where practical:

- `synthesize({ text, language, voiceId, pace, requestId })`
- `openRecognitionStream({ languageHint, keyterms, requestId })`
- `closeRecognitionStream(sessionId)`
- `healthCheck()`
- `capabilities()`

Keep provider-specific request/response parsing inside Sarvam adapter modules. Keep current TTS fallback behavior in the existing speech layer; do not couple React components directly to Sarvam request shapes.

---

## 7. Voice persona and speech-quality selection

Do not choose a voice based on a single demo sentence or personal preference alone.

### Build a small voice audition set

Use 8–12 identical short samples per target language, including:

- friendly greeting and student name;
- fractions/decimals or a scientific term;
- digits, dates and percentages;
- question and answer;
- a longer explanation with punctuation;
- one bilingual/code-mixed example if supported.

For each valid voice/persona, record:

- pronunciation correctness;
- intelligibility on low-quality phone speakers;
- naturalness and warmth;
- age appropriateness (teacher/parent review);
- pace and pause quality;
- performance in classroom background noise;
- synthesis latency/time to first audio;
- cost for the chosen sample set;
- language-specific issues.

Ask at least a few teachers and learners or representative testers to compare blind-coded samples. Do not collect child biometric/audio data unnecessarily. Record consent and guardian/teacher approval as appropriate.

### Suggested default behavior

- Begin English audition with the current official education-appropriate persona candidates.
- Set instructional pace initially around 0.85, then test 0.75, 0.85 and 0.95.
- Use a valid language-specific persona for Kannada/Hindi instead of automatically translating an English speaker identity into a different language.
- Let users change voice and pace.
- Do not claim “best voice” until this evaluation is measured.

---

## 8. Offline learning and Android APK

### 8.1 Product promise

The honest goal is:

> “Vidhyadhirsti can deliver selected, preloaded curriculum packs offline, track learning locally, run deterministic mastery/risk/path updates from cached concept data, and sync progress when connectivity returns. Cloud Agnes reasoning, newly generated online content and fresh cloud source conflict resolution are unavailable while disconnected.”

Do not claim that the full cloud Agnes agent runs offline.

### 8.2 Delivery architecture

First implement a **downloadable curriculum pack** and web caching, then package for Android with Capacitor if the current codebase/build supports it. Do not begin by rewriting the app into a native app.

- Keep the existing Vite/React code and static classroom assets.
- Bundle only assets needed for the core lesson; make optional large modules lazy-loadable where safe.
- Use an explicitly versioned pack format containing lesson JSON, source-approved knowledge snapshots, concept graph, quiz content, caption text, approved descriptions and available audio assets.
- Include a manifest with content version, language, pack size, asset hashes, source snapshot/approval timestamp and compatibility version.
- Verify hashes and manifest schema before installing a pack.
- Make pack download resumable where practical and explain required storage before download.
- Use Capacitor only after checking existing browser assumptions and WebGL behavior on target Android devices.

### 8.3 Local state and offline path

Use the existing data persistence choice where it has already been completed. Do not introduce a parallel database without inspecting the existing implementation.

- Store learner profile, evidence events, current mastery, path version and local session status locally.
- Prefer SQLite for structured durable Android offline data if the project’s established stack supports it reliably; IndexedDB may remain useful on web. Build a small repository interface so browser and native storage use the same domain API.
- Keep event records append-only where appropriate and add stable event IDs for sync deduplication.
- Local risk calculation/path replanning must use the same deterministic rules/thresholds as online mode when possible.
- If a pack lacks required concept prerequisites, source approval or content, block the unsupported offline lesson and explain what is missing.
- Do not synthesize new facts offline from untrusted sources. Use educator-approved local material and safe, bounded rules.

### 8.4 Offline narration and student voice

Offline audio options in order:

1. pre-generated audio packaged/downloaded with the approved lesson pack;
2. installed Android TTS voice confirmed to work offline;
3. optional tested local TTS model in a later phase.

Offline speech input:

- First release may provide touch/keyboard/screen-reader controls without wake word.
- Add on-device ASR only after a model's language support, size, licence, speed and low-end Android performance are verified.
- Never silently fall back to cloud speech while the app says it is offline.
- Make the supported/offline language list visible.

### 8.5 Sync design

- Queue locally created evidence events with client-generated IDs.
- Sync only when online, authenticated/authorized and user/guardian policy allows it.
- Deduplicate server-side by event ID.
- Use an append-only event merge for learning evidence, then deterministically recalculate mastery and path state from events where feasible.
- Detect profile/path/source-version conflicts instead of silently overwriting educator updates.
- Do not sync raw microphone audio by default.
- Display sync status (`Local only`, `Sync pending`, `Synced`, `Sync needs attention`).
- Never block offline learning on successful sync.

### 8.6 Rural/low-connectivity distribution

Support the reality that students may not have internet after installation:

- schools/teachers can download approved content packs once and distribute them through supported local mechanisms;
- bundle a small starter pack only if its size is acceptable and licensing permits;
- document storage requirements and supported Android range;
- test on a low-end Android device, limited memory and slow network;
- no feature should require paid VR hardware or continuous internet for the core offline pack.

---

## 9. Low-data web mode

Implement before or alongside APK packaging:

- `Data Saver` toggle; do not change existing page layouts beyond a minimal toggle/status indicator.
- Respect `navigator.connection` where available, but provide a user override because the API is not available on every browser.
- Defer optional high-resolution/large assets and solar/VR-only assets until requested.
- Reuse browser cache/service worker or current caching layer after checking current framework setup.
- Avoid repeated downloads of unchanged curriculum packs/TTS audio.
- Provide clear estimated pack size before downloads.
- Make model/asset load failures recoverable and retain lesson text/quizzes if 3D assets fail.
- Measure first meaningful lesson display, transfer size and memory/performance on target devices.
- No claim of “works offline” until the app is tested with the network physically disabled after pack setup.

---

## 10. Optional VR enhancement

The existing project documents a `?vr=true` stereo mode and a phone gyro client. Preserve it and test its real device compatibility; do not change the underlying models or scene.

- VR is optional enhancement, never a required accessibility mode.
- Standard 3D mode must remain functional if WebXR/stereo/gyro support is unavailable.
- Do not assume the current custom stereo mode equals compatibility with all headsets or modern WebXR.
- Test on actual target browsers/devices, including device orientation permission and secure-context constraints.
- Add clear enable/exit controls and a way to recover if the view renders incorrectly.
- Provide a non-VR equivalent of all instructional information.
- Check thermal load, frame rate, dizziness/comfort considerations and session duration before promoting.
- Do not spend the first extension sprint on new VR features; first ship accessibility, voice setup and the tested offline pack.

---

## 11. Suggested minimal UI additions

The existing frontend may receive only additive changes needed for access. Inspect current components and use the existing visual language.

Potential additions:

- `Talk to Vidhyadhirsti` / microphone state control;
- clear `Listening`, `Processing`, `Speaking`, `Offline`, `Needs clarification` states;
- caption on/off and text-size/contrast preferences;
- accessible mode selector: Standard / Captions / Voice-first;
- language and voice settings;
- Data Saver / downloadable pack status;
- Offline capability/sync status;
- a compact audio-description action for whiteboard/visual content.

Do not add a large new dashboard, analytics wall or marketing rebrand for this continuation. Keep most behavior in hooks/services and reuse the existing dashboard/HUD patterns.

---

## 12. Suggested integration boundaries and APIs

First inspect the real current code. Adapt paths to match its actual routing and naming; do not blindly duplicate existing endpoints.

### Server-side API candidates

| Endpoint | Purpose | Important constraints |
|---|---|---|
| `POST /api/voice/session` | Start a voice interaction/session | Permission, session ID, selected language, consent/mic status |
| `POST /api/voice/intent` | Resolve a finalized recognized utterance through Agnes | Strict schema and allowlisted tools; may be used only if not streaming the intent directly |
| `WS /api/voice/stream` | Relay realtime audio to Sarvam STT and return partial/final recognition events | Server-side key; bounded buffers; disconnect cleanup; rate limits |
| `POST /api/voice/tts` | Synthesize a short utterance with Sarvam | Server-side key; input size validation; cache and provider fallback |
| `GET /api/voice/capabilities` | Return supported languages, voices and online/offline capabilities | No secrets returned |
| `POST /api/content-packs/manifest` | List/download authorized pack manifests | Version, hash, size, language and approval metadata |
| `POST /api/sync/events` | Sync local learning events | Deduplication, authorization, schema validation |
| `GET /api/sync/status` | Return sync capability/status | No personal data leakage |

If the existing application API architecture calls for different routes, use existing routes and document the mapping. Do not expose Sarvam or Agnes secrets to client code.

### Event contracts

Define typed events for:

- `SpeechStarted`
- `RecognitionPartial` (display only, never execute tool)
- `RecognitionFinal`
- `CaptionStarted`
- `CaptionEnded`
- `ToolRequested`
- `ToolValidated`
- `ToolExecuted`
- `ToolFailed`
- `SpeechSynthesisStarted`
- `SpeechSynthesisEnded`
- `OfflinePackInstalled`
- `EvidenceQueuedForSync`
- `SyncCompleted`

Every event should include a request/session ID and timestamps. Avoid including raw audio or unnecessary child identifiers.

---

## 13. Security, privacy and reliability requirements

- All Sarvam and Agnes credentials stay server-side in environment secrets. Client bundle must contain no keys.
- Add/retain `.env.example` with variable names but no real values.
- Never ask the user to paste a production secret into source code or chat if a secure environment setting is available; explain where to set it.
- If a key is missing, say which provider key is missing and which test was blocked. Ask the project owner directly.
- Do not log full child speech by default. Log request ID, status, latency and sanitized error only.
- Raw microphone audio is not persisted by default.
- Obtain explicit microphone permission; explain why it is used; indicate when listening is active.
- Avoid always-on background listening; require explicit opt-in and platform-compliant foreground behavior.
- Keep child-safe response rules active in every generated voice response, including outside-topic requests.
- Validate lesson content against the trusted source snapshot where applicable.
- Do not let an ASR error or model hallucination silently modify learner setup or learning path; ask for confirmation when the action is ambiguous or material.
- Use bounded timeout/retry/backoff; never create infinite retries or duplicate tool actions.
- TTS fallback must not block lesson progression.
- In offline mode, do not claim a cloud operation succeeded and do not call cloud services silently.
- Provide user-visible errors, retry and alternative inputs.
- Ensure stored offline packs have version/hash validation and safe import boundaries.

---

## 14. Test strategy and mandatory gates

Every phase in the companion phase-prompt file must run tests before moving to the next phase.

### 14.1 Preservation/regression tests

- Existing reported 30-phase/PS-1 tests are re-run from the current checkout.
- Existing `npm run build` continues to pass.
- Existing lesson generation, TTS fallback, doubt flow, whiteboard synchronization, quiz, break/resume, gesture and 3D/VR entry behavior remain functional.
- Existing gold demo seed/orchestration idempotency tests continue to pass.
- No model/asset files change (check Git diff for `public/models/`, `.glb`, `.gltf`, textures and existing animation files).
- No unrelated visual restyling.

### 14.2 Sarvam tests

- Unit-test request validation without network keys.
- With a valid test key, perform one small approved TTS call per target language and save the response metadata (not the key).
- Validate audio MIME/codec, duration > 0, non-empty decoded audio and playable browser/mobile output.
- Test unsupported persona/language, overlong text, timeout, 401/403, rate limit and provider unavailable.
- Test STT final result in English and at least one target Indic language; test mixed-language input if that is a launch goal.
- Streaming disconnect and cleanup test; partial transcript cannot trigger tools; only final/confirmed intent executes.
- Verify latency, cost and provider constraints against current account limits.

### 14.3 Voice agent tests

- Every allowed tool has valid/invalid-input tests.
- Ambiguous class/topic/teacher is clarified.
- Voice action and button action lead to the same application state.
- Repeated ASR events do not duplicate session start or path mutation.
- Action failure is reported truthfully and preserves prior valid state.
- Confirmation happens only after execution success.
- Child-safe scope and prompt-injection attempts cannot call unallowed tools.

### 14.4 Accessibility tests

- Caption text matches every scripted spoken line exactly.
- Teacher/classmate speakers are identified.
- Captions can be resized and high-contrast mode works.
- Keyboard-only walkthrough for all new controls.
- Screen reader can discover names, current state, errors and quiz options.
- Voice-first seeded lesson completion without visual interpretation.
- Whiteboard description is generated from structured lesson data or explicitly reports unavailable description.
- No audio-only notification or required gesture-only action.
- Manual test with TalkBack on supported Android and a browser screen reader where available.

### 14.5 Offline/Android tests

- Install app/APK and run a seeded pack with airplane mode on.
- Complete lesson, captions/audio, quiz and deterministic path update offline.
- Kill/restart app and verify local progress persists.
- Sync when online and confirm events are deduplicated.
- Conflict between an offline path and a newer educator path is surfaced, not silently overwritten.
- Hash mismatch/corrupt pack is rejected safely.
- Verify unsupported online features are labelled unavailable.
- Test 3D performance on one lower-end supported Android device before claiming the APK is broadly compatible.

### 14.6 VR/low-data tests

- Data saver prevents/defer optional asset fetches where intended.
- Lesson text/quizzes survive 3D asset failure.
- Existing VR entry/exit does not break standard classroom mode.
- Device gyro permission denied path is handled.
- Measure load size, first meaningful content, frame stability and errors on target devices.

### 14.7 Test reporting

At the end of every phase, write `docs/antigravity/EXTENSION_PHASE_LOG.md` and a phase report under `docs/antigravity/extension/` with:

- phase ID and date;
- files created/modified;
- commands actually run;
- test results with counts;
- manual checks performed;
- API-key-dependent checks not run;
- unresolved failures/risks;
- explicit gate: `PASS`, `PASS WITH BLOCKERS`, or `FAIL`;
- next permitted phase.

Never fabricate test output. If a test could not be run, label it `NOT RUN` and explain why.

---

## 15. Definition of Done

### Voice + accessibility ready

- [ ] Sarvam Bulbul TTS works through server-side provider adapter.
- [ ] Existing TTS fallback still functions.
- [ ] Saaras speech input works through server-side relay or a documented, secure integration.
- [ ] Agnes chooses only from allowed tools and deterministic app code executes validated actions.
- [ ] The talk-to-setup flow can configure class, subject, topic, teacher, language and mode, clarify ambiguities and start the existing lesson.
- [ ] Captions come from lesson/source text and cover every scripted spoken lesson line.
- [ ] Voice-first mode allows the tested lesson and quiz to be completed without relying on sight.
- [ ] Hearing-access mode has captions, speaker labels, adjustable text and visual alerts.
- [ ] API key/security checks pass and no secrets appear in client bundles/logs.

### Offline ready

- [ ] A versioned pack downloads and validates.
- [ ] APK installs on named, documented test devices.
- [ ] One complete curriculum scenario works in airplane mode.
- [ ] Quiz evidence and adaptive path replan work offline using local rules/graph.
- [ ] Local state survives restart and syncs without duplicates.
- [ ] Cloud Agnes unavailability is explained honestly.

### Optional VR ready

- [ ] Existing VR modes still function after regression tests.
- [ ] No existing model files were altered.
- [ ] User can exit VR and continue in standard mode.
- [ ] VR remains optional and inaccessible visual information has a non-VR equivalent.

### Release gate

Do not label the extension “complete” until the relevant acceptance tests pass on actual supported browsers/devices and, for live provider behavior, with working keys. Do not claim full offline generative voice, continuous wake-word support, or complete accessibility unless each is implemented and directly verified.

---

## 16. Recommended phase order

Use the companion file `Vidhyadhirsti_Accessibility_Voice_Offline_Antigravity_Phase_Prompts.md` for executable prompts. The intended order is:

1. E00 — Read-only audit, baseline tests, git safety snapshot.
2. E01 — Extension contracts, config schema and provider interfaces.
3. E02 — Sarvam Bulbul TTS adapter and measured voice audition.
4. E03 — Source-text-driven captions and hearing-access mode.
5. E04 — Sarvam Saaras speech input and secure backend streaming/short-utterance path.
6. E05 — Agnes Voice Setup Agent, typed tools and confirmation state machine.
7. E06 — Voice-first classroom navigation, quiz and board descriptions.
8. E07 — Accessible controls, screen-reader/keyboard/large-text polish (additive only).
9. E08 — Low-data mode, web caching and curriculum-pack format.
10. E09 — Local data repository, offline event queue and sync contract.
11. E10 — Capacitor Android packaging spike and device compatibility report.
12. E11 — One complete offline curriculum pack, local narration and adaptive learning.
13. E12 — Optional local wake word/offline STT evaluation and implementation only if it passes device gates.
14. E13 — Existing VR compatibility, performance and low-data regression.
15. E14 — End-to-end accessibility/offline/voice acceptance suite and final audit.

Each phase is atomic. Stop at a failed gate, report the failure and fix it before starting the next phase.

---

## 17. Decision log — agreed choices

- [x] Preserve existing 3D models, scenes, animations and established frontend design.
- [x] Keep PS-1 intelligence as the shared core.
- [x] Use Agnes 3.0 Flash for the reasoning/tool-selection layer mandated by the main build.
- [x] Use Sarvam Bulbul v4 Flash as the online TTS first candidate, pending key/access and voice evaluation.
- [x] Use Sarvam Saaras realtime STT as the online voice-input first candidate, pending current model/API check and live integration tests.
- [x] Captions use existing lesson/utterance text, not ASR of Vidhyadhirsti's own narration.
- [x] Build push-to-talk before wake word.
- [x] Build accessibility and offline pack foundation before additional VR polish.
- [x] Offline experience must be useful without claiming cloud AI is available offline.
- [x] Use a tested, named device matrix; avoid blanket Android compatibility claims.
- [x] Ask for API keys/credentials directly when required; be truthful and do not sugarcoat.

---

## 18. Required owner inputs / blockers

The coding agent should inspect current `.env.example`, deployment configuration and provider clients. If any required secret is unavailable, ask for the specific item, e.g.:

- `SARVAM_API_KEY` / subscription key for TTS and STT API access;
- confirmed Agnes credentials or existing configured Agnes service;
- Supabase credentials only if the existing project architecture requires them for current sync;
- Android signing keystore only when a release-signed APK is requested (debug APK can be built without publishing credentials).

Never ask for secrets that are not required for the next phase. Do not block local unit tests on missing live-provider keys. Complete every key-independent task, clearly list blocked live checks, and ask for the minimum required credential when needed.

---

## 19. Official documentation references

Check these again at implementation time. Provider interfaces, model IDs, rate limits and supported languages can change.

### Sarvam

- [Sarvam API docs](https://docs.sarvam.ai/)
- [Bulbul model guide](https://docs.sarvam.ai/api/getting-started/models/bulbul)
- [Bulbul v4 Flash best-practice guide](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practice-guide-for-bulbul-v-4-flash)
- [Text-to-speech REST reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- [Saaras model guide](https://docs.sarvam.ai/api/getting-started/models/saaras)
- [Realtime speech-to-text API](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/realtime-streaming)
- [Speech-to-text overview](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview)
- [Sarvam voice-agent documentation](https://docs.sarvam.ai/conversations/overview) — evaluate only if a hosted Sarvam Voice Agent integration is separately considered; do not let it silently replace Agnes as the PS-1 reasoning layer.

### Accessibility

- [W3C accessibility principles](https://www.w3.org/WAI/fundamentals/accessibility-principles/)
- [W3C captions understanding](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded.html)
- [W3C audio description understanding](https://www.w3.org/WAI/WCAG22/Understanding/audio-description-prerecorded.html)
- [India DEPwD standards/guidelines page](https://depwd.gov.in/en/document-category/standards-guidelines-notified-under-the-rights-for-persons-with-disabilities-rules-2017/)

### Offline / Android / speech

- [Capacitor docs](https://capacitorjs.com/docs)
- [Android microphone permission reference](https://developer.android.com/reference/android/Manifest.permission)
- [Vosk speech recognition](https://github.com/alphacep/vosk-api)
- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)
- [DIKSHA mobile app/offline help](https://diksha.gov.in/help/getting-started/diksha-mobile-app/index.html)

---

## Final instruction

Implement the smallest real capability first, with tests and evidence. Keep the existing classroom intact. The value of this extension is not the number of modes or voice features; it is proving that a child with different sensory needs, hardware and connectivity can still complete a meaningful adaptive learning journey.
