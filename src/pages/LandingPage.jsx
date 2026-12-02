/**
 * VidyaDrishti 3D — Landing Page
 * Direct 3D Spatial Perception entry point with Login and Sign Up CTAs.
 */

import { useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import './LandingPage.css';

export function LandingPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isTeacher, loginAsGuest } = useAuth();
  const canvasRef = useRef(null);

  // Redirect if already logged in
  useEffect(() => {
    if (isAuthenticated) {
      navigate(isTeacher ? '/teacher' : '/classroom', { replace: true });
    }
  }, [isAuthenticated, isTeacher, navigate]);

  // Sacred particle background
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles = Array.from({ length: 60 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 2 + 1,
      dx: (Math.random() - 0.5) * 0.4,
      dy: (Math.random() - 0.5) * 0.4,
      color: Math.random() > 0.4 ? 'rgba(224, 54, 34, 0.4)' : 'rgba(6, 78, 59, 0.3)',
    }));

    let animId;
    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        p.x += p.dx; p.y += p.dy;
        if (p.x < 0 || p.x > canvas.width) p.dx *= -1;
        if (p.y < 0 || p.y > canvas.height) p.dy *= -1;
      });
      animId = requestAnimationFrame(draw);
    }
    draw();

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', handleResize); };
  }, []);

  return (
    <div className="landing-root">
      <canvas ref={canvasRef} className="landing-canvas" />

      {/* Header */}
      <header className="landing-header">
        <div className="landing-logo">
          <img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti" className="landing-logo-img" />
          <span className="landing-logo-text">Vidya<span>Drishti</span></span>
        </div>
        <nav className="landing-nav">
          <Link to="/login" className="btn-ghost">Sign In</Link>
          <Link to="/signup" className="btn-primary-sm">Get Started</Link>
        </nav>
      </header>

      {/* Hero */}
      <main className="landing-hero">
        <div className="landing-badge">Direct 3D Spatial Perception</div>

        <h1 className="landing-headline">
          Living 3D Classrooms<br />
          <span className="landing-gradient-text">For Every Young Explorer</span>
        </h1>

        <p className="landing-sub">
          Step beyond flat textbooks into interactive 3D spatial concepts.<br />
          Multi-agent AI tutoring, touchless gesture vision, and 10 Indian regional languages.
        </p>

        <div className="landing-cta-group">
          <Link to="/signup" className="btn-hero-primary" id="landing-student-cta">
            🚀 Enter 3D Classroom
          </Link>
          <Link to="/login?role=teacher" className="btn-hero-secondary" id="landing-teacher-cta">
            👩‍🏫 Teacher Portal
          </Link>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '0.9rem 1.6rem', borderRadius: '999px', fontSize: '0.95rem', fontWeight: 700 }}
            onClick={() => {
              loginAsGuest('student');
              navigate('/classroom');
            }}
            id="landing-quick-demo-cta"
          >
            ⚡ Quick Demo Mode
          </button>
        </div>

        <div className="landing-stats">
          <div className="stat-chip">📚 Classes 1–4</div>
          <div className="stat-chip">🪐 3D WebGL Space</div>
          <div className="stat-chip">✋ Touchless Gestures</div>
          <div className="stat-chip">🗣️ 10 Indian Languages</div>
        </div>
      </main>

      {/* Features */}
      <section className="landing-features">
        <div className="feature-card">
          <div className="feature-icon">🪐</div>
          <h3>Living 3D Models</h3>
          <p>From the solar system to atomic structures, orbit and manipulate concepts right before your eyes.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">✋</div>
          <h3>Touchless Gesture Vision</h3>
          <p>Raise your real hand to ask a question. Point, zoom, and inspect without touching a keyboard or mouse.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">🧠</div>
          <h3>Gemma 4 Multi-Agent Tutoring</h3>
          <p>Live teacher dialogue, AI classmate peers, and synchronous interactive 3D whiteboard resolution.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">👩‍🏫</div>
          <h3>Educator Mission Control</h3>
          <p>Curriculum authoring, student engagement telemetry, and verified lesson orchestration.</p>
        </div>
      </section>

      <footer className="landing-footer">
        <p>© 2026 VidyaDrishti 3D · Direct Spatial Learning</p>
      </footer>
    </div>
  );
}
