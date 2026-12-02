# Protected Surfaces Manifest — Vidhyadhirsti HR26-AI-01

**Date:** 9 October 2026  
**Status:** Mandatory Freeze — Non-Negotiable Contract

---

## 1. Rule & Contract
As specified in **Rule 2 & Rule 3** of the Master Build Prompts:
> **Do NOT redesign, replace, or visually restyle the existing Vidhyadhirsti frontend.**  
> **Do NOT touch, modify, replace, re-export, compress, rename, recolor, rig, animate, or regenerate existing 3D assets.**  
> New UI is allowed **ONLY** when required to expose newly implemented PS-1 intelligence, and it must be additive, visually consistent, minimal, and non-destructive.

---

## 2. Protected 3D Assets (`public/models/` & `public/`)

| Asset Path | Format | Size | Role | Protection Level |
|---|---|---|---|---|
| `public/models/classroom.glb` | GLB | 31.2 MB | Classroom environment mesh (desks, walls, lighting) | **LOCKED (Read-only)** |
| `public/models/emilian.glb` | GLB | 4.69 MB | Teacher avatar mesh & bones | **LOCKED (Read-only)** |
| `public/models/emilian-avatar.glb` | GLB | 4.93 MB | Teacher avatar fallback | **LOCKED (Read-only)** |
| `public/models/peasant/scene.gltf` | GLTF | 53 KB | Virtual classmate avatar | **LOCKED (Read-only)** |
| `public/models/peasant/scene.bin` | BIN | 171 KB | Classmate mesh buffers | **LOCKED (Read-only)** |
| `public/models/peasant/textures/` | PNG | ~1 MB | Classmate textures | **LOCKED (Read-only)** |
| `public/models/cop/scene.gltf` | GLTF | 1.0 MB | Alternate avatar | **LOCKED (Read-only)** |
| `public/models/cop/scene.bin` | BIN | 11.7 MB | Alternate avatar buffers | **LOCKED (Read-only)** |
| `public/models/cop/textures/` | PNG | ~4 MB | Alternate avatar textures | **LOCKED (Read-only)** |
| `public/logo.jpg` | JPG | 144 KB | Vidhyadhirsti branding | **LOCKED (Read-only)** |
| `public/favicon.png` | PNG | 641 B | Favicon | **LOCKED (Read-only)** |

---

## 3. Protected 3D Scene Components (`src/components/world/`)

The following Three.js / React Three Fiber components represent the working 3D classroom scene and camera choreography. They must not be refactored, restyled, or swapped out:

- `src/components/world/Classroom.jsx`: Classroom model loader.
- `src/components/world/Teacher.jsx`: Teacher avatar rig, breathing animation, lip sync / talking bounce.
- `src/components/world/Students.jsx`: Classmate desk seating, hand-raising reaction triggers.
- `src/components/world/Whiteboard.jsx`: 3D classroom whiteboard mesh and text texture projection.
- `src/components/world/FPVCamera.jsx`: First-person perspective camera choreography, gentle headbob, mouse look, and gyro sync.
- `src/components/Experience.jsx`: Canvas setup, lighting, shadows, and environment layout.

---

## 4. Protected Visual & UI Components

The following UI components define the student classroom experience and visual style:

- `src/components/dashboard/Dashboard.jsx` & `Dashboard.css`: Kid-friendly lesson setup dashboard, teacher card selection, and classmate configuration.
- `src/components/hud/LessonHUD.jsx` & `Hud.css`: Classroom top/bottom HUD bars, captions, progress meter, and control buttons.
- `src/components/gesture/GesturePanel.jsx`, `GestureCursor.jsx`, & `GesturePanel.css`: Webcam gesture tracking preview and floating cursor.
- `src/components/whiteboard/ExcalidrawBoard.jsx` & `Board.css`: Synchronized whiteboard overlay and interactive MCQ surface.
- `src/components/whiteboard/ConceptPlayer.jsx` & `animations.jsx`: Animated concept visualizer components (`count`, `cycle`, `compare`, `spotlight`).
- `src/components/solar/`: Immersive Solar System mode components (`SolarSystem.jsx`, `SolarHUD.jsx`, `EyeBackground.jsx`, `GuidedTour.jsx`).
- Global styles: `src/App.css` and `src/index.css`.

---

## 5. Additive UI Policy for PS-1

Any newly introduced UI for HR26-AI-01:
1. **Must be additive**: Rendered as a separate modal, toggleable drawer, or educator inspector without breaking existing dashboard or classroom views.
2. **Non-intrusive**: Must not obscure the 3D canvas or classroom HUD during normal student learning.
3. **Consistent Theme**: Use dark glassmorphism and kid-friendly clean aesthetics consistent with `Hud.css` and `Dashboard.css`.
