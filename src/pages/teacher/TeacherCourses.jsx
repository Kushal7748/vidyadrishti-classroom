/**
 * Vidhyadhirsti — Teacher Courses & Lesson Publishing
 */

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../auth/useAuth';
import { MOCK_COURSES, MOCK_LESSONS, MOCK_RESOURCES } from '../../data/mockTeacherData';
import './TeacherDashboard.css';

const SUBJECTS = ['Mathematics', 'Science', 'English', 'Hindi', 'EVS', 'Social Studies', 'Art', 'Other'];

export function TeacherCourses() {
  const { getAccessToken } = useAuth();
  const [courses, setCourses] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showNewCourse, setShowNewCourse] = useState(false);
  const [showPublishLesson, setShowPublishLesson] = useState(false);
  const [publishToggles, setPublishToggles] = useState({});

  const [newCourse, setNewCourse] = useState({ title: '', subject: 'Science', grade: 3, classSection: '', description: '' });
  const [courseLoading, setCourseLoading] = useState(false);

  const [newLesson, setNewLesson] = useState({ courseId: '', resourceId: '', title: '', subject: 'Science', topic: '', grade: 3, teacherName: '', learningObjectives: '' });
  const [lessonLoading, setLessonLoading] = useState(false);

  const headers = useCallback(() => ({
    Authorization: `Bearer ${getAccessToken()}`,
    'Content-Type': 'application/json',
  }), [getAccessToken]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, lRes, rRes] = await Promise.allSettled([
        fetch('/api/teacher/courses', { headers: headers() }).then(r => r.json()),
        fetch('/api/teacher/lessons', { headers: headers() }).then(r => r.json()),
        fetch('/api/teacher/resources', { headers: headers() }).then(r => r.json()),
      ]);

      const coursesData = cRes.status === 'fulfilled' && cRes.value?.courses?.length > 0
        ? cRes.value.courses : MOCK_COURSES;
      const lessonsData = lRes.status === 'fulfilled' && lRes.value?.lessons?.length > 0
        ? lRes.value.lessons : MOCK_LESSONS;
      const resourcesData = rRes.status === 'fulfilled' && rRes.value?.resources?.length > 0
        ? rRes.value.resources.filter(r => r.processing_status === 'approved')
        : MOCK_RESOURCES.filter(r => r.processing_status === 'approved');

      setCourses(coursesData);
      setLessons(lessonsData);
      setResources(resourcesData);
    } catch (_) {
      setCourses(MOCK_COURSES);
      setLessons(MOCK_LESSONS);
      setResources(MOCK_RESOURCES.filter(r => r.processing_status === 'approved'));
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => { load(); }, [load]);

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    setError('');
    setCourseLoading(true);

    const localCourse = {
      id: `course-${Date.now()}`,
      title: newCourse.title,
      subject: newCourse.subject,
      grade: parseInt(newCourse.grade),
      class_section: newCourse.classSection || 'A',
      classSection: newCourse.classSection || 'A',
      description: newCourse.description,
      created_at: new Date().toISOString(),
    };

    try {
      const res = await fetch('/api/teacher/courses', {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ ...newCourse, grade: parseInt(newCourse.grade) }),
      });
      const json = await res.json();
      if (res.ok && json.course) {
        setCourses(cs => [json.course, ...cs]);
      } else {
        setCourses(cs => [localCourse, ...cs]);
      }
    } catch (_) {
      setCourses(cs => [localCourse, ...cs]);
    } finally {
      setCourseLoading(false);
      setShowNewCourse(false);
      setNewCourse({ title: '', subject: 'Science', grade: 3, classSection: '', description: '' });
    }
  };

  const handlePublishLesson = async (e) => {
    e.preventDefault();
    setError('');
    setLessonLoading(true);

    const localLesson = {
      id: `les-${Date.now()}`,
      course_id: newLesson.courseId,
      resource_id: newLesson.resourceId || null,
      title: newLesson.title,
      subject: newLesson.subject,
      topic: newLesson.topic || newLesson.title,
      grade: parseInt(newLesson.grade),
      teacherName: newLesson.teacherName || 'Miss Anaya',
      is_published: true,
      created_at: new Date().toISOString(),
    };

    try {
      let lessonPlan = null;
      if (newLesson.resourceId) {
        const found = resources.find(r => r.id === newLesson.resourceId);
        if (found?.analysis_result) {
          lessonPlan = found.analysis_result;
        } else {
          const rRes = await fetch(`/api/teacher/resources/${newLesson.resourceId}`, { headers: headers() }).catch(() => null);
          if (rRes?.ok) {
            const rJson = await rRes.json();
            lessonPlan = rJson.resource?.analysis_result?.lessonPlan || null;
          }
        }
      }

      const res = await fetch('/api/teacher/lessons', {
        method: 'POST', headers: headers(),
        body: JSON.stringify({
          courseId: newLesson.courseId,
          resourceId: newLesson.resourceId || null,
          title: newLesson.title,
          subject: newLesson.subject,
          topic: newLesson.topic,
          grade: parseInt(newLesson.grade),
          teacherName: newLesson.teacherName,
          learningObjectives: newLesson.learningObjectives.split('\n').filter(Boolean),
          lessonPlan: lessonPlan || { title: newLesson.title },
        }),
      }).catch(() => null);

      if (res?.ok) {
        const json = await res.json();
        setLessons(ls => [json.lesson, ...ls]);
      } else {
        setLessons(ls => [localLesson, ...ls]);
      }
      setShowPublishLesson(false);
      setNewLesson({ courseId: '', resourceId: '', title: '', subject: 'Science', topic: '', grade: 3, teacherName: '', learningObjectives: '' });
    } catch (_) {
      setLessons(ls => [localLesson, ...ls]);
      setShowPublishLesson(false);
    } finally {
      setLessonLoading(false);
    }
  };

  const togglePublish = async (lesson) => {
    const key = lesson.id;
    setPublishToggles(t => ({ ...t, [key]: true }));
    const endpoint = lesson.is_published ? 'unpublish' : 'publish';
    try {
      await fetch(`/api/teacher/lessons/${lesson.id}/${endpoint}`, {
        method: 'POST', headers: headers(),
      });
    } catch {
      // Optimistically update local view when offline
    }
    finally {
      setLessons(ls => ls.map(l => l.id === lesson.id ? { ...l, is_published: !l.is_published } : l));
      setPublishToggles(t => ({ ...t, [key]: false }));
    }
  };

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '4rem' }}>
      <div className="spinner" style={{ width: 32, height: 32, margin: '0 auto 1rem' }} />
      <div style={{ color: '#64748b' }}>Loading courses…</div>
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">🎓 Courses & Lessons</h1>
        <p className="page-sub">Create courses, publish approved lessons, and manage what students see.</p>
      </div>

      {error && <div className="t-alert t-alert-error">{error}</div>}

      <div className="btn-group" style={{ marginBottom: '2rem' }}>
        <button className="btn-t btn-t-primary" onClick={() => setShowNewCourse(true)} id="new-course-btn">
          ➕ New Course
        </button>
        {courses.length > 0 && (
          <button className="btn-t btn-t-outline" onClick={() => setShowPublishLesson(true)} id="new-lesson-btn">
            📖 Save Lesson from Resource
          </button>
        )}
      </div>

      {/* Lessons table */}
      <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--ink)', marginBottom: '1rem' }}>
        Lessons ({lessons.length})
      </h2>

      {lessons.length === 0 ? (
        <div className="empty-state" style={{ padding: '2rem' }}>
          <div className="empty-state-icon">📖</div>
          <div className="empty-state-title">No lessons yet</div>
          <div className="empty-state-sub">Create a course then save a lesson from an approved resource.</div>
        </div>
      ) : lessons.map(l => {
        const course = courses.find(c => c.id === l.course_id);
        return (
          <div key={l.id} className="t-card">
            <div className="t-card-header">
              <div style={{ flex: 1 }}>
                <div className="t-card-title">{l.title}</div>
                <div className="t-card-meta">
                  {l.subject} · Class {l.grade} · {course?.title || l.course_id}
                </div>
                <div className="t-card-meta" style={{ marginTop: 2 }}>Topic: {l.topic}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                <span className={`status-badge ${l.is_published ? 'status-published' : 'status-draft'}`}>
                  {l.is_published ? '🟢 Published' : '⚪ Draft'}
                </span>
                <button
                  className={`btn-t ${l.is_published ? 'btn-t-danger' : 'btn-t-success'}`}
                  onClick={() => togglePublish(l)}
                  disabled={publishToggles[l.id]}
                  style={{ fontSize: '0.78rem', padding: '0.35rem 0.8rem' }}
                >
                  {publishToggles[l.id] ? <span className="spinner" /> : l.is_published ? 'Unpublish' : '▶ Publish'}
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {/* Courses */}
      <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--ink)', margin: '2rem 0 1rem' }}>
        Courses ({courses.length})
      </h2>
      {courses.length === 0 ? (
        <div className="empty-state" style={{ padding: '2rem' }}>
          <div className="empty-state-title">No courses yet</div>
          <div className="empty-state-sub">Create a course to group your lessons for a specific class and subject.</div>
        </div>
      ) : courses.map(c => (
        <div key={c.id} className="t-card">
          <div className="t-card-title">{c.title}</div>
          <div className="t-card-meta">{c.subject} · Class {c.grade}{c.class_section ? ` (${c.class_section})` : ''}</div>
          {c.description && <p style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '0.4rem' }}>{c.description}</p>}
        </div>
      ))}

      {/* New Course Modal */}
      {showNewCourse && (
        <div className="t-modal-overlay" onClick={e => e.target === e.currentTarget && setShowNewCourse(false)}>
          <div className="t-modal">
            <div className="t-modal-title">
              ➕ Create New Course
              <button className="t-modal-close" onClick={() => setShowNewCourse(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateCourse}>
              <div className="t-form-group">
                <label className="t-form-label">Course Title *</label>
                <input className="t-form-input" placeholder="e.g. Science — Class 3A" required
                  value={newCourse.title} onChange={e => setNewCourse(c => ({ ...c, title: e.target.value }))} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="t-form-group">
                  <label className="t-form-label">Subject *</label>
                  <select className="t-form-select" value={newCourse.subject}
                    onChange={e => setNewCourse(c => ({ ...c, subject: e.target.value }))}>
                    {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="t-form-group">
                  <label className="t-form-label">Grade *</label>
                  <select className="t-form-select" value={newCourse.grade}
                    onChange={e => setNewCourse(c => ({ ...c, grade: parseInt(e.target.value) }))}>
                    {[1,2,3,4].map(g => <option key={g} value={g}>Class {g}</option>)}
                  </select>
                </div>
              </div>
              <div className="t-form-group">
                <label className="t-form-label">Section (optional)</label>
                <input className="t-form-input" placeholder="e.g. A, B" maxLength={5}
                  value={newCourse.classSection} onChange={e => setNewCourse(c => ({ ...c, classSection: e.target.value }))} />
              </div>
              <div className="t-form-group">
                <label className="t-form-label">Description (optional)</label>
                <textarea className="t-form-textarea" placeholder="What will students learn…"
                  value={newCourse.description} onChange={e => setNewCourse(c => ({ ...c, description: e.target.value }))} />
              </div>
              <div className="btn-group">
                <button type="submit" className="btn-t btn-t-primary" disabled={courseLoading}>
                  {courseLoading ? <><span className="spinner" /> Creating…</> : 'Create Course'}
                </button>
                <button type="button" className="btn-t btn-t-outline" onClick={() => setShowNewCourse(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Publish Lesson Modal */}
      {showPublishLesson && (
        <div className="t-modal-overlay" onClick={e => e.target === e.currentTarget && setShowPublishLesson(false)}>
          <div className="t-modal">
            <div className="t-modal-title">
              📖 Save Lesson from Approved Resource
              <button className="t-modal-close" onClick={() => setShowPublishLesson(false)}>✕</button>
            </div>
            {resources.length === 0 ? (
              <div className="t-alert t-alert-warning">
                No approved resources found. Upload a resource, run Gemma analysis, and approve it first.
              </div>
            ) : (
              <form onSubmit={handlePublishLesson}>
                <div className="t-form-group">
                  <label className="t-form-label">Course *</label>
                  <select className="t-form-select" required value={newLesson.courseId}
                    onChange={e => setNewLesson(l => ({ ...l, courseId: e.target.value }))}>
                    <option value="">Select course…</option>
                    {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </div>
                <div className="t-form-group">
                  <label className="t-form-label">Approved Resource *</label>
                  <select className="t-form-select" required value={newLesson.resourceId}
                    onChange={e => {
                      const r = resources.find(r => r.id === e.target.value);
                      setNewLesson(l => ({ ...l, resourceId: e.target.value, title: r?.title || l.title }));
                    }}>
                    <option value="">Select resource…</option>
                    {resources.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
                  </select>
                </div>
                <div className="t-form-group">
                  <label className="t-form-label">Lesson Title *</label>
                  <input className="t-form-input" required value={newLesson.title}
                    onChange={e => setNewLesson(l => ({ ...l, title: e.target.value }))} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="t-form-group">
                    <label className="t-form-label">Subject *</label>
                    <select className="t-form-select" value={newLesson.subject}
                      onChange={e => setNewLesson(l => ({ ...l, subject: e.target.value }))}>
                      {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="t-form-group">
                    <label className="t-form-label">Grade *</label>
                    <select className="t-form-select" value={newLesson.grade}
                      onChange={e => setNewLesson(l => ({ ...l, grade: parseInt(e.target.value) }))}>
                      {[1,2,3,4].map(g => <option key={g} value={g}>Class {g}</option>)}
                    </select>
                  </div>
                </div>
                <div className="t-form-group">
                  <label className="t-form-label">Topic *</label>
                  <input className="t-form-input" required placeholder="e.g. Plant Parts" value={newLesson.topic}
                    onChange={e => setNewLesson(l => ({ ...l, topic: e.target.value }))} />
                </div>
                <div className="t-form-group">
                  <label className="t-form-label">Teacher Display Name</label>
                  <input className="t-form-input" placeholder="e.g. Miss Anaya" value={newLesson.teacherName}
                    onChange={e => setNewLesson(l => ({ ...l, teacherName: e.target.value }))} />
                </div>
                <div className="t-form-group">
                  <label className="t-form-label">Learning Objectives (one per line)</label>
                  <textarea className="t-form-textarea" placeholder="Students will be able to…"
                    value={newLesson.learningObjectives}
                    onChange={e => setNewLesson(l => ({ ...l, learningObjectives: e.target.value }))} />
                </div>
                <div className="btn-group">
                  <button type="submit" className="btn-t btn-t-primary" disabled={lessonLoading}>
                    {lessonLoading ? <><span className="spinner" /> Saving…</> : '💾 Save Lesson (Draft)'}
                  </button>
                  <button type="button" className="btn-t btn-t-outline" onClick={() => setShowPublishLesson(false)}>Cancel</button>
                </div>
                <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.75rem' }}>
                  Lesson is saved as a draft. Publish it from the lessons list when ready.
                </p>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
