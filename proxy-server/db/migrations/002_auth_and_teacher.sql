-- Vidhyadhirsti — Migration 002: Auth, Profiles & Teacher Portal
-- Supabase Auth handles credential storage (auth.users).
-- This migration adds role profiles and teacher invitation system.

-- 1. User Profiles (one per auth.users row)
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
  display_name TEXT NOT NULL DEFAULT '',
  grade INTEGER CHECK (grade >= 1 AND grade <= 12),   -- students only
  class_section TEXT,                                  -- e.g. "3B"
  school TEXT,
  approved BOOLEAN NOT NULL DEFAULT TRUE,              -- teachers start FALSE until admin approves
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Teacher Invitations (one-time-use codes; admin creates, teacher uses during signup)
CREATE TABLE IF NOT EXISTS teacher_invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT NOT NULL UNIQUE,
  email TEXT,                    -- optional pre-assigned email
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  used_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON user_profiles(role);
CREATE INDEX IF NOT EXISTS idx_teacher_invitations_code ON teacher_invitations(code);

-- RLS
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_invitations ENABLE ROW LEVEL SECURITY;

-- Users can read their own profile; service role can read all
CREATE POLICY "Users read own profile"
  ON user_profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Service role full access on profiles"
  ON user_profiles FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role full access on invitations"
  ON teacher_invitations FOR ALL
  USING (true)
  WITH CHECK (true);
