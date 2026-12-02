/**
 * Vidhyadhirsti — Teacher Resources List
 */

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../auth/useAuth';
import { MOCK_RESOURCES } from '../../data/mockTeacherData';
import './TeacherDashboard.css';

const STATUS_LABELS = {
  uploaded: 'Uploaded', extracting: 'Extracting…', analyzing: 'Analysing…',
  analysis_ready: 'Ready to Review', conflict_flagged: 'Conflicts Flagged',
  teacher_reviewed: 'Reviewed', approved: 'Approved', failed: 'Failed',
};

export function TeacherResources() {
  const { getAccessToken } = useAuth();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(null);
  const [approvingId, setApprovingId] = useState(null);

  const handleApprove = async (id) => {
    setApprovingId(id);
    try {
      const res = await fetch(`/api/teacher/resources/${id}/approve`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ teacherNotes: '' }),
      });
      if (res.ok) {
        setResources(rs => rs.map(r => r.id === id ? { ...r, processing_status: 'approved' } : r));
        if (expanded?.id === id) {
          setExpanded(prev => prev ? { ...prev, processing_status: 'approved' } : null);
        }
      }
    } catch {
      // Ignore network errors while toggling approval
    }
    finally {
      setApprovingId(null);
    }
  };

  const headers = useCallback(() => ({
    Authorization: `Bearer ${getAccessToken()}`,
    'Content-Type': 'application/json',
  }), [getAccessToken]);

  const loadResources = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/teacher/resources', { headers: headers() });
      const json = await res.json();
      if (res.ok && json.resources && json.resources.length > 0) {
        setResources(json.resources);
      } else {
        setResources(MOCK_RESOURCES);
      }
    } catch (_) {
      setResources(MOCK_RESOURCES);
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => { loadResources(); }, [loadResources]);

  const handleDelete = async (id) => {
    if (!confirm('Delete this resource? This cannot be undone.')) return;
    setDeleteLoading(id);
    try {
      await fetch(`/api/teacher/resources/${id}`, { method: 'DELETE', headers: headers() });
    } catch (_) {
      // Local deletion for mock or network edge case
    } finally {
      setResources(rs => rs.filter(r => r.id !== id));
      if (expanded?.id === id) setExpanded(null);
      setDeleteLoading(null);
    }
  };

  const handleExpand = async (id) => {
    if (expanded?.id === id) { setExpanded(null); return; }
    const existing = resources.find(r => r.id === id);
    if (existing && existing.analysis_result) {
      setExpanded(existing);
      return;
    }
    try {
      const res = await fetch(`/api/teacher/resources/${id}`, { headers: headers() });
      const json = await res.json();
      if (res.ok && json.resource) {
        setExpanded(json.resource);
      } else if (existing) {
        setExpanded(existing);
      }
    } catch (_) {
      if (existing) setExpanded(existing);
    }
  };

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '4rem', color: '#64748b' }}>
      <div className="spinner" style={{ width: 32, height: 32, margin: '0 auto 1rem' }} />
      <div>Loading resources…</div>
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">📚 My Resources</h1>
        <p className="page-sub">All uploaded materials and their processing status.</p>
      </div>

      {error && <div className="t-alert t-alert-error">{error}</div>}

      {resources.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📂</div>
          <div className="empty-state-title">No resources yet</div>
          <div className="empty-state-sub">Upload your first teaching material to get started.</div>
        </div>
      ) : resources.map(r => (
        <div key={r.id} className="t-card">
          <div className="t-card-header">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="t-card-title">{r.title}</div>
              <div className="t-card-meta">
                {r.file_type?.toUpperCase()} ·{' '}
                {r.file_size_bytes ? `${Math.round(r.file_size_bytes / 1024)} KB · ` : ''}
                {new Date(r.created_at).toLocaleDateString()}
              </div>
            </div>
            <span className={`status-badge status-${r.processing_status}`}>
              {STATUS_LABELS[r.processing_status] || r.processing_status}
            </span>
          </div>

          {r.error_message && (
            <div className="t-alert t-alert-error" style={{ fontSize: '0.8rem', marginBottom: '0.75rem' }}>
              {r.error_message}
            </div>
          )}

          <div className="btn-group">
            <button className="btn-t btn-t-outline" onClick={() => handleExpand(r.id)}>
              {expanded?.id === r.id ? '▲ Hide details' : '▼ View details'}
            </button>
            {['analysis_ready', 'conflict_flagged', 'teacher_reviewed'].includes(r.processing_status) && (
              <button
                className="btn-t btn-t-success"
                disabled={approvingId === r.id}
                onClick={() => handleApprove(r.id)}
              >
                {approvingId === r.id ? <><span className="spinner" /> Approving…</> : '✅ Approve & Publish'}
              </button>
            )}
            <button className="btn-t btn-t-danger" disabled={deleteLoading === r.id}
              onClick={() => handleDelete(r.id)}>
              {deleteLoading === r.id ? <span className="spinner" /> : '🗑 Delete'}
            </button>
          </div>

          {expanded?.id === r.id && (
            <div className="analysis-panel" style={{ marginTop: '1rem' }}>
              {expanded.analysis_result ? (
                <>
                  <div className="analysis-section">
                    <div className="analysis-section-title">Summary</div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--ink)', lineHeight: 1.6 }}>
                      {expanded.analysis_result.sourceSummary || 'No summary available.'}
                    </p>
                  </div>
                  {expanded.analysis_result.concepts?.length > 0 && (
                    <div className="analysis-section">
                      <div className="analysis-section-title">Concepts ({expanded.analysis_result.concepts.length})</div>
                      <div>{expanded.analysis_result.concepts.map(c => (
                        <span key={c.id} className="concept-chip">{c.title}</span>
                      ))}</div>
                    </div>
                  )}
                  {expanded.analysis_result.conflicts?.length > 0 && (
                    <div className="analysis-section">
                      <div className="analysis-section-title" style={{ color: '#ef4444' }}>
                        Flagged Issues ({expanded.analysis_result.conflicts.length})
                      </div>
                      {expanded.analysis_result.conflicts.map((c, i) => (
                        <div key={i} className="conflict-item">
                          <div className="conflict-claim">&ldquo;{c.claim}&rdquo;</div>
                          <div className="conflict-issue">{c.issue}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p style={{ fontSize: '0.85rem', color: 'var(--ink-soft)' }}>
                  {expanded.processing_status === 'uploaded' || expanded.processing_status === 'analysis_ready'
                    ? 'No analysis yet. Go to Upload & Analyse to run Gemma.'
                    : 'Analysis not available.'}
                </p>
              )}
              {expanded.teacher_notes && (
                <div className="analysis-section">
                  <div className="analysis-section-title">Your Notes</div>
                  <p style={{ fontSize: '0.85rem', color: 'var(--ink)' }}>{expanded.teacher_notes}</p>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
