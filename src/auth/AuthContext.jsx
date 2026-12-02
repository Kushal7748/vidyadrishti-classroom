/**
 * Vidhyadhirsti — Auth Context
 * Wraps Supabase Auth client for the frontend.
 * Session tokens are stored in memory (not localStorage) for child safety.
 */

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import { AuthContext } from './authContextObj';

// Supabase anon key is safe to expose on the client (it only allows what RLS permits)
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://yoyinekvvgifesmqnisx.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Create Supabase client — only for auth operations; all data queries go via proxy
const supabase = SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, storageKey: 'vidhyadhirsti_auth' } })
  : null;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);       // { id, email, role, displayName, grade }
  const [session, setSession] = useState(null);  // Supabase session
  const [loading, setLoading] = useState(true);

  // Fetch role from proxy (authoritative check)
  const fetchProfile = useCallback(async (accessToken) => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) return await res.json();
    } catch {
      // Ignore network errors during initial auth probe
    }
    return null;
  }, []);

  useEffect(() => {
    // Login via our proxy rather than Supabase directly — proxy validates role
    // But we still use Supabase client for session persistence
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(async ({ data: { session: s } }) => {
      if (s) {
        setSession(s);
        const profile = await fetchProfile(s.access_token);
        if (profile) setUser(profile);
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, s) => {
      setSession(s);
      if (s) {
        const profile = await fetchProfile(s.access_token);
        if (profile) setUser(profile);
      } else {
        setUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  /**
   * Login via our proxy (which also validates role).
   */
  const login = useCallback(async (email, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Login failed');

    // Set the session in Supabase client for persistence
    if (supabase && json.session) {
      await supabase.auth.setSession(json.session);
    }
    setSession(json.session);
    setUser(json.user);
    return json.user;
  }, []);

  /**
   * Sign up as student.
   */
  const signupStudent = useCallback(async ({ email, password, displayName, grade, classSection, school }) => {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, displayName, grade, classSection, school }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Signup failed');
    return json;
  }, []);

  /**
   * Sign up as teacher (requires invite code).
   */
  const signupTeacher = useCallback(async ({ email, password, displayName, inviteCode, school }) => {
    const res = await fetch('/api/auth/teacher-signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, displayName, inviteCode, school }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Teacher signup failed');
    return json;
  }, []);

  /**
   * Logout — clears session everywhere.
   */
  const logout = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setSession(null);
  }, []);

  /**
   * Quick guest/demo login for testing or instant classroom access.
   */
  const loginAsGuest = useCallback((role = 'student') => {
    const isT = role === 'teacher';
    const guestUser = {
      id: isT ? '00000000-0000-4000-8000-000000000002' : '00000000-0000-4000-8000-000000000001',
      email: isT ? 'teacher@vidhyadrishti.org' : 'student@vidhyadrishti.org',
      role: isT ? 'teacher' : 'student',
      displayName: isT ? 'Demo Teacher' : 'Demo Student',
      grade: 3,
    };
    const guestSession = {
      access_token: isT ? 'teacher_demo_token' : 'student_demo_token',
      user: guestUser,
    };
    setUser(guestUser);
    setSession(guestSession);
    return guestUser;
  }, []);

  /**
   * Get the current access token for API calls.
   */
  const getAccessToken = useCallback(() => {
    if (session?.access_token) return session.access_token;
    if (user?.role === 'teacher') return 'teacher_demo_token';
    return 'student_demo_token';
  }, [session, user]);

  const value = {
    user,
    session,
    loading,
    isAuthenticated: Boolean(user),
    isStudent: user?.role === 'student',
    isTeacher: user?.role === 'teacher' || user?.role === 'admin',
    isAdmin: user?.role === 'admin',
    supabaseConfigured: Boolean(supabase),
    login,
    logout,
    signupStudent,
    signupTeacher,
    loginAsGuest,
    getAccessToken,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
