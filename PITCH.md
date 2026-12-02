# 🎓 VidyaDrishti — Inclusive AI Virtual Classroom
### Buildathon 2026 · Manipal Institute of Technology, Bengaluru
### Problem Statement: **PS20 — Inclusive Classroom Assistance System** · Domain: Smart Education

---

## 🧩 Problem Statement (PS20)

> *"Create an assistance interface through which students with **hearing, mobility, or communication difficulties** can request help or receive **visual and haptic notifications** while protecting their privacy."*

**The deeper problem** goes further than notifications:

| Pain Point | Reality for Students with Disabilities |
|---|---|
| 📚 Cannot attend school | Visually impaired, mobility-impaired, or speech-impaired children are often excluded from mainstream education |
| 🤐 Fear to ask doubts | Shy or differently-abled students hesitate — no mechanism exists for silent, private doubt-raising |
| 💸 Private tuition unaffordable | 1-on-1 teacher attention costs ₹500–₹2000/hour — inaccessible to 90% of families |
| 📺 Passive learning | Video lectures give zero feedback; a blind child cannot interact with them at all |
| 🥽 VR EdTech too expensive | AR/VR headsets cost ₹30,000–₹2,00,000 — completely out of reach |

---

## 💡 Our Solution — VidyaDrishti

**VidyaDrishti** (Sanskrit: *Vision of Knowledge*) is a browser-based **3D AI Virtual Classroom** that brings the full school experience — teacher, classmates, whiteboard, doubts, breaks — to any child on a standard laptop or smartphone, with **three fully accessible modes** built from the ground up for differently-abled students.

> *"Not just notifications. A complete inclusive school inside a browser."*

---

## 🌟 Three Accessibility Modes (Direct PS20 Answer)

### Mode 1 · 👁️ Normal Mode
Standard 3D classroom with gesture-based interaction via webcam.
- Hand raise → ask doubt
- Pointing → direct attention
- Pinch → zoom whiteboard
- Face gaze → attention tracking

### Mode 2 · 🦯 Blind Student Mode *(PS20 — communication difficulties)*
The **entire classroom experience delivered through voice** — no screen required:
- **Voice-only navigation**: Say *"Class 3", "Science", "Open Classroom"* — the AI assistant guides everything
- **Continuous speech recognition** (Sarvam Saaras STT, `en-IN`) listens always
- **Natural doubt raising**: Say *"Teacher, I have a doubt"* or *"I am confused"* — 35+ trigger patterns recognised
- **Single canonical voice** (Sarvam Bulbul `priya`) — no two voices ever overlap
- **Audio status announcements**: Every state change announced clearly (entering class, break time, doubt accepted)
- **Off-topic GK + redirect**: If a student asks an unrelated question, the AI teacher gives a fun fact and smoothly returns to the topic
- **Zero visual dependency** — works completely with eyes closed

### Mode 3 · 👁️‍🗨️ Eye Gaze Mode *(PS20 — mobility difficulties)*
For students who **cannot use hands** at all:
- Calibrated gaze tracking via standard webcam (no special hardware)
- On-screen gaze cursor drives all interactions
- Dwell-click on buttons — no mouse, no touch, no controller needed
- Works on any ₹8,000 Android phone with a front camera

---

## 🏗️ End-to-End Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    STUDENT DEVICE (Browser)                      │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │  Setup        │  │  3D Classroom│  │ Accessibility Layer  │  │
│  │  Dashboard   │  │  (Three.js)  │  │                      │  │
│  │              │  │              │  │  BlindStudentAsst    │  │
│  │ • Subject    │  │ • Teacher    │  │  EyeGazeCursor       │  │
│  │ • Topic      │  │   Avatar     │  │  GestureTracker      │  │
│  │ • Mode       │  │ • Classmates │  │                      │  │
│  │   selection  │  │ • Whiteboard │  └──────────────────────┘  │
│  └──────┬───────┘  │ • Camera     │           │                 │
│         │          └──────┬───────┘           │                 │
│         └─────────────────▼───────────────────▼────────────┐   │
│                    Lesson State Engine                       │   │
│              (useLessonEngine.js + useLessonStore)          │   │
│         Setup → Intro → Teaching → PeerQ → Doubt →         │   │
│         Whiteboard → Recap → Break → Resume → End          │   │
└──────────────────────────────┬──────────────────────────────┘   │
                               │ /api/* (Vite proxy)              │
┌──────────────────────────────▼──────────────────────────────────┐
│                    AI PROXY SERVER (Node.js :3001)               │
│                                                                  │
│  POST /api/lesson   → Gemini 2.5 Flash → Full lesson plan JSON  │
│  POST /api/doubt    → Gemini 2.5 Flash → GK answer + redirect   │
│  POST /api/tts      → Sarvam Bulbul v3 (priya voice, en-IN)     │
│  POST /api/stt/transcribe → Sarvam Saaras v3 STT               │
│  WS   /api/stt/realtime   → Sarvam realtime STT stream          │
│  POST /api/teacher/lessons → Teacher portal: publish lessons     │
│  GET  /api/student/lessons → Student dashboard: load lessons     │
│                                                                  │
│  Fallback chain: Sarvam TTS → Orpheus TTS → Browser TTS         │
└──────────────────────────────────────────────────────────────────┘
```

---

## 🔄 End-to-End User Journey

### For a Blind Student (PS20 Primary Case)

```
1. ARRIVE          Browser opens localhost:5173 → Blind Mode selected
                   Assistant announces: "Welcome! Say your class number to begin."

2. CONFIGURE       Student says: "Class 3 Science"
                   AI confirms: "Class 3 Science selected. Say Open Classroom."

3. ENTER CLASS     Student says: "Open Classroom"
                   Teacher Miss Anaya greets: "Good morning dear! Today we learn
                   about the Solar System..."

4. LESSON RUNS     Teacher speaks lesson segments → virtual classmates ask
                   peer questions → whiteboard steps spoken aloud for blind students

5. ASK DOUBT       Student says: "Teacher, I am confused about planets"
                   → Teacher pauses immediately
                   → "Yes dear, what is your question?"
                   → Student speaks question
                   → AI generates answer in parallel (< 2s latency)
                   → Teacher answers with board steps read aloud

6. OFF-TOPIC Q     Student asks: "Teacher why is the sky blue?" (during Solar System)
                   → Teacher: "Oh, what a curious mind! The sky is blue because
                     sunlight scatters in the air. Just like light has special
                     properties, our Solar System has amazing ones too!
                     Let us come back to our exciting lesson!"

7. CLARITY CHECK   Teacher asks: "Is your doubt clear now?"
                   Student says: "Yes" → Lesson resumes from where it paused

8. BREAK TIME      Timer fires → "Time for a short break! Rest your eyes."
                   → Lesson auto-resumes after break

9. END OF CLASS    Recap, goodbye, session complete
```

### For a Mobility-Impaired Student (Eye Gaze)

```
1. Select Eye Gaze Mode on login
2. 9-point gaze calibration (30 seconds, gaze at dots)
3. Gaze cursor appears → dwell on "Enter Classroom" → classroom opens
4. During lesson: gaze at "✋ Ask Doubt" button → dwell-click → type/dictate doubt
5. All navigation by gaze — zero hand movement required
```

### For a Teacher (Teacher Portal)

```
1. Login → Teacher Portal (/teacher/plan)
2. Select subject, topic, class, teacher persona, number of classmates
3. Click "Publish Lesson" → lesson saved to Supabase / memoryStore
4. Students see published lesson in their dashboard instantly
5. Students click "Enter Classroom" → AI generates full lesson plan automatically
```

---

## 🤖 AI Systems (How the Intelligence Works)

### 1. Lesson Plan Generation
- **Model**: Gemini 2.5 Flash (`gemini-2.5-flash-lite`)
- **Input**: Subject, topic, class level, teacher persona, student names
- **Output**: Structured JSON — intro, teaching segments, peer questions, quiz, recap, goodbye
- **Schema**: Strict JSON schema enforced via Gemini `responseSchema`

### 2. Doubt Resolution (On-Topic)
- AI detects question relevance to current lesson
- Generates 3–5 child-friendly spoken sentences + optional whiteboard steps
- Whiteboard steps revealed line-by-line in sync with teacher speech

### 3. Doubt Resolution (Off-Topic — New Feature)
```json
{
  "isOffTopic": true,
  "spoken": [
    "Oh Aarav, what a curious mind — great question!",
    "Did you know the sky is blue because sunlight scatters in air?",
    "Just like light has special properties, the Solar System has amazing ones!",
    "Let us get back to our exciting lesson!"
  ],
  "boardSteps": [],
  "returnLine": "Now class, let us get back to our wonderful lesson on the Solar System!"
}
```

### 4. Voice Pipeline (Sarvam AI — Indian Language Stack)

| Component | Provider | Model | Purpose |
|---|---|---|---|
| Text-to-Speech | Sarvam AI | Bulbul v3 · `priya` voice | Teacher & assistant speech (en-IN) |
| Speech-to-Text | Sarvam AI | Saaras v3 | Student voice input |
| Realtime STT | Sarvam WebSocket | Saaras v3 realtime | Blind mode continuous listening |
| Fallback TTS | Browser `speechSynthesis` | en-IN female | When API quota exhausted |

### 5. Teacher Dialogue Engine
- Teacher persona config: `name`, `tone`, `sarvamVoice`, `sarvamModel`
- `TEACHER_PRESETS` with 6 pre-built teachers (Miss Anaya, Mr. Ravi, etc.)
- Voice coordinator ensures **only one voice plays at any time** — `stopSpeech()` called before every new utterance

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Three.js (3D classroom), Vite, Zustand (state) |
| **3D Rendering** | Three.js · glTF/GLB avatars · animation blending · LOD |
| **AI Reasoning** | Google Gemini 2.5 Flash Lite (lesson gen + doubt answers) |
| **Voice TTS** | Sarvam Bulbul v3 (`priya`, `en-IN`) → Browser fallback |
| **Voice STT** | Sarvam Saaras v3 · Web Speech API fallback |
| **Gesture Tracking** | MediaPipe Hands (webcam, client-side, no server) |
| **Eye Gaze** | Custom gaze tracker via webcam landmarks |
| **Backend Proxy** | Node.js + Express (API key isolation, rate limiting, auth) |
| **Database** | Supabase (Postgres) + zero-latency in-memory fallback |
| **Auth** | Supabase Auth + JWT · Role-based (student / teacher / admin) |
| **Deployment** | Vite build → static hosting · Node proxy on port 3001 |

---

## 🔒 Privacy by Design (PS20 Requirement)

| Requirement | Implementation |
|---|---|
| No video/audio stored | Webcam feed processed **client-side only** (MediaPipe runs in browser) |
| Offline capable | Core lesson engine works with browser TTS when APIs are down |
| No learner PII in logs | Correlation IDs used instead of real names in server logs |
| Child-safe AI | Every AI prompt enforced with age-appropriateness guardrails (Class 1–4) |
| STT privacy | Audio transcribed and discarded — never stored or transmitted raw |
| Role separation | Students cannot access teacher portal; teachers cannot see student audio |

---

## 📐 Accessibility Coverage Matrix

| Disability Type | PS20 Requirement | VidyaDrishti Solution |
|---|---|---|
| **Visual impairment** | Communication difficulties | Full Blind Mode — voice-only classroom |
| **Mobility impairment** | Cannot use mouse/keyboard | Eye Gaze Mode — webcam-only navigation |
| **Speech impairment** | Communication difficulties | Eye Gaze + text-based doubt submission |
| **Hearing impairment** | Hearing difficulties | Visual whiteboard + text captions on board |
| **All users** | Privacy protection | Local webcam processing, no data storage |
| **All users** | Requesting help | Hand raise gesture / voice trigger / gaze button |
| **All users** | Notifications | Audio announcements + visual HUD overlays |

---

## 📊 Performance Targets

| Platform | Scene | FPS Target | Students |
|---|---|---|---|
| Mid-range laptop | Desktop Full | 60 FPS | Up to 10 virtual classmates |
| Mid-range phone | Mobile Lite | 30–60 FPS | 2–4 virtual classmates |
| Low-end device | Fallback | 24 FPS | 2 classmates, baked lighting |

**Doubt response latency**: AI fetch starts *in parallel* with acknowledgement speech → answer begins within **< 2 seconds** of question submission.

---

## 💰 Cost & Accessibility

| Item | Cost |
|---|---|
| Hardware required | Any laptop/phone with webcam — **₹0 extra** |
| VR headset | **Not required** |
| Private tuition replaced | Saves ₹500–₹2,000/hour |
| Internet required | Broadband/4G for AI · **Core lesson works offline** |
| App installation | **None** — runs in browser |

---

## 🚀 What Makes This Unique

| Comparison | Google Meet / Zoom | BYJU's / Vedantu | VidyaDrishti |
|---|---|---|---|
| Blind student support | ❌ | ❌ | ✅ Full voice-only mode |
| Mobility-impaired support | ❌ | ❌ | ✅ Eye gaze navigation |
| 3D immersive classroom | ❌ | ❌ | ✅ Three.js, 60 FPS |
| AI teacher | ❌ | ✅ (paid) | ✅ Gemini (free tier) |
| Virtual classmates | ❌ | ❌ | ✅ AI peer agents |
| Off-topic GK + redirect | ❌ | ❌ | ✅ Graceful handling |
| Works offline | ❌ | ❌ | ✅ Browser TTS fallback |
| Cost | Subscription | ₹2,000–₹5,000/mo | **Free** |
| Indian voice (en-IN) | ❌ | ✅ | ✅ Sarvam `priya` |

---

## 🗺️ Lesson Phase State Machine

```
[Setup] ──► [Intro] ──► [Teaching Segment]
                               │
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
        [Peer Question]   [Break Time]   [Doubt Wait]
              │                │                │
              └────────────────┘         [Doubt Answer]
                               │                │
                         [Teaching]    ┌─────────┴──────────┐
                                       ▼                    ▼
                                [Clear? YES]       [Off-topic? YES]
                                       │                    │
                                  [Resume]           [GK Fact]
                                                           │
                                                  [Return to Topic]
                                                           │
                                                       [Resume]
                          [Quiz] ──► [Recap] ──► [Goodbye]
```

---

## 🧪 Live Demo Flow (2-minute script)

```
00:00  Open localhost:5173 → Show login page with 3 mode options
00:15  Click "Blind Student Mode" → Dark screen + voice assistant appears
00:25  Say "Class 3" → assistant confirms
00:30  Say "Science" → say "Open Classroom"
00:40  Classroom opens — Miss Anaya speaks Solar System intro
01:00  Say "Teacher, I have a doubt"
01:05  Teacher pauses → "Yes dear, what is your question?"
01:10  Say "What is the biggest planet in our Solar System?"
01:20  Teacher answers: "Jupiter! It is so big that 1300 Earths could fit inside!"
       Whiteboard shows: "1. Jupiter is the largest planet"
01:35  Say "Teacher, why is the sky blue?" (off-topic test)
01:37  Teacher: "Oh what a curious mind! Sky is blue due to light scattering.
              Just like sunlight is special, our Solar System is too!
              Let us get back to our exciting lesson!"
01:50  Switch to Eye Gaze Mode — show gaze cursor navigating
02:00  ✅ Done — show Teacher Portal publishing a lesson
```

---

## 👥 Team

| Role | Responsibility |
|---|---|
| Full-Stack Developer | React + Three.js classroom, Node.js proxy, AI integration |
| ML / AI Engineer | Gemini prompt engineering, Sarvam STT/TTS pipeline |
| Accessibility Engineer | Blind mode, Eye Gaze tracker, gesture recognition |
| UI/UX Designer | 3D classroom design, teacher avatars, accessibility HUD |

**Team size**: 2–4 members  
**Registration Fee**: ₹200 (IEEE CS) · ₹450 (Non-members)  
**Event Date**: 3 November 2026  
**Venue**: Manipal Institute of Technology, Bengaluru Campus

---

## 📦 Repository Structure

```
vidhyadhirsti/
├── src/
│   ├── components/
│   │   ├── accessibility/
│   │   │   ├── BlindStudentAssistant.jsx   ← PS20: voice-only interface
│   │   │   └── EyeGazeCursor.jsx           ← PS20: mobility support
│   │   ├── classroom/
│   │   │   └── ClassroomScene.jsx          ← Three.js 3D environment
│   │   └── hud/
│   │       └── LessonHUD.jsx               ← Whiteboard + doubt UI
│   ├── hooks/
│   │   └── useLessonEngine.js              ← Lesson state machine
│   ├── lib/
│   │   ├── tts.js                          ← Multi-provider TTS + fallback
│   │   └── api.js                          ← Proxy API client
│   └── store/
│       └── useLessonStore.js               ← Zustand global state
├── proxy-server/
│   ├── proxy.js                            ← AI orchestration, TTS, STT
│   ├── routes/
│   │   ├── teacher.js                      ← Teacher portal API
│   │   └── student.js                      ← Student dashboard API
│   └── services/
│       ├── sarvamTTSProvider.js            ← Sarvam Bulbul TTS adapter
│       └── sarvamSTTProvider.js            ← Sarvam Saaras STT adapter
└── PITCH.md                                ← This file
```

---

## ✅ PS20 Compliance Checklist

| PS20 Requirement | Status | Implementation |
|---|---|---|
| Students with **hearing difficulties** | ✅ Done | Visual whiteboard captions, text HUD overlays |
| Students with **mobility difficulties** | ✅ Done | Eye Gaze Mode — full classroom navigation by gaze |
| Students with **communication difficulties** | ✅ Done | Blind Mode voice input; Eye Gaze doubt submission |
| **Request help** mechanism | ✅ Done | Voice trigger + hand raise gesture + gaze button |
| **Visual notifications** | ✅ Done | HUD overlays, board animations, phase indicators |
| **Haptic/audio notifications** | ✅ Done | Audio tones mapped to every state transition |
| **Privacy protection** | ✅ Done | Local webcam processing, no audio stored, child-safe AI |
| Works on **standard hardware** | ✅ Done | Any laptop/phone — no headset, no special controller |

---

> **VidyaDrishti doesn't just notify differently-abled students — it gives them the same rich school experience every other child has.**
>
> *The classroom comes to them.*

---

*Built for Buildathon 2026 · IEI Computer Society, Bengaluru Chapter*  
*Manipal Institute of Technology, Bengaluru Campus*

