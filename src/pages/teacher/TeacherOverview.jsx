/**
 * Vidhyadhirsti — Teacher Overview
 * Falls back to realistic mock data when the API returns empty collections.
 */

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import {
  MOCK_STATS,
  MOCK_RESOURCES,
  MOCK_RECENT_ACTIVITY,
} from '../../data/mockTeacherData';
import './TeacherDashboard.css';

export function TeacherOverview() {
  const { user, getAccessToken } = useAuth();
  const [stats, setStats] = useState({ resources: 0, courses: 0, lessons: 0, published: 0, students: 0, avgProgress: 0 });
  const [recentResources, setRecentResources] = useState([]);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const token = getAccessToken ? getAccessToken() : null;
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      try {
        const [rRes, cRes, lRes] = await Promise.allSettled([
          fetch('/api/teacher/resources', { headers }).then(r => r.json()),
          fetch('/api/teacher/courses', { headers }).then(r => r.json()),
          fetch('/api/teacher/lessons', { headers }).then(r => r.json()),
        ]);

        const resources = rRes.status === 'fulfilled' ? (rRes.value.resources || []) : [];
        const courses   = cRes.status === 'fulfilled' ? (cRes.value.courses || []) : [];
        const lessons   = lRes.status === 'fulfilled' ? (lRes.value.lessons || []) : [];

        if (resources.length > 0 || courses.length > 0 || lessons.length > 0) {
          setStats({
            resources: resources.length,
            courses: courses.length,
            lessons: lessons.length,
            published: lessons.filter(l => l.is_published).length,
            students: 0,
            avgProgress: 0,
          });
          setRecentResources(resources.slice(0, 3));
          setActivity([]);
        } else {
          // Fall back to rich mock data
          setStats(MOCK_STATS);
          setRecentResources(MOCK_RESOURCES.slice(0, 3));
          setActivity(MOCK_RECENT_ACTIVITY);
        }
      } catch (_) {
        setStats(MOCK_STATS);
        setRecentResources(MOCK_RESOURCES.slice(0, 3));
        setActivity(MOCK_RECENT_ACTIVITY);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [getAccessToken]);

  const statusDot = (s) => {
    const map = { approved: '🟢', analysis_ready: '🔵', conflict_flagged: '🔴', failed: '❌', analyzing: '🟡', uploaded: '⚪', extracting: '🟡' };
    return map[s] || '⚪';
  };

  const timeAgo = (iso) => {
    const diff = Date.now() - new Date(iso).getTime();
    const h = Math.floor(diff / 3_600_000);
    const d = Math.floor(diff / 86_400_000);
    if (h < 1) return 'just now';
    if (h < 24) return `${h}h ago`;
    return `${d}d ago`;
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Welcome back, {user?.displayName?.split(' ')[0] || 'Teacher'} 👋</h1>
        <p className="page-sub">Here&apos;s what&apos;s happening in your classroom today.</p>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
          <div className="spinner" style={{ width: 32, height: 32, margin: '0 auto 1rem' }} />
          <div>Loading dashboard…</div>
        </div>
      ) : (
        <>
          {/* Stats */}
          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-card-icon">📁</div>
              <div className="stat-card-value">{stats.resources}</div>
              <div className="stat-card-label">Uploaded Resources</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-icon">🎓</div>
              <div className="stat-card-value">{stats.courses}</div>
              <div className="stat-card-label">Active Courses</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-icon">📖</div>
              <div className="stat-card-value">{stats.lessons}</div>
              <div className="stat-card-label">Total Lessons</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-icon">✅</div>
              <div className="stat-card-value">{stats.published}</div>
              <div className="stat-card-label">Published Live</div>
            </div>
            {stats.students > 0 && (
              <div className="stat-card">
                <div className="stat-card-icon">👨‍🎓</div>
                <div className="stat-card-value">{stats.students}</div>
                <div className="stat-card-label">Enrolled Students</div>
              </div>
            )}
            {stats.avgProgress > 0 && (
              <div className="stat-card">
                <div className="stat-card-icon">📈</div>
                <div className="stat-card-value">{stats.avgProgress}%</div>
                <div className="stat-card-label">Avg. Class Progress</div>
              </div>
            )}
          </div>

          {/* Quick actions */}
          <div style={{ marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--ink)', marginBottom: '1rem' }}>Quick Actions</h2>
            <div className="btn-group">
              <Link to="/teacher/upload" className="btn-t btn-t-primary">📤 Upload New Resource</Link>
              <Link to="/teacher/courses" className="btn-t btn-t-outline">➕ New Course</Link>
              <Link to="/teacher/resources" className="btn-t btn-t-outline">📚 View Resources</Link>
              <Link to="/teacher/students" className="btn-t btn-t-outline">👨‍🎓 Student Roster</Link>
            </div>
          </div>

          {/* Two-column bottom: Recent Resources + Activity Feed */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '2rem' }}>

            {/* Recent resources */}
            {recentResources.length > 0 && (
              <div>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--ink)', marginBottom: '1rem' }}>Recent Resources</h2>
                {recentResources.map(r => (
                  <div key={r.id} className="t-card" style={{ marginBottom: '0.75rem' }}>
                    <div className="t-card-header">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="t-card-title">{r.title}</div>
                        <div className="t-card-meta">{r.file_type?.toUpperCase()} · {new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                      </div>
                      <span className={`status-badge status-${r.processing_status}`}>
                        {statusDot(r.processing_status)} {r.processing_status?.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                ))}
                <Link to="/teacher/resources" style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--accent)' }}>View all {stats.resources} resources →</Link>
              </div>
            )}

            {/* Activity feed */}
            {activity.length > 0 && (
              <div>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--ink)', marginBottom: '1rem' }}>Recent Activity</h2>
                {activity.map(a => (
                  <div key={a.id} className="t-card" style={{ marginBottom: '0.75rem', display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '1.4rem', lineHeight: 1 }}>{a.icon}</span>
                    <div>
                      <div style={{ fontSize: '0.88rem', color: 'var(--ink)', lineHeight: 1.5 }}>{a.text}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', marginTop: '0.25rem' }}>{timeAgo(a.time)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        </>
      )}
    </div>
  );
}
