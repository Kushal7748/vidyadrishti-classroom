-- Vidhyadhirsti — Supabase Postgres Schema Migration
-- Migration: 001_initial_schema.sql
-- Enables persistent learner intelligence, concept graph, predictions, and knowledge trust.

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Learners
CREATE TABLE IF NOT EXISTS learners (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade >= 1 AND grade <= 12),
  language TEXT DEFAULT 'en-IN',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Learner Preferences
CREATE TABLE IF NOT EXISTS learner_preferences (
  learner_id TEXT PRIMARY KEY REFERENCES learners(id) ON DELETE CASCADE,
  preferred_modes JSONB NOT NULL DEFAULT '["visual", "step_by_step"]'::jsonb,
  pace TEXT NOT NULL DEFAULT 'standard' CHECK (pace IN ('slow', 'standard', 'accelerated')),
  voice_enabled BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Concepts
CREATE TABLE IF NOT EXISTS concepts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade INTEGER NOT NULL,
  difficulty TEXT DEFAULT 'medium' CHECK (difficulty IN ('introductory', 'easy', 'medium', 'advanced')),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- 4. Concept Edges (Curriculum Dependency Graph)
CREATE TABLE IF NOT EXISTS concept_edges (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  from_concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  to_concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL CHECK (relationship_type IN ('prerequisite', 'reinforces', 'extends', 'analogous_to')),
  weight NUMERIC(3, 2) DEFAULT 1.00 CHECK (weight >= 0 AND weight <= 1.00),
  UNIQUE (from_concept_id, to_concept_id, relationship_type)
);

-- 5. Evidence Events (Observable learning actions)
CREATE TABLE IF NOT EXISTS evidence_events (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'quiz_answer',
    'doubt_asked',
    'reexplanation_requested',
    'gaze_attention_loss',
    'break_compliance',
    'gesture_raised_hand',
    'verbal_response'
  )),
  value JSONB NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Learner Concepts (Persistent mastery states)
CREATE TABLE IF NOT EXISTS learner_concepts (
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  mastery NUMERIC(3, 2) NOT NULL DEFAULT 0.50 CHECK (mastery >= 0 AND mastery <= 1.00),
  confidence NUMERIC(3, 2) NOT NULL DEFAULT 0.50 CHECK (confidence >= 0 AND confidence <= 1.00),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  correct INTEGER NOT NULL DEFAULT 0 CHECK (correct >= 0),
  errors INTEGER NOT NULL DEFAULT 0 CHECK (errors >= 0),
  wrong_streak INTEGER NOT NULL DEFAULT 0 CHECK (wrong_streak >= 0),
  last_seen TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (learner_id, concept_id)
);

-- 7. Predictions (Future-gap predictor output)
CREATE TABLE IF NOT EXISTS predictions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  predicted_risk TEXT NOT NULL CHECK (predicted_risk IN ('low', 'moderate', 'high', 'critical')),
  failure_probability NUMERIC(3, 2) NOT NULL CHECK (failure_probability >= 0 AND failure_probability <= 1.00),
  prerequisite_gap_concept_ids JSONB DEFAULT '[]'::jsonb,
  rationale TEXT NOT NULL,
  recommended_action TEXT DEFAULT 'none' CHECK (recommended_action IN (
    'insert_prerequisite', 'slow_pace', 'visual_scaffold', 'peer_modeling', 'none'
  )),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Sources
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('textbook', 'curriculum_doc', 'web_article', 'teacher_note', 'wiki')),
  version_date TIMESTAMPTZ,
  authority NUMERIC(3, 2) NOT NULL DEFAULT 0.80 CHECK (authority >= 0 AND authority <= 1.00),
  educator_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (educator_status IN (
    'approved', 'pending_review', 'rejected', 'provisional'
  )),
  content_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Source Claims
CREATE TABLE IF NOT EXISTS source_claims (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  claim_key TEXT NOT NULL,
  claim_text TEXT NOT NULL,
  page_or_location TEXT,
  model_confidence NUMERIC(3, 2) DEFAULT 0.90 CHECK (model_confidence >= 0 AND model_confidence <= 1.00)
);

-- 10. Conflict Groups
CREATE TABLE IF NOT EXISTS conflict_groups (
  id TEXT PRIMARY KEY,
  claim_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unresolved' CHECK (status IN (
    'unresolved', 'resolved_by_authority', 'resolved_by_recency', 'locked_by_teacher'
  )),
  decision_source_id TEXT REFERENCES sources(id) ON DELETE SET NULL,
  reason TEXT,
  review_required BOOLEAN DEFAULT FALSE
);

-- 11. Knowledge Snapshots
CREATE TABLE IF NOT EXISTS knowledge_snapshots (
  id TEXT PRIMARY KEY,
  source_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  resolved_conflict_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  locked_claim_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. Learning Paths
CREATE TABLE IF NOT EXISTS learning_paths (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'superseded', 'locked_by_teacher')),
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (learner_id, version)
);

-- 13. Path Changes (Re-planning audit log)
CREATE TABLE IF NOT EXISTS path_changes (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  from_version INTEGER NOT NULL CHECK (from_version >= 1),
  to_version INTEGER NOT NULL CHECK (to_version >= 1),
  trigger_type TEXT NOT NULL CHECK (trigger_type IN (
    'gap_predicted', 'quiz_failure', 'doubt_streak', 'teacher_override', 'source_updated'
  )),
  trigger_ids JSONB DEFAULT '[]'::jsonb,
  proposal_id TEXT,
  validation_status TEXT NOT NULL CHECK (validation_status IN (
    'proposed', 'valid', 'rejected_prereq_violation', 'applied'
  )),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 14. Agent Runs
CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  agent_type TEXT NOT NULL CHECK (agent_type IN (
    'knowledge_trust_agent', 'learner_adaptation_agent', 'voice_action_agent'
  )),
  session_id TEXT NOT NULL,
  input_hash TEXT,
  tool_calls JSONB DEFAULT '[]'::jsonb,
  decision JSONB NOT NULL,
  validation_result TEXT NOT NULL CHECK (validation_result IN ('valid', 'rejected', 'override_required')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 15. Teacher Overrides
CREATE TABLE IF NOT EXISTS teacher_overrides (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  path_version INTEGER,
  action TEXT NOT NULL CHECK (action IN (
    'lock_topic', 'unlock_topic', 'force_concept', 'lock_source_claim', 'revert_path', 'adjust_difficulty'
  )),
  target_id TEXT,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 16. Lesson Runs
CREATE TABLE IF NOT EXISTS lesson_runs (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  path_version INTEGER DEFAULT 1,
  knowledge_snapshot_id TEXT REFERENCES knowledge_snapshots(id) ON DELETE SET NULL,
  lesson_id TEXT NOT NULL,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  completion_rate NUMERIC(3, 2) DEFAULT 0.00 CHECK (completion_rate >= 0 AND completion_rate <= 1.00)
);

-- Indexes for fast performance on core queries
CREATE INDEX IF NOT EXISTS idx_evidence_events_learner ON evidence_events(learner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_events_concept ON evidence_events(concept_id);
CREATE INDEX IF NOT EXISTS idx_learner_concepts_learner ON learner_concepts(learner_id);
CREATE INDEX IF NOT EXISTS idx_predictions_learner ON predictions(learner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_paths_learner_status ON learning_paths(learner_id, status);
CREATE INDEX IF NOT EXISTS idx_source_claims_concept ON source_claims(concept_id);
CREATE INDEX IF NOT EXISTS idx_source_claims_key ON source_claims(claim_key);
CREATE INDEX IF NOT EXISTS idx_conflict_groups_key ON conflict_groups(claim_key);

-- Row Level Security (RLS) setup for Hackathon MVP
ALTER TABLE learners ENABLE ROW LEVEL SECURITY;
ALTER TABLE learner_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE learner_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_paths ENABLE ROW LEVEL SECURITY;
ALTER TABLE path_changes ENABLE ROW LEVEL SECURITY;

-- Allow service role full access; read access for authenticated / anon in development mode
CREATE POLICY "Public read learners" ON learners FOR SELECT USING (true);
CREATE POLICY "Public insert learners" ON learners FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update learners" ON learners FOR UPDATE USING (true);

CREATE POLICY "Public read learner_preferences" ON learner_preferences FOR SELECT USING (true);
CREATE POLICY "Public write learner_preferences" ON learner_preferences FOR ALL USING (true);

CREATE POLICY "Public read learning_paths" ON learning_paths FOR SELECT USING (true);
CREATE POLICY "Public write learning_paths" ON learning_paths FOR ALL USING (true);
