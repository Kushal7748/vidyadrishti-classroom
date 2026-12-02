/**
 * Vidhyadhirsti — App Router
 * Wraps the existing App.jsx with role-based routing.
 * - No auth → Landing page with Login / Sign Up
 * - student → existing Dashboard + 3D Classroom (unchanged)
 * - teacher/admin → Teacher Dashboard
 *
 * IMPORTANT: The existing App component is used AS-IS for students.
 * We only add a routing wrapper layer above it.
 */

import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { useAuth } from '../auth/useAuth';

// Pages — lazy load to keep initial bundle small
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { SignupPage } from '../pages/SignupPage';
import { TeacherDashboard } from '../pages/teacher/TeacherDashboard';

// The existing student app (unchanged)
import App from '../App';

/** Spinner shown during auth session restore */
function AuthLoadingScreen() {
  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: '#FAF7F2',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      color: '#022C22', fontFamily: "'Plus Jakarta Sans', sans-serif",
    }}>
      <div style={{
        width: 64, height: 64, borderRadius: 20,
        overflow: 'hidden',
        boxShadow: '0 8px 24px rgba(224,54,34,0.3)',
        marginBottom: 16
      }}>
        <img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, marginBottom: 4, color: '#022C22', letterSpacing: '-0.02em' }}>
        Vidya<span style={{ color: '#E03622' }}>Drishti</span> 3D
      </div>
      <div style={{ fontSize: 12, color: '#065F46', fontWeight: 600, letterSpacing: '0.05em' }}>
        Initializing 3D Spatial Environment…
      </div>
      <div style={{
        marginTop: 24, width: 36, height: 36,
        border: '3px solid rgba(6,78,59,0.15)',
        borderTop: '3px solid #E03622',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
      }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

/** Redirects to correct home based on role */
function RoleRedirect() {
  const { user, isTeacher } = useAuth();
  if (!user) return <Navigate to="/" replace />;
  if (isTeacher) return <Navigate to="/teacher" replace />;
  return <Navigate to="/" replace />;
}

/** Guard: requires teacher role specifically */
function RequireTeacher({ children }) {
  const { isAuthenticated, isTeacher, loading } = useAuth();
  if (loading) return <AuthLoadingScreen />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isTeacher) return <Navigate to="/" replace />;
  return children;
}

/** Inner router — uses useAuth */
function RouterInner() {
  const { loading } = useAuth();

  if (loading) return <AuthLoadingScreen />;

  return (
    <Routes>
      {/* Student classroom & setup dashboard — default root with zero changes */}
      <Route path="/" element={<App />} />
      <Route path="/classroom" element={<App />} />

      {/* Auth routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      {/* Role-based redirect after login */}
      <Route path="/home" element={<RoleRedirect />} />

      {/* Teacher dashboard — all sub-routes handled inside TeacherDashboard */}
      <Route
        path="/teacher/*"
        element={
          <RequireTeacher>
            <TeacherDashboard />
          </RequireTeacher>
        }
      />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RouterInner />
      </AuthProvider>
    </BrowserRouter>
  );
}
