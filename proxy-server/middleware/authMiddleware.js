/**
 * Vidhyadhirsti — Server-side Auth Middleware
 * Verifies Supabase JWT tokens and enforces role-based access control.
 * Missing, malformed, or unrecognized tokens are always rejected (401/403).
 */

const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const isRemoteAuthDisabled =
  process.env.NODE_ENV === 'test' || process.env.DISABLE_REMOTE_DB === 'true';

// Service-role client — only used server-side for profile lookups
let adminClient = null;
if (supabaseUrl && serviceKey && !isRemoteAuthDisabled) {
  adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
}

const DEMO_USERS = {
  student_demo_token: {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'demo@student.in',
    role: 'student',
    display_name: 'Demo Student',
    grade: 3,
    approved: true,
  },
  teacher_demo_token: {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'teacher@vidhyadrishti.org',
    role: 'teacher',
    display_name: 'Demo Teacher',
    grade: 3,
    approved: true,
  },
};

function isDemoAuthAllowed() {
  return process.env.ALLOW_DEMO_AUTH !== 'false';
}

/**
 * Extract and verify the Bearer JWT from the Authorization header.
 * Returns the decoded user object, or throws 401.
 */
async function verifyToken(authHeader) {
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    throw Object.assign(new Error('Authentication token required'), { statusCode: 401 });
  }

  const token = authHeader.slice(7).trim();
  if (!token || token === 'null' || token === 'undefined') {
    throw Object.assign(new Error('Invalid authentication token'), { statusCode: 401 });
  }

  // Explicit demo tokens allowed only when demo mode is enabled
  if (isDemoAuthAllowed() && Object.prototype.hasOwnProperty.call(DEMO_USERS, token)) {
    const demo = DEMO_USERS[token];
    return { id: demo.id, email: demo.email, isDemo: true, demoToken: token };
  }

  if (!adminClient) {
    throw Object.assign(new Error('Authentication provider not configured'), { statusCode: 401 });
  }

  // Verify real Supabase JWT
  const { data, error } = await adminClient.auth.getUser(token);
  if (error || !data?.user) {
    throw Object.assign(new Error('Invalid or expired token'), { statusCode: 401 });
  }
  return data.user;
}

/**
 * Fetch the user_profiles row for a given auth user id.
 */
async function getUserProfile(userId) {
  const demoMatch = Object.values(DEMO_USERS).find((u) => u.id === userId);
  if (demoMatch && isDemoAuthAllowed()) {
    return {
      id: demoMatch.id,
      role: demoMatch.role,
      display_name: demoMatch.display_name,
      grade: demoMatch.grade,
      approved: demoMatch.approved,
    };
  }

  if (!adminClient) return null;
  const { data, error } = await adminClient
    .from('user_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) return null;
  return data;
}

/**
 * Middleware: require a valid authenticated session.
 * Attaches req.authUser and req.userProfile.
 */
async function requireAuth(req, res, next) {
  try {
    const user = await verifyToken(req.headers.authorization);
    const profile = await getUserProfile(user.id);
    if (!profile) {
      return res.status(403).json({ error: 'User profile not found.' });
    }
    req.authUser = user;
    req.userProfile = profile;
    next();
  } catch (err) {
    return res.status(err.statusCode || 401).json({ error: err.message });
  }
}

/**
 * Middleware: require teacher or admin role with approved=true.
 */
async function requireTeacher(req, res, next) {
  try {
    const user = await verifyToken(req.headers.authorization);
    const profile = await getUserProfile(user.id);

    if (!profile) {
      return res.status(403).json({ error: 'User profile not found.' });
    }
    if (!['teacher', 'admin'].includes(profile.role)) {
      return res.status(403).json({ error: 'Teacher access required.' });
    }
    if (!profile.approved) {
      return res.status(403).json({ error: 'Your teacher account is pending admin approval.' });
    }

    req.authUser = user;
    req.userProfile = profile;
    next();
  } catch (err) {
    return res.status(err.statusCode || 401).json({ error: err.message });
  }
}

/**
 * Middleware: require admin role.
 */
async function requireAdmin(req, res, next) {
  try {
    const user = await verifyToken(req.headers.authorization);
    const profile = await getUserProfile(user.id);
    if (!profile || profile.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    req.authUser = user;
    req.userProfile = profile;
    next();
  } catch (err) {
    return res.status(err.statusCode || 401).json({ error: err.message });
  }
}

module.exports = { requireAuth, requireTeacher, requireAdmin, verifyToken, getUserProfile };
