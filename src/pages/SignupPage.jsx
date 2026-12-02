import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import './AuthPage.css';

export function SignupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signupStudent, signupTeacher, isAuthenticated, isTeacher } = useAuth();

  const initialRole = searchParams.get('role') === 'teacher' ? 'teacher' : 'student';
  const [role, setRole] = useState(initialRole);

  const [form, setForm] = useState({
    email: '', password: '', confirmPassword: '',
    displayName: '', grade: '', classSection: '', school: '', inviteCode: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated) navigate(isTeacher ? '/teacher' : '/', { replace: true });
  }, [isAuthenticated, isTeacher, navigate]);

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }));

  const validate = () => {
    if (!form.displayName.trim()) return 'Please enter your full name.';
    if (!form.email.trim()) return 'Email address is required.';
    if (!/\S+@\S+\.\S+/.test(form.email)) return 'Please enter a valid email address.';
    if (form.password.length < 8) return 'Password must be at least 8 characters.';
    if (form.password !== form.confirmPassword) return 'Passwords do not match.';
    if (role === 'teacher' && !form.inviteCode.trim()) return 'Invitation code is required for teacher registration.';
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setSuccess('');
    const validationError = validate();
    if (validationError) { setError(validationError); return; }
    setLoading(true);
    try {
      if (role === 'student') {
        await signupStudent({
          email: form.email.trim(), password: form.password,
          displayName: form.displayName.trim(),
          grade: form.grade ? parseInt(form.grade) : null,
          classSection: form.classSection.trim(), school: form.school.trim(),
        });
        setSuccess('Account created! Welcome to VidyaDrishti 3D 🎉');
        setTimeout(() => navigate('/', { replace: true }), 1500);
      } else {
        await signupTeacher({
          email: form.email.trim(), password: form.password,
          displayName: form.displayName.trim(),
          school: form.school.trim(), inviteCode: form.inviteCode.trim(),
        });
        setSuccess('Teacher account created! Redirecting to your portal…');
        setTimeout(() => navigate('/teacher', { replace: true }), 1500);
      }
    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-page">
      <div className="dash-bg">
        <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />
      </div>

      <div className="auth-card" style={{ maxWidth: 480 }}>
        <Link to="http://localhost:5174" className="back-link">← Back to Home</Link>

        {/* Logo */}
        <div className="auth-logo">
          <div className="auth-logo-icon"><img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti" /></div>
          <div className="auth-logo-name">Vidya<span>Drishti</span> 3D</div>
          <div className="auth-logo-sub">Spatial AI Classroom</div>
        </div>

        <h2 className="auth-title">Create Account</h2>

        {/* Role picker */}
        <div className="role-row" style={{ marginBottom: 20 }}>
          <div className={`role-card${role === 'student' ? ' selected' : ''}`} onClick={() => setRole('student')}>
            <div className="role-icon">🎒</div>
            <div className="role-label">I&apos;m a Student</div>
            <div className="role-desc">Classes 1–4 · 3D Spatial Learner</div>
          </div>
          <div className={`role-card${role === 'teacher' ? ' selected' : ''}`} onClick={() => setRole('teacher')}>
            <div className="role-icon">👩‍🏫</div>
            <div className="role-label">I&apos;m a Teacher</div>
            <div className="role-desc">Educator · Invite Code Required</div>
          </div>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {error && <div className="form-error" role="alert">{error}</div>}
          {success && (
            <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(6,78,59,.08)', border: '1px solid rgba(6,78,59,.2)', color: '#064E3B', fontSize: 13, fontWeight: 600 }}>
              ✅ {success}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input type="text" className="form-input" placeholder={role === 'teacher' ? 'Ms. Ananya Sharma' : 'Aarav Kumar'}
              value={form.displayName} onChange={set('displayName')} required />
          </div>

          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input type="email" className="form-input" placeholder="name@school.edu"
              value={form.email} onChange={set('email')} autoComplete="email" required />
          </div>

          {role === 'student' && (
            <>
              <div className="form-group">
                <label className="form-label">Class / Grade</label>
                <div className="grade-pills">
                  {[1,2,3,4].map(g => (
                    <button key={g} type="button"
                      className={`grade-pill${form.grade === String(g) ? ' active' : ''}`}
                      onClick={() => setForm(f => ({ ...f, grade: String(g) }))}>
                      Class {g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">School Name (optional)</label>
                <input type="text" className="form-input" placeholder="Delhi Public School" value={form.school} onChange={set('school')} />
              </div>
            </>
          )}

          {role === 'teacher' && (
            <>
              <div className="form-group">
                <label className="form-label">School Name</label>
                <input type="text" className="form-input" placeholder="Your school name" value={form.school} onChange={set('school')} />
              </div>
              <div className="form-group">
                <label className="form-label">Invitation Code</label>
                <input type="text" className="form-input" placeholder="Provided by your institution"
                  value={form.inviteCode} onChange={set('inviteCode')} required />
              </div>
            </>
          )}

          <div className="form-group">
            <label className="form-label">Password</label>
            <input type="password" className="form-input" placeholder="Min. 8 characters"
              value={form.password} onChange={set('password')} autoComplete="new-password" required />
          </div>

          <div className="form-group">
            <label className="form-label">Confirm Password</label>
            <input type="password" className="form-input" placeholder="Repeat password"
              value={form.confirmPassword} onChange={set('confirmPassword')} autoComplete="new-password" required />
          </div>

          <button type="submit" className="btn-auth-submit" id="signup-submit-btn" disabled={loading}>
            {loading ? 'Creating account…' : `Create ${role === 'teacher' ? 'Teacher' : 'Student'} Account →`}
          </button>
        </form>

        <div className="auth-footer">
          <p>Already have an account? <Link to="/login">Sign in</Link></p>
        </div>
      </div>
    </div>
  );
}
