import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { useLessonStore } from '../store/useLessonStore';
import { pickVoice } from '../lib/tts';
import './AuthPage.css';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, loginAsGuest, isAuthenticated, isTeacher } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated) navigate(isTeacher ? '/teacher' : '/', { replace: true });
  }, [isAuthenticated, isTeacher, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) { setError('Please enter your email and password.'); return; }
    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      navigate(user.role === 'teacher' || user.role === 'admin' ? '/teacher' : '/', { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-page">
      <div className="dash-bg">
        <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />
      </div>

      <div className="auth-card">
        <Link to="http://localhost:5174" className="back-link">← Back to Home</Link>

        {/* Logo */}
        <div className="auth-logo">
          <div className="auth-logo-icon"><img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti" /></div>
          <div className="auth-logo-name">Vidya<span>Drishti</span> 3D</div>
          <div className="auth-logo-sub">Spatial AI Classroom</div>
        </div>

        <h2 className="auth-title">Welcome Back</h2>

        <form className="auth-form" onSubmit={handleSubmit}>
          {error && <div className="form-error" role="alert">{error}</div>}

          <div className="form-group">
            <label className="form-label" htmlFor="login-email">Email Address</label>
            <input id="login-email" type="email" className="form-input" placeholder="name@school.edu"
              value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">Password</label>
            <input id="login-password" type="password" className="form-input" placeholder="••••••••"
              value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
          </div>

          <button type="submit" className="btn-auth-submit" id="login-submit-btn" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign In →'}
          </button>
        </form>

        {/* Demo access */}
        <div className="auth-demo-box">
          <div className="auth-demo-divider"><span>Instant Demo Access</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
            <button type="button" className="auth-demo-btn"
              onClick={() => { loginAsGuest('teacher'); navigate('/teacher', { replace: true }); }}>
              👩‍🏫 Teacher Portal
            </button>
            <button type="button" className="auth-demo-btn"
              onClick={() => { 
                useLessonStore.getState().setLearningMode('standard');
                loginAsGuest('student'); 
                navigate('/', { replace: true }); 
              }}>
              🎒 Student Mode
            </button>
          </div>
          <button
            type="button"
            className="auth-demo-btn blind-access-btn"
            id="blind-student-login-btn"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              padding: '11px 16px',
              background: 'linear-gradient(135deg, #064e3b 0%, #047857 100%)',
              color: '#ffffff',
              border: '2px solid #34d399',
              borderRadius: '12px',
              fontWeight: '700',
              fontSize: '13px',
              boxShadow: '0 4px 14px rgba(6, 78, 59, 0.35)',
              cursor: 'pointer',
              marginBottom: '8px',
              transition: 'all 0.2s ease',
            }}
            onClick={() => {
              useLessonStore.getState().setLearningMode('blind');
              loginAsGuest('student');
              navigate('/', { replace: true });
            }}
            title="Press to enter full voice-guided classroom with automatic doubt listening"
          >
            <span>🦯</span>
            <span>Blind Student Accessible Mode (Voice-First)</span>
            <span style={{ fontSize: '11px', background: 'rgba(255,255,255,0.2)', padding: '2px 6px', borderRadius: '4px' }}>Auto Mic</span>
          </button>

          <button
            type="button"
            className="auth-demo-btn eyegaze-access-btn"
            id="eyegaze-student-login-btn"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              padding: '11px 16px',
              background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
              color: '#ffffff',
              border: '2px solid #818cf8',
              borderRadius: '12px',
              fontWeight: '700',
              fontSize: '13px',
              boxShadow: '0 4px 14px rgba(49, 46, 129, 0.35)',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            onClick={() => {
              useLessonStore.getState().setBlindMode(false);
              useLessonStore.getState().setEyeGazeMode(true);
              loginAsGuest('student');
              // Audio announcement for immobility student
              if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                const u = new SpeechSynthesisUtterance("Entering Mobility Accessible Eye Gaze Classroom Mode. Calibration and hands-free dwell selection ready.");
                u.rate = 0.95;
                u.pitch = 1.1;
                u.lang = "en-IN";
                const v = pickVoice("female");
                if (v) u.voice = v;
                window.speechSynthesis.speak(u);
              }
              navigate('/', { replace: true });
            }}
            title="Press to enter hands-free eye-gaze tracking and dwell selection mode"
          >
            <span>👁️</span>
            <span>Mobility Impaired Mode (Eye Gaze & Dwell)</span>
            <span style={{ fontSize: '11px', background: 'rgba(255,255,255,0.2)', padding: '2px 6px', borderRadius: '4px' }}>Dwell Click</span>
          </button>
        </div>

        <div className="auth-footer">
          <p>Don&apos;t have an account? <Link to="/signup">Create one free</Link></p>
          <p>Are you a teacher? <Link to="/signup?role=teacher">Teacher registration</Link></p>
        </div>
      </div>
    </div>
  );
}
