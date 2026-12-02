import { useState, useEffect, useRef } from "react";
import { CURRICULUM, TEACHER_PRESETS, STUDENT_NAMES } from "../../data/curriculum";
import { useLessonStore } from "../../store/useLessonStore";
import { fetchLesson, seedGoldDemo } from "../../lib/api";
import { normalizeLessonPlan } from "../../lib/lessonNormalizer";
import { LearnerIntelligenceDashboardCard } from "../intelligence/LearnerIntelligenceDashboardCard";
import { useAuth } from "../../auth/useAuth";
import "./Dashboard.css";

// ─── 3D Floating Geometry Canvas ────────────────────────────────────────────
import { useEffect as useEff, useRef as useR } from "react";

function Geometry3D() {
  const mountRef = useR(null);
  useEff(() => {
    const el = mountRef.current;
    if (!el) return;
    let THREE;
    let renderer, scene, camera, raf;
    const objects = [];

    import("three").then((mod) => {
      THREE = mod;
      const w = el.clientWidth, h = el.clientHeight;
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(w, h);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      el.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
      camera.position.set(0, 0, 6);

      scene.add(new THREE.AmbientLight(0xffffff, 0.6));
      const d1 = new THREE.DirectionalLight(0xffffff, 1.4); d1.position.set(4,5,6); scene.add(d1);
      const d2 = new THREE.DirectionalLight(new THREE.Color("#E03622"), 0.5); d2.position.set(-4,-2,-4); scene.add(d2);

      const geos = [
        new THREE.OctahedronGeometry(0.8, 0),
        new THREE.TorusGeometry(0.7, 0.25, 16, 50),
        new THREE.IcosahedronGeometry(0.7, 0),
      ];
      const colors = ["#064E3B", "#E03622", "#047857"];
      const positions = [[-2.5, 0.5, 0], [2.5, -0.5, 0], [0, -1.8, -1]];

      geos.forEach((geo, i) => {
        const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colors[i]), roughness: 0.3, metalness: 0.55 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(...positions[i]);
        scene.add(mesh);

        const wireMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colors[i]), wireframe: true, transparent: true, opacity: 0.15 });
        const wire = new THREE.Mesh(geo.clone(), wireMat);
        wire.scale.setScalar(1.05);
        mesh.add(wire);
        objects.push(mesh);
      });

      const clock = new THREE.Clock();
      const animate = () => {
        raf = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();
        objects.forEach((m, i) => {
          m.rotation.x = t * (0.2 + i * 0.05);
          m.rotation.y = t * (0.3 + i * 0.04);
          m.position.y = positions[i][1] + Math.sin(t * 0.6 + i * 2) * 0.18;
        });
        renderer.render(scene, camera);
      };
      animate();
    });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (renderer) { renderer.dispose(); if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement); }
    };
  }, []);

  return <div ref={mountRef} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />;
}

// ─── Main Dashboard ──────────────────────────────────────────────────────────
export function Dashboard() {
  const { setConfig, setLesson, setPhase, isBlindMode, isEyeGazeMode, setLearningMode } = useLessonStore();
  const authData = useAuth();
  const { user, getAccessToken, logout } = authData || {};

  const [userName, setUserName] = useState(user?.displayName || "");
  const [classLevel, setClassLevel] = useState(user?.grade || 2);
  const [subject, setSubject] = useState("Science");
  const [topic, setTopic] = useState(CURRICULUM.Science.topics[2][0]);
  const [customDoubt, setCustomDoubt] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [demoSeeding, setDemoSeeding] = useState(false);
  const [demoStatus, setDemoStatus] = useState(null);
  const [publishedLessons, setPublishedLessons] = useState([]);

  useEffect(() => { if (user?.displayName && !userName) setUserName(user.displayName); }, [user, userName]);

  useEffect(() => {
    async function loadAssigned() {
      try {
        const token = getAccessToken ? getAccessToken() : null;
        const res = await fetch("/api/student/lessons", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.lessons) && data.lessons.length > 0) setPublishedLessons(data.lessons);
        }
      } catch {
        // Optional endpoint failure in offline mode
      }
    }
    loadAssigned();
  }, [getAccessToken]);

  const handleLaunchPublishedLesson = (pub) => {
    const plan = normalizeLessonPlan(pub.lesson_plan || { title: pub.topic || "Lesson" }, pub.topic || "Lesson");
    setConfig({ userName: userName.trim() || "Explorer", classLevel: pub.grade || classLevel, subject: pub.subject || subject, topic: pub.topic || topic, teacher: pub.teacher_config || TEACHER_PRESETS[0], studentNames: pub.student_names || STUDENT_NAMES.slice(0, pub.class_size || 4), customDoubt: "", sessionMinutes: pub.session_minutes || 20, breakEveryMinutes: pub.break_every_minutes || 10 });
    setLesson(plan);
    setPhase("intro");
  };

  const handleLoadGoldDemo = async () => {
    setDemoSeeding(true); setLoadError("");
    try {
      const res = await seedGoldDemo();
      setUserName("Aarav"); setClassLevel(4); setSubject("Science");
      setTopic("The Solar System 🪐");
      setDemoStatus({ sourceAnalysis: "NCERT 2023 (8 planets, authority 0.97) selected over Atlas 2004", prediction: "High Risk: Inner Terrestrial Planets (weak prerequisite: Gravity 0.28)", replanning: "Remediation inserted before Inner Planets — v1→v7", verdict: res.safetyVerdict || "NEEDS_REVIEW" });
    } catch (err) { setLoadError("Demo error: " + err.message); }
    finally { setDemoSeeding(false); }
  };

  const topics = CURRICULUM[subject].topics[classLevel];
  const pickSubject = (s) => { setSubject(s); setTopic(CURRICULUM[s].topics[classLevel][0]); };
  const pickClass = (c) => { setClassLevel(c); setTopic(CURRICULUM[subject].topics[c][0]); };

  const prefetchCacheRef = useRef(new Map());
  useEffect(() => {
    const configKey = `${classLevel}:${subject}:${topic}`;
    if (prefetchCacheRef.current.has(configKey)) return;
    const timer = setTimeout(async () => {
      try {
        const { data } = await fetchLesson({ userName: userName.trim() || "Explorer", classLevel, subject, topic, teacher: TEACHER_PRESETS[0], studentNames: STUDENT_NAMES.slice(0, 4), customDoubt: customDoubt.trim(), sessionMinutes: 20, breakEveryMinutes: 10 });
        if (data) prefetchCacheRef.current.set(configKey, normalizeLessonPlan(data, topic));
      } catch {
        // Optional endpoint failure in offline mode
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [classLevel, subject, topic, userName, customDoubt]);

  const enterClassroom = async () => {
    const doubtToSolve = customDoubt.trim();
    const config = { userName: userName.trim() || "Explorer", classLevel, subject, topic, teacher: TEACHER_PRESETS[0], studentNames: STUDENT_NAMES.slice(0, 4), customDoubt: doubtToSolve, sessionMinutes: 20, breakEveryMinutes: 10 };
    setCustomDoubt("");
    const configKey = `${classLevel}:${subject}:${topic}`;
    const prefetched = !doubtToSolve && prefetchCacheRef.current.get(configKey);
    if (prefetched) { setConfig(config); setLesson(normalizeLessonPlan(prefetched, topic)); setPhase("intro"); return; }
    setLoading(true); setLoadError(""); setConfig(config); setPhase("loading");
    try { const { data } = await fetchLesson(config); setLesson(normalizeLessonPlan(data, topic)); setPhase("intro"); }
    catch (err) { setLoading(false); setLoadError(err.message); setPhase("dashboard"); }
  };

  return (
    <div className="dashboard">
      {/* ── Background ── */}
      <div className="dash-bg">
        <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />
      </div>

      {/* ── 3D Hero strip ── */}
      <div style={{ position: "relative", height: 220, overflow: "hidden", background: "#022C22" }}>
        <Geometry3D />
        {/* Overlay text */}
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", zIndex: 2, pointerEvents: "none" }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "rgba(250,247,242,.5)", marginBottom: 8 }}>
            Direct Spatial Knowledge
          </div>
          <div style={{ fontFamily: "Outfit, sans-serif", fontSize: "clamp(1.8rem,5vw,2.8rem)", fontWeight: 900, color: "#FAF7F2", letterSpacing: "-.03em", lineHeight: 1.05 }}>
            Vidya<span style={{ fontFamily: "Instrument Serif,serif", fontStyle: "italic", fontWeight: 400, color: "#E03622" }}>Drishti</span>
          </div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(250,247,242,.45)", marginTop: 6, letterSpacing: ".04em" }}>
            3D Spatial AI Classroom · Classes 1–4
          </div>
        </div>
      </div>

      <main className="dash-page">
        {/* ── Hero info ── */}
        <header className="dash-hero" style={{ paddingTop: 28 }}>
          <div className="dash-logo">
            <img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti" />
          </div>
          <span className="dash-eyebrow">Direct 3D Spatial Perception · Touchless Learning</span>
          <h1>Set Up Today&apos;s <em>3D Class</em></h1>
          <p className="dash-sub">
            Pick your subject, choose a topic, and step into an AI-guided 3D spatial lesson — touchless gestures, multilingual voice, and peer companions included.
          </p>
          <div className="dash-usp-row">
            <span className="usp-chip">👁️ Direct 3D Perception</span>
            <span className="usp-chip">✋ Touchless Gesture Drishti</span>
            <span className="usp-chip">🧒 AI Classmate Peers</span>
            <span className="usp-chip">🗣️ 10 Indian Languages</span>
          </div>
        </header>

        {/* ── Setup Card ── */}
        <section className="dash-card">
          <h2>Configure Your Classroom</h2>

          {/* Accessibility & Learning Mode Selector */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            background: "rgba(6,78,59,0.06)",
            padding: "6px",
            borderRadius: "14px",
            marginBottom: "18px",
            flexWrap: "wrap",
          }}>
            <button
              type="button"
              onClick={() => setLearningMode("standard")}
              style={{
                flex: 1,
                minWidth: "110px",
                padding: "8px 10px",
                borderRadius: "10px",
                border: "none",
                background: !isBlindMode && !isEyeGazeMode ? "#064E3B" : "transparent",
                color: !isBlindMode && !isEyeGazeMode ? "#ffffff" : "#064E3B",
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              🎒 Standard 3D
            </button>
            <button
              type="button"
              onClick={() => setLearningMode("eyegaze")}
              style={{
                flex: 1,
                minWidth: "110px",
                padding: "8px 10px",
                borderRadius: "10px",
                border: "none",
                background: isEyeGazeMode ? "#4338ca" : "transparent",
                color: isEyeGazeMode ? "#ffffff" : "#4338ca",
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              👁️ Eye-Gaze (Dwell)
            </button>
            <button
              type="button"
              onClick={() => setLearningMode("blind")}
              style={{
                flex: 1,
                minWidth: "110px",
                padding: "8px 10px",
                borderRadius: "10px",
                border: "none",
                background: isBlindMode ? "#047857" : "transparent",
                color: isBlindMode ? "#ffffff" : "#047857",
                fontWeight: 700,
                fontSize: "12px",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              🦯 Blind Mode (Voice)
            </button>
          </div>

          {/* User pill */}
          {user && (
            <div className="user-pill">
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <span>🎒 <strong>{user.displayName || user.email}</strong></span>
                {user.grade && <span className="grade-badge">Class {user.grade}</span>}
              </div>
              {logout && <button className="signout-btn" type="button" onClick={logout}>Sign Out</button>}
            </div>
          )}

          {/* Teacher-published lessons */}
          {publishedLessons.length > 0 && (
            <div className="teacher-lessons-strip">
              <div className="strip-label">👩‍🏫 Lessons from Your Teacher ({publishedLessons.length})</div>
              {publishedLessons.map((l) => (
                <div className="lesson-row" key={l.id}>
                  <div>
                    <div className="lesson-title">{l.title}</div>
                    <div className="lesson-meta">{l.subject} · {l.topic} · Class {l.grade}</div>
                    {l.summary && <div className="lesson-meta" style={{ marginTop: 2 }}>{l.summary}</div>}
                  </div>
                  <button className="launch-btn" type="button" onClick={() => handleLaunchPublishedLesson(l)}>🚀 Start</button>
                </div>
              ))}
            </div>
          )}

          {/* Demo strip */}
          <div className="demo-strip">
            <div className="demo-strip-label">🏆 Quick-Start Demo</div>
            <p className="demo-strip-desc">
              One click loads Aarav, Class 4 · Science: The Solar System. The AI detects a gravity weakness and prepares remediation.
            </p>
            <button className="demo-btn" type="button" onClick={handleLoadGoldDemo} disabled={demoSeeding}>
              {demoSeeding ? "⚡ Setting up…" : "🚀 Load Demo Class"}
            </button>
            {demoStatus && (
              <div className="demo-status-box">
                <div><span className="status-badge" style={{ background: "rgba(6,78,59,.1)", color: "#064E3B" }}>📚 Textbook</span> {demoStatus.sourceAnalysis}</div>
                <div><span className="status-badge" style={{ background: "rgba(224,54,34,.1)", color: "#E03622" }}>🔮 Prediction</span> {demoStatus.prediction}</div>
                <div><span className="status-badge" style={{ background: "rgba(4,120,87,.1)", color: "#047857" }}>🛤 Replanning</span> {demoStatus.replanning}</div>
              </div>
            )}
          </div>

          {/* My name */}
          <div className="dash-section">
            <label>My Name</label>
            <input type="text" placeholder="Type your name so the teacher knows you!" value={userName} onChange={(e) => setUserName(e.target.value)} />
          </div>

          {/* Class level */}
          <div className="dash-section">
            <label>I Am in Class</label>
            <div className="pill-row">
              {[1, 2, 3, 4].map((c) => (
                <button key={c} className={c === classLevel ? "pill active" : "pill"} onClick={() => pickClass(c)}>Class {c}</button>
              ))}
            </div>
          </div>

          {/* Subject */}
          <div className="dash-section">
            <label>Subject</label>
            <div className="pill-row">
              {Object.keys(CURRICULUM).map((s) => (
                <button key={s} className={s === subject ? "pill active" : "pill"} onClick={() => pickSubject(s)}>
                  {CURRICULUM[s].emoji} {s}
                </button>
              ))}
            </div>
          </div>

          {/* Topic */}
          <div className="dash-section">
            <label>Today&apos;s Topic</label>
            <select value={topic} onChange={(e) => setTopic(e.target.value)}>
              {topics.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>

          {/* Custom doubt */}
          <div className="dash-section">
            <label>Anything you want solved on the board? (optional)</label>
            <input type="text" placeholder="e.g. Why does the moon change shape?" value={customDoubt} onChange={(e) => setCustomDoubt(e.target.value)} />
          </div>

          {loadError && <p className="dash-error">😕 {loadError} — is the AI server running?</p>}

          <button className="enter-btn" onClick={enterClassroom} disabled={loading}>
            {loading ? (<><span className="spinner" /> Preparing your classroom…</>) : "🚪 Enter 3D Classroom"}
          </button>
        </section>

        {/* Learner Intelligence Card */}
        <LearnerIntelligenceDashboardCard learnerId={userName.trim() || "Explorer"} />

        {/* Feature cards */}
        <section className="dash-features">
          <article className="feat">
            <span className="feat-emoji">🧑‍🏫</span>
            <h3>A Teacher Who Sees You</h3>
            <p>She pauses when you look away, calls you by name, and never moves on until your doubt is resolved.</p>
          </article>
          <article className="feat">
            <span className="feat-emoji">🖐</span>
            <h3>Touch Nothing, Control Everything</h3>
            <p>Point to move the cursor, join fingers to click, pinch to zoom the board, raise your hand to speak.</p>
          </article>
          <article className="feat">
            <span className="feat-emoji">🪐</span>
            <h3>Lessons You Can Step Inside</h3>
            <p>One tap turns the classroom into a living 3D solar system you can fly through — guided by voice.</p>
          </article>
        </section>

        {/* Footer */}
        <footer className="dash-footer">
          <div className="foot-grid">
            <div className="foot-brand">
              <div className="foot-logo-wrapper">
                <img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti" className="foot-logo-img" />
                <h4>Vidya<em>Drishti 3D</em></h4>
              </div>
              <p>Spatial 3D education for Classes 1–4. Direct visual perception, regional Indian voice AI, real-time touchless gestures — zero VR goggles, accessible and privacy-preserving.</p>
            </div>
            <div className="foot-col">
              <h5>Gestures</h5>
              <ul>
                <li>✋ Hold palm — ask a doubt</li>
                <li>🖐 Open palm — look around</li>
                <li>☝️ Point — move cursor</li>
                <li>✌️ Two fingers — click</li>
                <li>🤏 Pinch — zoom board</li>
              </ul>
            </div>
            <div className="foot-col">
              <h5>Inside Class</h5>
              <ul>
                <li>📚 AI-planned live lessons</li>
                <li>🙋 Classmates who ask questions</li>
                <li>📝 Self-writing whiteboard</li>
                <li>🧘 Enforced eye-rest breaks</li>
                <li>🪐 Immersive 3D modules</li>
              </ul>
            </div>
            <div className="foot-col">
              <h5>Powered By</h5>
              <ul>
                <li>Gemma 4 · lesson AI</li>
                <li>Three.js · React Three Fiber</li>
                <li>MediaPipe · edge vision</li>
                <li>Sarvam · Indian voices</li>
              </ul>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
