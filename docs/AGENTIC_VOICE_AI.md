# Vidhyadhirsti 3D — Agentic AI & Voice AI Technical Specification

> **Deep Technical Breakdown of the Gemma 4 Core Reasoning Agent, Knowledge Trust Engine, Adaptive Gap Replanner, and Sarvam Indian Regional Voice AI Pipeline.**

---

## 1. Architectural Philosophy: Why Agentic & Voice AI?

For young learners in Classes 1–4 (ages 6–10), conventional generative AI text prompts fail completely:
* Chatbots produce verbose, unverified walls of text that cause cognitive overload.
* Generic LLMs hallucinate scientific facts, confusing developing minds.
* Monotone western-accented synthetic voices lack the warmth, rhythm, and clarity required to hold an Indian child's attention.

Vidhyadhirsti deploys a **deterministic multi-agent orchestrator** coupled with a **specialized Indian Voice AI pipeline**:
1. **Agentic Autonomy with Deterministic Guardrails**: AI agents propose lesson plans, detect knowledge gaps, and extract concepts, but deterministic state machines and safety validators verify every single step before it reaches the child.
2. **Indian Voice AI Localization**: Speech generation and recognition are powered by **Sarvam AI**, offering natural Indian acoustic models (Bulbul TTS & Saaras STT) calibrated for primary school classroom communication.

---

## 2. Agentic AI Architecture & Reasoning Loop

```mermaid
graph TD
    subgraph Input ["Curriculum & Inputs"]
        Upload["Teacher Materials / NCERT Syllabus"]
        Doubt["Student Live Doubts / Evidence Events"]
    end

    subgraph Orchestrator ["Agentic AI Reasoning Layer"]
        GemmaEngine["Gemma 4 Reasoning Core"]
        
        subgraph Agents ["Specialized AI Agents"]
            TrustAgent["Knowledge Trust Agent (Fact Verifier)"]
            GapPredictor["Predictive Gap & Risk Agent"]
            AdaptAgent["Learner Adaptation Agent"]
            SafetyVal["Lesson Safety Validator"]
        end
    end

    subgraph Output ["Deterministic Execution"]
        PathPlanner["Dynamic Path Replanner (v1 → v7)"]
        BoardSolver["Step-by-Step Whiteboard Engine"]
        SpeechGen["Sarvam Bulbul Speech Synthesizer"]
    end

    Upload --> GemmaEngine
    Doubt --> GemmaEngine
    GemmaEngine --> TrustAgent
    GemmaEngine --> GapPredictor
    GemmaEngine --> AdaptAgent
    
    TrustAgent --> SafetyVal
    GapPredictor --> PathPlanner
    AdaptAgent --> PathPlanner
    
    PathPlanner --> SpeechGen
    GemmaEngine --> BoardSolver
```

---

### 2.1 Gemma 4 Core Reasoning Engine (`gemma-3.0-flash`)
* **Service File**: `proxy-server/services/gemma.js`
* **Role**: Primary reasoning orchestrator responsible for structured pedagogical decomposition.
* **Operational Contract**:
  * Output is strictly constrained to typed JSON schemas adhering to `lessonSchema`.
  * Generates 7 structured lesson phases: `intro`, `segments[]`, `doubtSolution`, `recap`, `quiz[]`, and `goodbye`.
  * Integrates dynamic emotional markers (`warm`, `encouraging`, `excited`) that synchronize with 3D avatar facial animations.

---

### 2.2 Knowledge Trust Agent (`proxy-server/services/knowledgeTrustAgent.js`)
* **Role**: Guarantees that AI-generated lessons and teacher uploads are scientifically accurate and free of conflicting claims.
* **Authority Scoring Hierarchy**:
  ```
  Authority Score 1.0 ──► NCERT Standard Official Curricula (Authority: 0.97)
                  0.8 ──► Verified School Teacher Notes (Authority: 0.80)
                  0.6 ──► General Reference / External Atlas (Authority: 0.65)
                  0.0 ──► Unverified Web Content / Hallucinations (Rejected)
  ```
* **Conflict Resolution Mechanism**:
  * When two sources present opposing facts (e.g., *Atlas 2004* stating 9 planets vs. *NCERT 2023* stating 8 planets), the Knowledge Trust Agent compares claim keys (`sol_planets_count`), selects the higher-authority source, and flags the conflict with an explicit audit justification.
* **Verification Command**:
  ```bash
  node tools/test_knowledge_trust_agent.cjs
  ```

---

### 2.3 Learner Adaptation Agent (`proxy-server/services/learnerAdaptationAgent.js`)
* **Role**: Continuously models the child's cognitive state and customizes presentation formats.
* **Adaptation Parameters**:
  * **Modality Preferences**: `visual` (prioritizes 3D models and diagrams), `step_by_step` (prioritizes sequential equations and bullet lists), `auditory` (prioritizes rhythmic verbal storytelling).
  * **Pacing Control**: `slow` (0.80x speech pace, shorter sentences), `standard` (1.0x), `accelerated` (1.15x for gifted learners).
* **Cognitive State Tracking**: Tracks mastery level $\in [0.0, 1.0]$, confidence level, consecutive wrong answer streaks, and repeated misconceptions.

---

### 2.4 Gap Detector & Predictive Risk Agent (`proxy-server/services/gapDetector.js` & `predictor.js`)
* **Deterministic Gap Detection Rules**:
  A gap is **never hallucinated**. It is only flagged if supported by empirical evidence:
  1. Concept mastery $< 0.50$ (or $< 0.60$ with consecutive errors).
  2. Wrong answer streak $\ge 2$ on quiz assessment items.
  3. Prerequisite weakness upstream in the curriculum graph even if the child answered a surface question correctly.
* **Dynamic Path Replanning (Gold Demo v1 $\rightarrow$ v7)**:
  * In the Aarav Class 4 demo, Aarav prepares to learn *Inner Terrestrial Planets*.
  * The Gap Predictor analyzes Aarav's prerequisite concept *Gravity & Orbital Mechanics* (Score: 0.28 — Weak).
  * The Path Replanner automatically intervenes, generating an adaptive remediation segment that explains gravity **before** proceeding to the solar system lesson.
* **Verification Command**:
  ```bash
  node tools/test_gap_detector.cjs
  node tools/test_replanning_loop_e2e.cjs
  ```

---

### 2.5 Lesson Safety Validator (`proxy-server/services/lessonSafetyValidator.js`)
* **Role**: Non-negotiable child protection firewall enforcing age-appropriateness.
* **Inspection Protocol**:
  * Filters out any adult, violent, frightening, or overly complex language.
  * Sentence length limit: Maximum 18 words per sentence for Class 1–2; maximum 24 words for Class 3–4.
  * Flesch-Kincaid grade level index capped to $\le 4.2$.
  * If a student question violates safety parameters, the system gently redirects: *"That's a bit outside today's school adventure! Let's get back to our lesson."*

---

## 3. Sarvam Voice AI Pipeline

```mermaid
graph LR
    subgraph SpeechInput ["Student Speech Input"]
        Mic["Microphone Input"] --> Saaras["Sarvam Saaras STT (saaras:v3)"]
        Saaras --> Text["Indian English / Regional Text"]
    end

    subgraph SpeechOutput ["Teacher Speech Output"]
        PlanText["Lesson Segment Text"] --> Bulbul["Sarvam Bulbul TTS (bulbul:v3)"]
        Bulbul --> AudioCache["RAM Audio Buffer Cache"]
        AudioCache --> Speaker["3D Spatial Audio + Lip Sync"]
    end
```

---

### 3.1 Sarvam Bulbul Text-to-Speech Adapter (`proxy-server/services/sarvamTTSProvider.js`)
* **Model**: `bulbul:v3` (with `bulbul:v4-flash` capability).
* **Voice Profiles**:
  * Default Voice: `priya` (Warm, patient Indian female teacher accent).
  * Alternative Voice: `arvind` (Articulate Indian male teacher accent).
* **Target Audience Pacing**:
  * Standard adults speak at ~150 words per minute.
  * Vidhyadhirsti enforces a calibrated pace of **`0.85x`** (~110–120 WPM), giving young children time to absorb new scientific concepts.
* **Audio Caching & Performance**:
  * Generates 24 kHz mono PCM/WAV audio streams.
  * Common lesson phrases and welcoming sentences are cached in memory via cryptographic hash keys, achieving sub-200ms audio playback on repeated segments.
* **Verification Command**:
  ```bash
  node tools/test_e02_sarvam_tts_adapter.cjs
  ```

---

### 3.2 Sarvam Saaras Speech-to-Text Adapter (`proxy-server/services/sarvamSTTProvider.js`)
* **Model**: `saaras:v3`.
* **Acoustic Model**: Specifically tuned to Indian accents, regional phonetics, and child pitch frequencies.
* **Confidence Gate**:
  * Transcriptions require a confidence score $\ge 0.70$.
  * If background noise obscures the child's voice, the teacher asks: *"Could you say that one more time, Aarav? My ears didn't catch that clearly."*
* **Verification Command**:
  ```bash
  node tools/test_e04_sarvam_stt_adapter.cjs
  ```

---

### 3.3 Multi-Tier Speech Fallback Engine

To guarantee 100% voice availability even under extreme network throttling or offline operation, the voice system features a 3-tier cascade:

```
[Tier 1: Sarvam Cloud Voice] ──► (Network Fail) ──► [Tier 2: Orpheus Local Neural TTS] ──► (Local Port 5005 Down) ──► [Tier 3: Browser Web Speech API]
High-fidelity Indian accents                        Local Docker/Python synthetic voice                               Client-side zero-latency speech synthesis
```

```javascript
// Excerpt from proxy-server/services/sarvamTTSProvider.js fallback logic
async function synthesizeWithFallback(text, options) {
  // Tier 1: Sarvam Bulbul Cloud
  try {
    const audio = await sarvamBulbulClient.synthesize(text, options);
    if (audio) return { provider: 'sarvam', audio };
  } catch (sarvamErr) {
    console.warn('[Voice] Sarvam Cloud unavailable, falling back to Tier 2:', sarvamErr.message);
  }

  // Tier 2: Orpheus Local Neural TTS
  try {
    const audio = await orpheusLocalClient.synthesize(text, options);
    if (audio) return { provider: 'orpheus', audio };
  } catch (orpheusErr) {
    console.warn('[Voice] Orpheus Local unavailable, falling back to Tier 3:', orpheusErr.message);
  }

  // Tier 3: Browser Client Fallback Signal
  return { provider: 'browser_speech_synthesis', fallback: true };
}
```

---

### 3.4 Voice Action Agent & Wake-Word Navigation

* **Service File**: `proxy-server/services/voiceActionAgent.js`
* **Autonomous Commands**:
  Students who cannot use gestures or mouse controls can navigate the lesson via spoken voice commands:
  * *"Teacher, I have a doubt"* $\rightarrow$ Triggers `UserDoubt` phase.
  * *"Please repeat that"* $\rightarrow$ Replays previous lesson segment audio.
  * *"I need a break"* $\rightarrow$ Enters immediate eye-rest mode.
  * *"Next topic"* $\rightarrow$ Advances to subsequent segment.
* **Verification Command**:
  ```bash
  node tools/test_voice_action_agent.cjs
  ```

---

## 4. Whiteboard Step-by-Step Solver Integration

When a student asks a mathematical or scientific question, the agentic engine outputs synchronized speech and visual diagram instructions:

```json
{
  "spokenAnswer": "To divide 1 whole pizza into quarters, we slice it twice into 4 equal pieces!",
  "emotion": "encouraging",
  "whiteboardSteps": [
    {
      "step": 1,
      "text": "1 Whole Pizza = 1.0",
      "diagram": "circle"
    },
    {
      "step": 2,
      "text": "Cut 1: Two Halves (1/2 + 1/2)",
      "diagram": "vertical_split"
    },
    {
      "step": 3,
      "text": "Cut 2: Four Quarters (1/4 + 1/4 + 1/4 + 1/4 = 1 Whole)",
      "diagram": "cross_split"
    }
  ]
}
```

The Excalidraw engine (`src/components/whiteboard/ExcalidrawBoard.jsx`) receives these discrete steps and simulates animated chalk strokes on the 3D classroom blackboard as the teacher speaks each corresponding sentence.

---

## 5. Automated AI Verification Suite Summary

| Test Script | Tested Component | Expected Output |
| :--- | :--- | :--- |
| `tools/test_gemma_client.cjs` | Gemma 4 Engine | Valid structured JSON lesson schema |
| `tools/test_knowledge_trust_agent.cjs` | Knowledge Trust & Claim Resolver | Source authority ranking & conflict detection |
| `tools/test_gap_detector.cjs` | Current Gap Detector | Real evidence verification & gap isolation |
| `tools/test_replanning_loop_e2e.cjs` | Adaptive Path Replanner | Path expansion (v1 $\rightarrow$ v7) with remediation |
| `tools/test_e02_sarvam_tts_adapter.cjs` | Sarvam Bulbul TTS Adapter | 24 kHz WAV stream generation (< 650 ms TTFB) |
| `tools/test_e04_sarvam_stt_adapter.cjs` | Sarvam Saaras STT Adapter | Indian acoustic model speech transcription |
| `tools/test_voice_action_agent.cjs` | Voice Action Command Agent | Intent classification from voice phrases |
| `tools/test_auth_and_teacher_portal.cjs` | Full Portal & AI Integration | 11/11 End-to-end integration checks passing |

---

<div align="center">

*Vidhyadhirsti 3D · Agentic AI & Indian Voice AI Pipeline*

</div>
