/**
 * Vidhyadhirsti — Student Routes
 * Serves published lessons to enrolled students.
 *
 * GET  /api/student/lessons              — published lessons for this student's grade
 * GET  /api/student/lessons/:id          — single published lesson (lesson_plan JSON)
 * POST /api/student/lessons/:id/start    — record lesson_run start
 * POST /api/student/lessons/:id/complete — record lesson_run completion
 */

const express = require('express');
const { requireAuth, verifyToken, getUserProfile } = require('../middleware/authMiddleware');
const { portalStore } = require('../db/portalStore');

const router = express.Router();

function isValidId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
}

// GET /api/student/lessons
// Returns published lessons for the student's grade (or all published lessons for guest/sandbox students).
router.get('/lessons', async (req, res) => {
  let studentGrade = null;
  let enrolledCourseIds = [];

  try {
    const authHeader = req.headers.authorization;
    if (authHeader) {
      try {
        const user = await verifyToken(authHeader);
        if (user) {
          const profile = await getUserProfile(user.id);
          studentGrade = profile?.grade || null;
          const enrollments = await portalStore.getEnrollmentsByStudent(user.id);
          enrolledCourseIds = (enrollments || []).map(e => e.course_id);
        }
      } catch {
        // Unauthenticated visitors still receive public published demo lessons
      }
    }

    const lessons = await portalStore.getPublishedLessons(studentGrade, enrolledCourseIds);
    return res.json({ lessons: lessons || [] });
  } catch (err) {
    console.error('[Student/lessons]', err.message);
    return res.json({ lessons: [] });
  }
});

// GET /api/student/lessons/:id
// Returns the full lesson_plan JSON for a published lesson.
router.get('/lessons/:id', async (req, res) => {
  const lessonId = req.params.id;
  if (!isValidId(lessonId)) {
    return res.status(400).json({ error: 'Invalid lesson identifier.' });
  }

  try {
    const lesson = await portalStore.getLessonById(lessonId);

    if (!lesson || !lesson.is_published) {
      return res.status(404).json({ error: 'Lesson not found or not published.' });
    }

    return res.json({
      lesson: {
        id: lesson.id,
        title: lesson.title,
        subject: lesson.subject,
        topic: lesson.topic,
        grade: lesson.grade,
        teacherName: lesson.teacher_name,
        summary: lesson.summary,
        learningObjectives: lesson.learning_objectives,
        lessonPlan: lesson.lesson_plan,
        publishedAt: lesson.published_at,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/student/lessons/:id/start
// Records that a student started a lesson (via Supabase or resilient local store).
router.post('/lessons/:id/start', requireAuth, async (req, res) => {
  const studentId = req.authUser.id;
  const lessonId = req.params.id;
  if (!isValidId(lessonId)) {
    return res.status(400).json({ error: 'Invalid lesson identifier.' });
  }
  const { learnerId, pathVersion, knowledgeSnapshotId } = req.body || {};

  try {
    const runId = `RUN_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await portalStore.saveLessonRun({
      id: runId,
      learner_id: learnerId || studentId,
      published_lesson_id: lessonId,
      lesson_id: lessonId,
      path_version: Number(pathVersion) || 1,
      knowledge_snapshot_id: knowledgeSnapshotId || null,
      started_at: new Date().toISOString(),
      completion_rate: 0,
    });

    return res.json({ runId, message: 'Lesson run started.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/student/lessons/:id/complete
// Records lesson completion and feeds evidence into adaptive engine.
router.post('/lessons/:id/complete', requireAuth, async (req, res) => {
  const lessonId = req.params.id;
  if (!isValidId(lessonId)) {
    return res.status(400).json({ error: 'Invalid lesson identifier.' });
  }
  const { runId, completionRate } = req.body || {};

  try {
    if (runId) {
      await portalStore.completeLessonRun(runId, completionRate);
    }

    return res.json({ message: 'Lesson completion recorded.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
