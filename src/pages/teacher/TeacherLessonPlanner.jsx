/**
 * TeacherLessonPlanner — lets the teacher configure a lesson
 * (teacher persona, subject, topic, classmates, class length, break length)
 * and publish it so enrolled students see it in their dashboard.
 *
 * Deliberately has NO "Enter Classroom" button — that stays in the student dashboard.
 */

import { useState, useEffect } from 'react';
import { CURRICULUM, TEACHER_PRESETS, STUDENT_NAMES } from '../../data/curriculum';
import { useAuth } from '../../auth/useAuth';
import './TeacherLessonPlanner.css';

export function TeacherLessonPlanner() {
  const { getAccessToken } = useAuth();

  /* ─── form state ─── */
  const [classLevel, setClassLevel]         = useState(3);
  const [subject, setSubject]               = useState('Science');
  const [topic, setTopic]                   = useState(CURRICULUM.Science.topics[3][0]);
  const [teacherIdx, setTeacherIdx]         = useState(0);
  const [classSize, setClassSize]           = useState(4);
  const [sessionMinutes, setSessionMinutes] = useState(20);
  const [breakEvery, setBreakEvery]         = useState(10);
  const [lessonTitle, setLessonTitle]       = useState('');
  const [summary, setSummary]               = useState('');

  /* ─── publish state ─── */
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);
  const [error, setError]     = useState('');
  const [published, setPublished] = useState([]);

  /* keep topic in sync when subject / class changes */
  const pickSubject = (s) => {
    setSubject(s);
    setTopic(CURRICULUM[s].topics[classLevel][0]);
  };
  const pickClass = (c) => {
    setClassLevel(c);
    setTopic(CURRICULUM[subject].topics[c][0]);
  };

  const topics = CURRICULUM[subject].topics[classLevel];
  const theme  = CURRICULUM[subject].color;
  const selectedTeacher = TEACHER_PRESETS[teacherIdx];

  /* load previously published lessons */
  useEffect(() => {
    async function load() {
      try {
        const token = getAccessToken ? getAccessToken() : null;
        const res = await fetch('/api/teacher/lessons', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.lessons)) setPublished(data.lessons);
        }
      } catch {
        // Offline / unauthenticated preview keeps planner usable
      }
    }
    load();
  }, [getAccessToken]);

  /* ─── publish handler ─── */
  const handlePublish = async () => {
    setSaving(true);
    setError('');
    setSaved(false);

    const payload = {
      title:          lessonTitle.trim() || `${subject} — ${topic}`,
      summary:        summary.trim(),
      subject,
      topic,
      grade:          classLevel,
      teacher_name:   selectedTeacher.name,
      teacher_config: selectedTeacher,
      student_names:  STUDENT_NAMES.slice(0, classSize),
      class_size:     classSize,
      session_minutes: sessionMinutes,
      break_every_minutes: breakEvery,
    };

    try {
      const token = getAccessToken ? getAccessToken() : null;
      const res = await fetch('/api/teacher/lessons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(`Server responded with ${res.status}`);
      const data = await res.json();
      setSaved(true);

      /* prepend new lesson to local list */
      const newLesson = data.lesson || { ...payload, id: Date.now(), published_at: new Date().toISOString() };
      setPublished(prev => [newLesson, ...prev]);

      /* reset title/summary so the form is ready for the next lesson */
      setLessonTitle('');
      setSummary('');
    } catch (err) {
      /* friendly fallback — store locally so the teacher can still see it */
      setError(`Could not reach the server (${err.message}). The plan is saved below for reference.`);
      const localLesson = { ...payload, id: Date.now(), published_at: new Date().toISOString(), local: true };
      setPublished(prev => [localLesson, ...prev]);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="tlp-root" style={{ '--theme': theme }}>

      {/* ══════════════ PAGE HEADER ══════════════ */}
      <div className="tlp-header">
        <div>
          <h2 className="tlp-title">📋 Plan a Lesson</h2>
          <p className="tlp-subtitle">
            Configure your next class and publish it — students will see it in their dashboard and can join instantly.
          </p>
        </div>
      </div>

      <div className="tlp-layout">

        {/* ══════════════ LEFT — FORM ══════════════ */}
        <section className="tlp-form-card">

          {/* Lesson Title */}
          <div className="tlp-section">
            <label className="tlp-label">Lesson Title (optional)</label>
            <input
              className="tlp-input"
              type="text"
              placeholder={`e.g. ${subject}: ${topic}`}
              value={lessonTitle}
              onChange={e => setLessonTitle(e.target.value)}
            />
          </div>

          {/* Class */}
          <div className="tlp-section">
            <label className="tlp-label">Class</label>
            <div className="tlp-pill-row">
              {[1, 2, 3, 4].map(c => (
                <button
                  key={c}
                  className={`tlp-pill ${c === classLevel ? 'active' : ''}`}
                  onClick={() => pickClass(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Subject */}
          <div className="tlp-section">
            <label className="tlp-label">Subject</label>
            <div className="tlp-pill-row">
              {Object.keys(CURRICULUM).map(s => (
                <button
                  key={s}
                  className={`tlp-pill ${s === subject ? 'active' : ''}`}
                  onClick={() => pickSubject(s)}
                >
                  {CURRICULUM[s].emoji} {s}
                </button>
              ))}
            </div>
          </div>

          {/* Topic */}
          <div className="tlp-section">
            <label className="tlp-label">Today&apos;s Topic</label>
            <select
              className="tlp-select"
              value={topic}
              onChange={e => setTopic(e.target.value)}
            >
              {topics.map(t => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>

          {/* Teacher persona */}
          <div className="tlp-section">
            <label className="tlp-label">Teacher</label>
            <select
              className="tlp-select"
              value={teacherIdx}
              onChange={e => setTeacherIdx(Number(e.target.value))}
            >
              {TEACHER_PRESETS.map((t, i) => (
                <option key={t.name} value={i}>
                  {t.name} — {t.style}
                </option>
              ))}
            </select>

            {/* Teacher preview chip */}
            <div className="tlp-teacher-chip">
              <div className="tlp-teacher-avatar">
                {selectedTeacher.voiceGender === 'male' ? '👨‍🏫' : '👩‍🏫'}
              </div>
              <div>
                <div className="tlp-teacher-name">{selectedTeacher.name}</div>
                <div className="tlp-teacher-style">{selectedTeacher.style} · {selectedTeacher.voiceGender} voice</div>
              </div>
            </div>
          </div>

          {/* Sliders grid */}
          <div className="tlp-grid">
            <div className="tlp-section">
              <label className="tlp-label">Classmates: {classSize}</label>
              <input
                className="tlp-range"
                type="range" min={2} max={6}
                value={classSize}
                onChange={e => setClassSize(Number(e.target.value))}
              />
              <div className="tlp-range-hint">
                {STUDENT_NAMES.slice(0, classSize).join(', ')}
              </div>
            </div>

            <div className="tlp-section">
              <label className="tlp-label">Class length: {sessionMinutes} min</label>
              <input
                className="tlp-range"
                type="range" min={10} max={40} step={5}
                value={sessionMinutes}
                onChange={e => setSessionMinutes(Number(e.target.value))}
              />
            </div>

            <div className="tlp-section">
              <label className="tlp-label">Break every: {breakEvery} min</label>
              <input
                className="tlp-range"
                type="range" min={5} max={20} step={5}
                value={breakEvery}
                onChange={e => setBreakEvery(Number(e.target.value))}
              />
            </div>
          </div>

          {/* Optional summary */}
          <div className="tlp-section">
            <label className="tlp-label">Note for students (optional)</label>
            <input
              className="tlp-input"
              type="text"
              placeholder="e.g. We will focus on the water cycle today — bring your curiosity!"
              value={summary}
              onChange={e => setSummary(e.target.value)}
            />
          </div>

          {/* Error banner */}
          {error && (
            <div className="tlp-error">
              ⚠️ {error}
            </div>
          )}

          {/* Success banner */}
          {saved && !error && (
            <div className="tlp-success">
              ✅ Lesson published! Students can now see and start this class.
            </div>
          )}

          {/* ── Publish button (NO Enter Classroom button here) ── */}
          <button
            className="tlp-publish-btn"
            onClick={handlePublish}
            disabled={saving}
          >
            {saving ? (
              <><span className="tlp-spinner" /> Publishing…</>
            ) : (
              '📤 Publish Lesson to Students'
            )}
          </button>

          <p className="tlp-footnote">
            Students will see this lesson in their dashboard and can launch it with one click.
            The classroom, gestures, and AI teacher are managed from the student side.
          </p>
        </section>

        {/* ══════════════ RIGHT — PREVIEW + HISTORY ══════════════ */}
        <aside className="tlp-aside">

          {/* Live preview card */}
          <div className="tlp-preview-card">
            <div className="tlp-preview-label">Live Preview</div>
            <div className="tlp-preview-title">{lessonTitle.trim() || `${subject}: ${topic}`}</div>
            <div className="tlp-preview-meta">
              <span>Class {classLevel}</span>
              <span>{subject}</span>
              <span>{selectedTeacher.name}</span>
            </div>
            <div className="tlp-preview-stats">
              <div className="tlp-stat">
                <span className="tlp-stat-val">{classSize}</span>
                <span className="tlp-stat-key">Classmates</span>
              </div>
              <div className="tlp-stat">
                <span className="tlp-stat-val">{sessionMinutes}m</span>
                <span className="tlp-stat-key">Duration</span>
              </div>
              <div className="tlp-stat">
                <span className="tlp-stat-val">{breakEvery}m</span>
                <span className="tlp-stat-key">Break every</span>
              </div>
            </div>
            <div className="tlp-preview-students">
              {STUDENT_NAMES.slice(0, classSize).map(name => (
                <span key={name} className="tlp-student-chip">{name}</span>
              ))}
            </div>
          </div>

          {/* Published lesson history */}
          {published.length > 0 && (
            <div className="tlp-history">
              <div className="tlp-history-label">📋 Published Lessons ({published.length})</div>
              <div className="tlp-history-list">
                {published.map((l, i) => (
                  <div key={l.id || i} className="tlp-history-item">
                    <div className="tlp-history-title">
                      {l.title || `${l.subject}: ${l.topic}`}
                      {l.local && <span className="tlp-local-badge">local</span>}
                    </div>
                    <div className="tlp-history-meta">
                      Class {l.grade} · {l.subject} · {l.teacher_name || 'Teacher'} · {l.session_minutes || 20}min
                    </div>
                    {l.summary && (
                      <div className="tlp-history-summary">{l.summary}</div>
                    )}
                    <div className="tlp-history-date">
                      {l.published_at ? new Date(l.published_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
