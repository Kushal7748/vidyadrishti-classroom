/**
 * Vidhyadhirsti — Teacher Upload & Analyse
 * Upload PDF/DOCX/PPTX/TXT, trigger Gemma analysis, show results.
 */

import { useState, useRef, useCallback } from 'react';
import { useAuth } from '../../auth/useAuth';
import './TeacherDashboard.css';

const SUBJECTS = ['Mathematics', 'Science', 'English', 'Hindi', 'EVS', 'Social Studies', 'Art', 'Other'];
const GRADES = [1, 2, 3, 4];

const STATUS_LABELS = {
  uploaded: { label: 'Uploaded', dot: '⚪' },
  extracting: { label: 'Extracting text…', dot: '🟡', anim: true },
  analyzing: { label: 'Gemma analysing…', dot: '🟡', anim: true },
  analysis_ready: { label: 'Analysis ready', dot: '🔵' },
  conflict_flagged: { label: 'Conflicts flagged', dot: '🔴' },
  approved: { label: 'Approved', dot: '🟢' },
  failed: { label: 'Failed', dot: '❌' },
};

export function TeacherUpload() {
  const { getAccessToken } = useAuth();
  const fileRef = useRef(null);

  // Form state
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Science');
  const [grade, setGrade] = useState(3);
  const [referenceUrl, setReferenceUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragging, setDragging] = useState(false);

  // Pipeline state
  const [uploadLoading, setUploadLoading] = useState(false);
  const [analyzeLoading, setAnalyzeLoading] = useState(false);
  const [approveLoading, setApproveLoading] = useState(false);
  const [error, setError] = useState('');
  const [resource, setResource] = useState(null);    // uploaded resource
  const [analysis, setAnalysis] = useState(null);   // Gemma analysis result
  const [teacherNotes, setTeacherNotes] = useState('');
  const [approved, setApproved] = useState(false);

  const authHeader = () => ({ Authorization: `Bearer ${getAccessToken()}` });

  // ── Helper ──────────────────────────────────────────────────────────────────
  const parseResponse = async (res, fallbackMessage) => {
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      if (!res.ok) {
        throw new Error(text || `${fallbackMessage} (HTTP ${res.status})`);
      }
      throw new Error(`${fallbackMessage}: Unexpected server response format`);
    }
    if (!res.ok) {
      throw new Error(data.error || data.message || `${fallbackMessage} (HTTP ${res.status})`);
    }
    return data;
  };

  // ── Upload ──────────────────────────────────────────────────────────────────
  const handleUpload = async (e) => {
    e.preventDefault();
    setError('');
    setResource(null);
    setAnalysis(null);
    setApproved(false);

    if (!selectedFile && !referenceUrl.trim()) {
      setError('Please select a file or enter a reference URL.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a title for this resource.');
      return;
    }

    setUploadLoading(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('subject', subject);
      formData.append('grade', grade);
      if (selectedFile) formData.append('file', selectedFile);
      if (referenceUrl.trim()) formData.append('referenceUrl', referenceUrl.trim());

      const res = await fetch('/api/teacher/resources/upload', {
        method: 'POST',
        headers: authHeader(),
        body: formData,
      });
      const json = await parseResponse(res, 'Upload failed');
      setResource(json.resource);

      // Auto-trigger analysis immediately so the teacher gets summary & syllabus check in one step!
      setAnalyzeLoading(true);
      try {
        const aRes = await fetch(`/api/teacher/resources/${json.resource.id}/analyze`, {
          method: 'POST',
          headers: { ...authHeader(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ grade, subject }),
        });
        const aJson = await parseResponse(aRes, 'Analysis failed');
        if (aJson.analysis) {
          setAnalysis(aJson.analysis);
          setResource(r => ({ ...r, processing_status: aJson.analysis.status || 'analysis_ready' }));
        } else {
          setError(aJson.error || 'Document saved. Click "Analyse with Gemma" below to review.');
        }
      } catch (aErr) {
        setError(aErr.message || 'Document uploaded. Click "Analyse with Gemma" to generate the review.');
      } finally {
        setAnalyzeLoading(false);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadLoading(false);
    }
  };

  // ── Manual Analyse fallback ──────────────────────────────────────────────────
  const handleAnalyze = async () => {
    if (!resource) return;
    setError('');
    setAnalyzeLoading(true);
    try {
      const res = await fetch(`/api/teacher/resources/${resource.id}/analyze`, {
        method: 'POST',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ grade, subject }),
      });
      const json = await parseResponse(res, 'Analysis failed');
      setAnalysis(json.analysis);
      setResource(r => ({ ...r, processing_status: json.analysis?.status || 'analysis_ready' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setAnalyzeLoading(false);
    }
  };

  // ── Approve ─────────────────────────────────────────────────────────────────
  const handleApprove = async () => {
    if (!resource) return;
    setError('');
    setApproveLoading(true);
    try {
      const res = await fetch(`/api/teacher/resources/${resource.id}/approve`, {
        method: 'POST',
        headers: { ...authHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacherNotes }),
      });
      const json = await parseResponse(res, 'Approval failed');
      setApproved(true);
      setResource(r => ({ ...r, processing_status: 'approved' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setApproveLoading(false);
    }
  };

  // ── Drag & drop ─────────────────────────────────────────────────────────────
  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      setSelectedFile(file);
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  }, [title]);

  const step = resource ? (analysis ? (approved ? 4 : 3) : 2) : 1;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">📤 Upload & Analyse</h1>
        <p className="page-sub">Upload your teaching material → Gemma analyses it → You review and approve.</p>
      </div>

      {/* Progress steps */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
        {['Upload', 'Analyse', 'Review', 'Approve'].map((s, i) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{
              width: 28, height: 28, borderRadius: '50%',
              background: step > i ? 'linear-gradient(135deg, #ff6b00, #ff8f3d)' : 'rgba(15,23,42,0.06)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.78rem', fontWeight: 700, color: step > i ? 'white' : 'var(--ink-soft)',
              border: step === i+1 ? '2px solid var(--accent)' : '1px solid transparent',
            }}>{step > i ? '✓' : i + 1}</div>
            <span style={{ fontSize: '0.82rem', color: step === i+1 ? 'var(--accent)' : step > i ? '#047857' : 'var(--ink-soft)', fontWeight: step === i+1 ? 700 : 500 }}>{s}</span>
            {i < 3 && <span style={{ color: 'var(--ink-faint)' }}>→</span>}
          </div>
        ))}
      </div>

      {error && <div className="t-alert t-alert-error" role="alert">⚠️ {error}</div>}

      {/* STEP 1: Upload form */}
      {!resource && (
        <form onSubmit={handleUpload}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div className="t-form-group" style={{ gridColumn: '1/-1' }}>
              <label className="t-form-label" htmlFor="res-title">Resource Title *</label>
              <input id="res-title" type="text" className="t-form-input"
                placeholder="e.g. Chapter 3 — Plants" value={title}
                onChange={e => setTitle(e.target.value)} required />
            </div>
            <div className="t-form-group">
              <label className="t-form-label" htmlFor="res-subject">Subject</label>
              <select id="res-subject" className="t-form-select" value={subject} onChange={e => setSubject(e.target.value)}>
                {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="t-form-group">
              <label className="t-form-label" htmlFor="res-grade">Target Grade</label>
              <select id="res-grade" className="t-form-select" value={grade} onChange={e => setGrade(parseInt(e.target.value))}>
                {GRADES.map(g => <option key={g} value={g}>Class {g}</option>)}
              </select>
            </div>
          </div>

          {/* File drop zone */}
          <div
            className={`upload-zone ${dragging ? 'dragging' : ''}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <input ref={fileRef} type="file" accept=".pdf,.docx,.pptx,.txt,.md"
              style={{ display: 'none' }}
              onChange={e => {
                const f = e.target.files[0];
                if (f) { setSelectedFile(f); if (!title) setTitle(f.name.replace(/\.[^.]+$/, '')); }
              }} />
            <div className="upload-zone-icon">{selectedFile ? '📄' : '📤'}</div>
            <div className="upload-zone-title">
              {selectedFile ? selectedFile.name : 'Drop file here or click to browse'}
            </div>
            <div className="upload-zone-sub">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(0)} KB · ${selectedFile.type || 'unknown'}`
                : 'PDF, DOCX, PPTX, TXT, MD · Max 20 MB'}
            </div>
          </div>

          <div style={{ textAlign: 'center', color: '#475569', fontSize: '0.85rem', margin: '-0.5rem 0 1rem' }}>or</div>

          <div className="t-form-group">
            <label className="t-form-label" htmlFor="res-url">Reference URL (optional)</label>
            <input id="res-url" type="url" className="t-form-input"
              placeholder="https://..." value={referenceUrl}
              onChange={e => setReferenceUrl(e.target.value)} />
          </div>

          <button type="submit" className="btn-t btn-t-primary" id="upload-submit-btn" disabled={uploadLoading || analyzeLoading}>
            {uploadLoading || analyzeLoading ? (
              <><span className="spinner" /> Reading Document & Analysing with Gemma…</>
            ) : (
              '🚀 Upload & Analyse with Gemma'
            )}
          </button>
        </form>
      )}

      {/* STEP 2: Resource uploaded — run analysis */}
      {resource && !analysis && (
        <div className="t-card">
          <div className="t-card-header">
            <div>
              <div className="t-card-title">{resource.title}</div>
              <div className="t-card-meta">{resource.file_type?.toUpperCase()} · Uploaded</div>
            </div>
            <span className={`status-badge status-${resource.processing_status}`}>
              {STATUS_LABELS[resource.processing_status]?.label || resource.processing_status}
            </span>
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--ink-soft)', marginBottom: '1.25rem' }}>
            Resource saved. Now run Gemma analysis to extract concepts, detect conflicts, and generate a lesson plan.
          </p>
          <div className="t-alert t-alert-info" style={{ marginBottom: '1rem' }}>
            🤖 <strong>Gemma</strong> will analyse this material for Grade {grade} {subject}. This takes 15–60 seconds. High-severity conflicts will block lesson generation until you review them.
          </div>
          <div className="btn-group">
            <button className="btn-t btn-t-primary" onClick={handleAnalyze} disabled={analyzeLoading} id="analyze-btn">
              {analyzeLoading ? <><span className="spinner" /> Gemma analysing…</> : '🧠 Analyse with Gemma'}
            </button>
            <button className="btn-t btn-t-outline" onClick={() => setResource(null)}>Upload different file</button>
          </div>
        </div>
      )}

      {/* STEP 3: Analysis results */}
      {resource && analysis && !approved && (
        <div>
          <div className="t-card">
            <div className="t-card-header">
              <div>
                <div className="t-card-title">{resource.title}</div>
                <div className="t-card-meta">Gemma analysis complete · {analysis.gemmaModel || analysis.model || 'Gemma 4'}</div>
              </div>
              <span className={`status-badge status-${resource.processing_status}`}>
                {STATUS_LABELS[resource.processing_status]?.label || resource.processing_status}
              </span>
            </div>
          </div>

          <div className="analysis-panel">
            {/* Source summary */}
            {analysis.sourceSummary && (
              <div className="analysis-section">
                <div className="analysis-section-title">📋 Content Summary</div>
                <p style={{ fontSize: '0.875rem', color: 'var(--ink)', lineHeight: 1.6 }}>{analysis.sourceSummary}</p>
              </div>
            )}

            {/* Concepts */}
            {analysis.concepts?.length > 0 && (
              <div className="analysis-section">
                <div className="analysis-section-title">💡 Extracted Concepts ({analysis.concepts.length})</div>
                <div>{analysis.concepts.map(c => (
                  <span key={c.id} className="concept-chip" title={c.summary}>
                    {c.title}
                    {c.confidence < 0.7 && <span style={{ color: '#f59e0b', fontSize: '0.7rem' }}>⚠️</span>}
                  </span>
                ))}</div>
              </div>
            )}

            {/* Syllabus alignment verification banner */}
            {analysis.syllabusMatch === true && (
              <div className="t-alert t-alert-success" style={{ marginBottom: '0.75rem' }}>
                ✅ <strong>NCERT Curriculum Verified:</strong> This material aligns with the Class {grade} {subject} curriculum.
                {analysis.syllabusNotes && (
                  <div style={{ fontSize: '0.8rem', marginTop: '0.25rem', color: '#065f46' }}>
                    {analysis.syllabusNotes}
                  </div>
                )}
              </div>
            )}
            {analysis.syllabusMatch === false && (
              <div className="t-alert t-alert-warning" style={{ marginBottom: '0.75rem' }}>
                ⚠️ <strong>Curriculum mismatch detected:</strong> This material may not align with the Class {grade} {subject} NCERT syllabus.
                {analysis.syllabusNotes && (
                  <div style={{ fontSize: '0.82rem', marginTop: '0.25rem' }}>
                    {analysis.syllabusNotes}
                  </div>
                )}
                <span style={{ fontSize: '0.8rem', marginTop: '0.35rem', display: 'block' }}>
                  Please double-verify that you uploaded the correct PDF. If you still want to use it, you can approve and publish it below.
                </span>
              </div>
            )}

            {/* Conflicts */}
            {analysis.conflicts?.length > 0 ? (
              <div className="analysis-section">
                <div className="analysis-section-title" style={{ color: '#ef4444' }}>
                  ⚠️ Flagged Issues ({analysis.conflicts.length}) — REVIEW REQUIRED
                </div>
                {analysis.conflicts.map((c, i) => (
                  <div key={i} className="conflict-item">
                    <div className="conflict-claim">&ldquo;{c.claim}&rdquo;</div>
                    <div className="conflict-issue">Issue: {c.issue}</div>
                    <div className="conflict-suggestion">✏️ {c.suggestion}</div>
                    <span className={`status-badge status-${c.severity === 'high' ? 'conflict_flagged' : 'analysis_ready'}`}
                      style={{ marginTop: '0.4rem' }}>
                      {c.severity?.toUpperCase()} severity
                    </span>
                  </div>
                ))}
                {analysis.note && (
                  <div className="t-alert t-alert-warning" style={{ marginTop: '0.75rem' }}>{analysis.note}</div>
                )}
              </div>
            ) : (
              <div className="t-alert t-alert-success">✅ No conflicts detected with standard curriculum.</div>
            )}

            {/* Lesson plan preview */}
            {analysis.lessonPlan && (
              <div className="analysis-section">
                <div className="analysis-section-title">📖 Generated Lesson Plan Preview</div>
                <div className="lesson-preview">
                  <div className="lesson-preview-header">
                    <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--ink)' }}>{analysis.lessonPlan.title}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-soft)', marginTop: '0.25rem' }}>
                      {analysis.lessonPlan.segments?.length} segments · {analysis.lessonPlan.quiz?.length} quiz questions
                    </div>
                  </div>
                  <div className="lesson-preview-body">
                    {analysis.lessonPlan.segments?.slice(0, 2).map((seg, i) => (
                      <div key={i} className="lesson-segment-card">
                        <div className="lesson-segment-heading">{seg.heading}</div>
                        {seg.sentences?.slice(0, 2).map((s, j) => (
                          <div key={j} className="lesson-segment-sentence">• {s}</div>
                        ))}
                      </div>
                    ))}
                    {analysis.lessonPlan.segments?.length > 2 && (
                      <div style={{ fontSize: '0.78rem', color: '#475569', textAlign: 'center' }}>
                        +{analysis.lessonPlan.segments.length - 2} more segments…
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Teacher notes + approve */}
          <div style={{ marginTop: '1.5rem' }}>
            <div className="t-form-group">
              <label className="t-form-label" htmlFor="teacher-notes">Your Notes (optional)</label>
              <textarea id="teacher-notes" className="t-form-textarea"
                placeholder="Add any corrections, context, or adjustments for your students…"
                value={teacherNotes} onChange={e => setTeacherNotes(e.target.value)} />
            </div>
            <div className="t-alert t-alert-info" style={{ marginBottom: '1rem' }}>
              By approving, you confirm that this material is accurate and appropriate for your students.
            </div>
            <div className="btn-group">
              <button className="btn-t btn-t-success" onClick={handleApprove} disabled={approveLoading} id="approve-btn">
                {approveLoading ? <><span className="spinner" /> Approving…</> : '✅ Approve & Publish to Students'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Approved */}
      {approved && (
        <div className="t-alert t-alert-success" style={{ padding: '1.5rem', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>✅</div>
          <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '0.4rem' }}>Resource Approved & Published!</div>
          <div style={{ fontSize: '0.875rem', marginBottom: '1rem', color: '#065f46' }}>
            This lesson is now <strong>live</strong> — students will see it in their classroom dashboard and can start it immediately.
          </div>
          <div className="btn-group" style={{ justifyContent: 'center' }}>
            <a href="/" target="_blank" rel="noreferrer" className="btn-t btn-t-primary">🎒 Preview Student View</a>
            <button className="btn-t btn-t-outline" onClick={() => {
              setResource(null); setAnalysis(null); setApproved(false); setTitle(''); setSelectedFile(null);
            }}>Upload another</button>
          </div>
        </div>
      )}
    </div>
  );
}
