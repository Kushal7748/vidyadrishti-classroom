# Vidhyadhirsti 3D — System Architecture Specification

> **Technical Architecture, System Topology, State Machines, Data Models, and Security Guarantees for the AI-Powered Virtual Classroom & Teacher Learning Portal.**

---

## 1. System Topology & Architectural Overview

Vidhyadhirsti 3D is architected as a modular, low-latency client-server system designed to run on standard consumer hardware. The architecture isolates compute-heavy 3D rendering and computer vision to client-side WebGL and WebAssembly, while offloading AI reasoning, voice synthesis, and persistence to an Express proxy and Supabase PostgreSQL.

```mermaid
graph TD
    subgraph Client ["Client Browser (Desktop / Mobile / VR Frame)"]
        UI["React 18 / React Router v7 (Presentation Layer)"]
        Store["Zustand 5.0 (Central Phase State Machine)"]
        Three["Three.js r162 / R3F (3D WebGL World Engine)"]
        Vision["MediaPipe 0.10 (Hand Gestures & Gaze Tracking)"]
        Board["Excalidraw (Step-by-Step Whiteboard Engine)"]
        WebRTC["WebRTC Bridge (Phone Gyroscope Head-Tracker)"]
    end

    subgraph Proxy ["AI Orchestration Proxy (Node.js / Express :3001)"]
        SecGuard["Security Guards (CORS, Rate Limiting, Correlation ID)"]
        SafeVal["Lesson Safety & Child-Content Filter"]
        ResProc["In-Memory Resource Processor (PDF/DOCX/PPTX)"]
        PortalStore["portalStore (Resilient Dual-Mode Storage Adapter)"]
        
        subgraph Agents ["Agentic AI Reasoning Layer"]
            Gemma["Gemma 4 Engine"]
            TrustAgent["Knowledge Trust Agent (NCERT Fact-Check)"]
            GapDetector["Adaptive Gap Detector & Path Replanner"]
        end

        subgraph Voice ["Voice AI Layer"]
            Bulbul["Sarvam Bulbul TTS Adapter"]
            Saaras["Sarvam Saaras STT Adapter"]
        end
    end

    subgraph Cloud ["Persistence & External Services"]
        Supabase["Supabase Cloud (PostgreSQL + RLS + Auth)"]
        SarvamCloud["Sarvam AI Regional Cloud"]
        GemmaCloud["Gemma 4 Reasoning Cloud"]
    end

    UI --> Store
    Store --> Three
    Store --> Board
    Vision --> Store
    WebRTC --> Three

    UI -- "REST / JWT" --> SecGuard
    SecGuard --> SafeVal
    SecGuard --> ResProc
    SecGuard --> PortalStore
    
    SafeVal --> Agents
    SafeVal --> Voice
    
    Agents --> GemmaCloud
    Voice --> SarvamCloud
    PortalStore --> Supabase
```

---

## 2. Layered Architectural Decomposition

### 2.1 Layer 1: Presentation & Routing Layer
* **Framework**: React 18.2 with Vite 5.2.
* **Routing**: React Router v7 (`src/router/AppRouter.jsx`).
* **Role-Based Guards**:
  * Public access: Landing Page (`/`), Login (`/login`), Sign Up (`/signup`).
  * Student access: Classroom (`/classroom`) rendering `src/App.jsx`.
  * Teacher access: Dashboard (`/teacher/*`) with sub-routing for Overview, Upload, Resources, Courses, and Students.
* **Styling**: Tailored dark-glassmorphic Vanilla CSS (`src/pages/LandingPage.css`, `src/pages/teacher/TeacherDashboard.css`, `src/components/dashboard/Dashboard.css`) ensuring zero external bundle bloat and 60 FPS transitions.

---

### 2.2 Layer 2: 3D Scene & WebGL Rendering Layer
* **Rendering Engine**: Three.js (r162) through React Three Fiber (`@react-three/fiber` 8.15) and Drei helpers (`@react-three/drei`).
* **Virtual Actors**:
  * **Teacher Avatars**:
    * Male: Skeletal mesh (`cop/scene.gltf`) with dynamic lip-sync mouth blend shapes and bone-driven pointing rigs.
    * Female: High-fidelity skeletal mesh (`public/models/lady_teacher.glb`) with cross-faded idle, explaining, pointing, and clapping animation tracks.
  * **AI Classmates**: Instanced and procedural kid avatars (Aarav, Diya, Kabir, Ananya) equipped with autonomous blinking, head-turning, and hand-raising state machines.
* **Lighting Topology**:
  * 1x Directional sunlight (`castShadow = true` on desktop tier, shadow map resolution 2048x2048).
  * 1x Ambient hemisphere fill light (sky color `#e0e7ff`, ground color `#1e1b4b`, intensity 0.85).
  * 2x Subsurface point bounce lights for warm classroom ambiance.
* **Dynamic Environment Theming**: Procedural skybox and wall texture swaps that adapt dynamically to the subject (e.g. deep cosmic nebula for astronomy, jungle foliage for biology).

---

### 2.3 Layer 3: Interaction & Vision Layer
* **Vision Model**: MediaPipe Tasks Vision (`@mediapipe/tasks-vision` 0.10.35 running client-side WebAssembly).
* **Gesture Mapping Pipeline**:
  ```
  Webcam Frame (30 FPS) ──► MediaPipe Hands ──► Landmark Extraction ──► Discrete Event Classifier
                                                                               │
       ┌────────────────────────┬────────────────────────┬─────────────────────┘
       ▼                        ▼                        ▼
  Hand Raise (Wrist > Nose)   Pointing (Index Extended)   Pinch (Thumb-Index < 35px)
  Action: Pause & Ask Doubt   Action: Focus Whiteboard    Action: Zoom In/Out
  ```
* **Distraction & Sleepiness Detection (`src/lib/sleepinessDetector.js`)**:
  * Analyzes facial landmarks for continuous eye aspect ratio (EAR) and head pitch/yaw.
  * If eyes remain closed or gaze deviates by > 35° for longer than 4 consecutive seconds, triggers a gentle corrective audio cue from the teacher avatar.

---

### 2.4 Layer 4: Central Lesson State Machine

State is centrally managed via Zustand (`src/store/useLessonStore.js`) ensuring predictable, deterministic phase progression:

```mermaid
stateDiagram-v2
    [*] --> Setup: User Configures Class
    Setup --> Loading: Pre-fetching AI Lesson Plan
    Loading --> Intro: Teacher Welcomes Student
    
    Intro --> Teaching: Core Concepts Explained
    Teaching --> PeerQuestion: Virtual Classmate Interjects
    PeerQuestion --> Teaching: Teacher Answers Peer
    
    Teaching --> UserDoubt: Student Raises Hand / Speaks
    UserDoubt --> WhiteboardSolving: Teacher Solves Step-by-Step
    WhiteboardSolving --> Teaching: Resume Curriculum
    
    Teaching --> Break: Timer Triggers Rest (e.g. 15 min)
    Break --> Recap: Student Returns Refreshed
    
    Recap --> Quiz: Interactive Comprehension Check
    Quiz --> Goodbye: Final Affirmation & Scores
    Goodbye --> [*]: Session Complete
```

---

### 2.5 Layer 5: Data & Resilient Persistence Layer

The database architecture runs on Supabase PostgreSQL with strict Row Level Security (RLS). To protect against remote cloud schema updates or offline network outages, the backend features a dual-mode storage adapter (**`proxy-server/db/portalStore.js`**).

```
                      Database Operations
                               │
                               ▼
                    portalStore Adapter
                               │
            ┌──────────────────┴──────────────────┐
            ▼                                     ▼
   Primary: Supabase Postgres            Fallback: Local JSON Store
  (Remote Cloud Production)           (proxy-server/db/local_portal_store.json)
```

#### Core Database Schema Entities
* **`user_profiles`**: Links to `auth.users(id)`; stores `role` (`student`, `teacher`, `admin`), `grade`, `class_section`, and `school`.
* **`teacher_resources`**: Stores uploaded material metadata, extracted text (max 100k chars), and Gemma analysis JSON.
* **`teacher_courses`**: Defines curriculum clusters (Title, Subject, Grade, Section).
* **`course_enrollments`**: Many-to-many relationship mapping students to teacher courses.
* **`published_lessons`**: Validated, ready-to-run lesson plans (`lesson_plan` JSON matching strict schema).
* **`lesson_runs`**: Execution log capturing learner ID, path version, completion rate, and quiz scores.

---

## 3. End-to-End Sequence Diagrams

### 3.1 Live Classroom Doubt-Resolution Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant Vision as MediaPipe Vision
    participant Engine as Lesson Engine (Zustand)
    participant Proxy as Express Proxy
    participant AI as Gemma 4 / Gemini
    participant Voice as Sarvam Bulbul TTS
    participant Board as Excalidraw Whiteboard
    participant Avatar as 3D Teacher Avatar

    Student->>Vision: Raises hand in front of webcam
    Vision->>Engine: HandRaiseEvent detected
    Engine->>Avatar: Pause speech & transition to "listening" rig
    Avatar->>Student: "Yes, Aarav! What is your question?"
    Student->>Proxy: Speaks doubt: "Why does the moon change shape?"
    Proxy->>AI: POST /api/doubt (Child-Safety Prompt + Context)
    AI-->>Proxy: { spokenAnswer, whiteboardSteps[], emotion }
    Proxy->>Voice: Generate natural Indian speech
    Voice-->>Proxy: Audio binary stream (WAV/MP3)
    Proxy-->>Engine: JSON response + audio URL
    Engine->>Avatar: Lip-sync talking animation with warm expression
    Engine->>Board: Draw step-by-step diagram of lunar phases
    Avatar-->>Student: Speaks answer while whiteboard updates in sync
```

---

### 3.2 Teacher Material Ingestion & 1-Click Publishing Flow

```mermaid
sequenceDiagram
    autonumber
    actor Teacher
    participant UI as Teacher Portal
    participant Processor as Resource Processor
    participant Gemma as Gemma 4 Agent
    participant Trust as Knowledge Trust Agent
    participant Store as portalStore
    actor Student

    Teacher->>UI: Uploads "Solar_System_Class4.pdf"
    UI->>Processor: POST /api/teacher/resources/upload (Multipart)
    Processor->>Processor: In-memory text extraction (mammoth / pdf-parse)
    Processor->>Gemma: Ingest text chunks & extract curriculum claims
    Gemma->>Trust: Verify claims against NCERT 2023 Knowledge Graph
    Trust-->>Gemma: Conflict check: PASS (No contradictions)
    Gemma-->>Processor: Structured Lesson Plan JSON + Concepts + Quiz
    Processor->>Store: Save resource with status "analysis_ready"
    Store-->>UI: Display extracted claims & lesson plan for review
    Teacher->>UI: Review, tweak slides, click "Publish Live"
    UI->>Store: POST /api/teacher/lessons/:id/publish
    Store->>Store: Set is_published = true
    Student->>UI: Opens student dashboard (/classroom)
    UI->>Store: GET /api/student/lessons
    Store-->>UI: Returns published lesson
    Student->>UI: Clicks "Start Lesson" -> Loaded into 3D scene!
```

---

## 4. Performance Budgeting & Tiered Hardware Optimization

To ensure accessibility on budget hardware, the platform enforces strict performance budgets:

| Metric | Desktop Full Mode | Mobile Lite Mode | Strategy |
| :--- | :--- | :--- | :--- |
| **Target FPS** | 60 FPS (solid) | 30–60 FPS | Dynamic resolution scaling (0.75x–1.0x). |
| **Draw Calls** | < 85 draw calls | < 35 draw calls | Mesh instancing for student desks and chairs. |
| **Triangle Count** | < 250,000 triangles | < 75,000 triangles | LOD meshes for distant props and avatars. |
| **Texture Memory** | < 120 MB VRAM | < 45 MB VRAM | Texture atlas packing; compressed WebP/GLB textures. |
| **Animation Bones** | 48 bones / avatar | 24 bones / avatar | Rig reduction and animation throttling for off-screen peers. |
| **Speech Latency** | < 650 ms TTFB | < 800 ms TTFB | Proxy caching of synthesized segments and audio streaming. |

---

## 5. Security, Child Privacy & Compliance Guarantees

Vidhyadhirsti is designed specifically for children aged 6–10 and adheres to strict safety principles:

1. **Zero Video / Audio Retention**:
   * Webcam video frames are processed **strictly in-browser memory** via MediaPipe WebAssembly. No raw video frames are ever recorded, buffered, or transmitted to any remote server.
   * Student voice doubts are processed transiently through memory buffers for speech-to-text and discarded immediately after lesson execution.
2. **Ephemeral Document Parsing**:
   * Uploaded teacher documents (PDF, DOCX, PPTX) are parsed in RAM and purged. The raw binary files are never permanently stored on proxy disks, protecting school and student data privacy.
3. **Child-Safe AI Guardrails**:
   * Every request to Gemma and Gemini is prefaced with a non-bypassable child safety system prompt.
   * The proxy enforces input sanitization, deterministic vocabulary filtering, and automated redirection if an out-of-bounds question is submitted.
4. **CORS & Rate Limiting Hardening**:
   * Cross-Origin Resource Sharing is strictly constrained to `localhost` and configured production domains.
   * Multi-tiered rate limits prevent denial-of-service and unauthorized API token exhaustion (60 requests/min general, 10 requests/min for heavy lesson composition).

---

<div align="center">

*Vidhyadhirsti 3D Architectural Blueprint · Authored for High-Reliability Browser EdTech*

</div>
