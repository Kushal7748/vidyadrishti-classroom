-- Vidhyadhirsti — Migration 003: Teacher Resources & Published Lessons
-- Extends source ingestion with teacher-owned resources, courses, enrollments,
-- and published lessons that drive the existing 3D lesson engine.

-- 1. Teacher Resources (uploaded files → extracted text → Agnes analysis)
CREATE TABLE IF NOT EXISTS teacher_resources (
  id TEXT PRIMARY KEY,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'docx', 'pptx', 'txt', 'md', 'link')),
  file_size_bytes INTEGER,
  source_id TEXT REFERENCES sources(id) ON DELETE SET NULL,  -- links to existing sources table
  processing_status TEXT NOT NULL DEFAULT 'uploaded'
    CHECK (processing_status IN (
      'uploaded', 'extracting', 'analyzing', 'analysis_ready',
      'conflict_flagged', 'teacher_reviewed', 'approved', 'failed'
    )),
  extracted_text TEXT,          -- raw text from file (not stored raw binary)
  analysis_result JSONB,        -- Agnes output: { concepts[], prerequisites[], conflicts[], lessonPlan, summaries }
  teacher_notes TEXT,           -- teacher can annotate after review
  reference_url TEXT,           -- for link-type resources
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Teacher Courses (logical grouping: class + subject)
CREATE TABLE IF NOT EXISTS teacher_courses (
  id TEXT PRIMARY KEY,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade INTEGER NOT NULL CHECK (grade >= 1 AND grade <= 12),
  class_section TEXT,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Course Enrollments (teacher assigns students to a course)
CREATE TABLE IF NOT EXISTS course_enrollments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  course_id TEXT NOT NULL REFERENCES teacher_courses(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (course_id, student_id)
);

-- 4. Published Lessons (teacher-approved lessons ready for students)
CREATE TABLE IF NOT EXISTS published_lessons (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES teacher_courses(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resource_id TEXT REFERENCES teacher_resources(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  grade INTEGER NOT NULL,
  teacher_name TEXT NOT NULL,    -- display name for the 3D classroom
  learning_objectives JSONB DEFAULT '[]'::jsonb,
  lesson_plan JSONB NOT NULL,   -- validated against existing lessonSchema
  summary TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  unpublished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Lesson Runs extended — track published_lesson_id
ALTER TABLE lesson_runs ADD COLUMN IF NOT EXISTS published_lesson_id TEXT
  REFERENCES published_lessons(id) ON DELETE SET NULL;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_teacher_resources_teacher ON teacher_resources(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_resources_status ON teacher_resources(processing_status);
CREATE INDEX IF NOT EXISTS idx_teacher_courses_teacher ON teacher_courses(teacher_id);
CREATE INDEX IF NOT EXISTS idx_published_lessons_course ON published_lessons(course_id);
CREATE INDEX IF NOT EXISTS idx_published_lessons_grade ON published_lessons(grade);
CREATE INDEX IF NOT EXISTS idx_published_lessons_published ON published_lessons(is_published);
CREATE INDEX IF NOT EXISTS idx_course_enrollments_student ON course_enrollments(student_id);

-- RLS
ALTER TABLE teacher_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE published_lessons ENABLE ROW LEVEL SECURITY;

-- Service role gets full access (proxy server uses service role key)
CREATE POLICY "Service role full on teacher_resources" ON teacher_resources FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full on teacher_courses" ON teacher_courses FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full on course_enrollments" ON course_enrollments FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full on published_lessons" ON published_lessons FOR ALL USING (true) WITH CHECK (true);
