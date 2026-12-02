/**
 * Vidhyadhirsti — Auth Routes
 * POST /api/auth/signup        — create student account (public)
 * POST /api/auth/login         — login (returns Supabase session)
 * POST /api/auth/teacher-signup — create teacher account (requires invite code)
 * POST /api/auth/create-invite — admin only, generate teacher invite code
 * GET  /api/auth/me            — get current user profile
 * POST /api/auth/logout        — revoke session
 */

const express = require('express');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { requireAdmin, requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.SUPABASE_ANON_KEY || serviceKey; // fallback for dev

let adminClient = null;
if (supabaseUrl && serviceKey) {
  adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
}

function ensureSupabase(res) {
  if (!adminClient) {
    res.status(503).json({ error: 'Authentication service not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.' });
    return false;
  }
  return true;
}

// ─── POST /api/auth/signup ────────────────────────────────────────────────────
// Public. Creates a student account.
router.post('/signup', async (req, res) => {
  if (!ensureSupabase(res)) return;
  const { email, password, displayName, grade, classSection, school } = req.body || {};

  if (!email || !password || !displayName) {
    return res.status(400).json({ error: 'email, password, and displayName are required.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }
  if (grade && (grade < 1 || grade > 12)) {
    return res.status(400).json({ error: 'grade must be between 1 and 12.' });
  }

  try {
    // Create auth user
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // auto-confirm for dev; set false in production
      user_metadata: { display_name: displayName, role: 'student' },
    });
    if (authError) {
      return res.status(400).json({ error: authError.message });
    }

    const userId = authData.user.id;

    // Create user_profiles row
    const { error: profileError } = await adminClient.from('user_profiles').insert({
      id: userId,
      role: 'student',
      display_name: displayName,
      grade: grade || null,
      class_section: classSection || null,
      school: school || null,
      approved: true,
    });
    if (profileError) {
      console.warn('[Auth] Profile insert failed:', profileError.message);
      // Don't fail signup — profile can be recreated
    }

    return res.status(201).json({
      message: 'Student account created successfully.',
      userId,
      role: 'student',
    });
  } catch (err) {
    console.error('[Auth /signup]', err);
    return res.status(500).json({ error: 'Signup failed. Please try again.' });
  }
});

// ─── POST /api/auth/teacher-signup ───────────────────────────────────────────
// Requires a valid teacher invite code. Creates teacher account (approved=false until admin approves).
router.post('/teacher-signup', async (req, res) => {
  if (!ensureSupabase(res)) return;
  const { email, password, displayName, inviteCode, school } = req.body || {};

  if (!email || !password || !displayName || !inviteCode) {
    return res.status(400).json({ error: 'email, password, displayName, and inviteCode are required.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  try {
    // Validate invite code
    const { data: invite, error: inviteError } = await adminClient
      .from('teacher_invitations')
      .select('*')
      .eq('code', inviteCode.trim().toUpperCase())
      .maybeSingle();

    if (inviteError || !invite) {
      return res.status(400).json({ error: 'Invalid invitation code.' });
    }
    if (invite.used_by) {
      return res.status(400).json({ error: 'This invitation code has already been used.' });
    }
    if (new Date(invite.expires_at) < new Date()) {
      return res.status(400).json({ error: 'This invitation code has expired.' });
    }
    if (invite.email && invite.email.toLowerCase() !== email.toLowerCase()) {
      return res.status(400).json({ error: 'This invitation code is for a different email address.' });
    }

    // Create auth user
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName, role: 'teacher' },
    });
    if (authError) {
      return res.status(400).json({ error: authError.message });
    }

    const userId = authData.user.id;

    // Create profile — approved=true (invite code is the approval mechanism)
    await adminClient.from('user_profiles').insert({
      id: userId,
      role: 'teacher',
      display_name: displayName,
      school: school || null,
      approved: true,
    });

    // Mark invite as used
    await adminClient.from('teacher_invitations').update({
      used_by: userId,
      used_at: new Date().toISOString(),
    }).eq('id', invite.id);

    return res.status(201).json({
      message: 'Teacher account created successfully.',
      userId,
      role: 'teacher',
    });
  } catch (err) {
    console.error('[Auth /teacher-signup]', err);
    return res.status(500).json({ error: 'Teacher signup failed. Please try again.' });
  }
});

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
// Returns session tokens. The frontend will use these to call Supabase directly.
router.post('/login', async (req, res) => {
  if (!ensureSupabase(res)) return;
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required.' });
  }

  try {
    // Create an anon client to sign in (preserves proper JWT scoping)
    const anonClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
    const { data, error } = await anonClient.auth.signInWithPassword({ email, password });
    if (error) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Fetch profile
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('role, display_name, grade, approved')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profile && !profile.approved) {
      return res.status(403).json({ error: 'Your account is pending admin approval.' });
    }

    return res.json({
      session: data.session,
      user: {
        id: data.user.id,
        email: data.user.email,
        role: profile?.role || 'student',
        displayName: profile?.display_name || data.user.email,
        grade: profile?.grade || null,
      },
    });
  } catch (err) {
    console.error('[Auth /login]', err);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get('/me', requireAuth, async (req, res) => {
  const p = req.userProfile;
  return res.json({
    id: req.authUser.id,
    email: req.authUser.email,
    role: p?.role || 'student',
    displayName: p?.display_name || req.authUser.email,
    grade: p?.grade || null,
    approved: p?.approved ?? true,
  });
});

// ─── POST /api/auth/create-invite ────────────────────────────────────────────
// Admin only. Creates a teacher invite code.
router.post('/create-invite', requireAdmin, async (req, res) => {
  if (!ensureSupabase(res)) return;
  const { email, expiresInDays = 7 } = req.body || {};

  try {
    const code = crypto.randomBytes(4).toString('hex').toUpperCase(); // e.g. "A3F2C1D8"
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await adminClient.from('teacher_invitations').insert({
      code,
      email: email || null,
      created_by: req.authUser.id,
      expires_at: expiresAt,
    }).select().single();

    if (error) return res.status(500).json({ error: error.message });

    return res.status(201).json({
      message: 'Teacher invitation created.',
      code,
      expiresAt,
      email: email || null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
