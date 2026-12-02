import { useState } from "react";
import "./StudentReportModal.css";

export function StudentReportModal({
  report,
  isOpen,
  onClose,
  onRetry,
  onExitToDashboard,
}) {
  const [showAllQuestions, setShowAllQuestions] = useState(false);

  if (!isOpen || !report) return null;

  const {
    student,
    lesson,
    scores,
    quizReview,
    attentionTelemetry,
    participationTelemetry,
    bloomsProfile,
    diagnosis,
  } = report;

  const handlePrint = () => {
    window.print();
  };

  const questionsToShow = showAllQuestions
    ? quizReview?.questions || []
    : (quizReview?.questions || []).slice(0, 3);

  return (
    <div className="report-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="report-modal-card" onClick={(e) => e.stopPropagation()}>
        
        {/* Close Button */}
        <button className="report-close-btn" onClick={onClose} title="Close Report">
          ✕
        </button>

        {/* ── Header: Identity & Overall Score ── */}
        <header className="report-header">
          <div className="report-brand-row">
            <div className="report-logo-box">
              <img src="/vidyadrishti_logo.jpg" alt="VidyaDrishti" />
            </div>
            <div className="report-title-meta">
              <span className="report-sanskrit-tag">{scores?.sanskritMotto || "Peak Spatial Knowledge"}</span>
              <h2>Student Performance Report</h2>
              <div className="report-subtitle">
                {student?.name} · Class {student?.grade} · {lesson?.subject}: {lesson?.topic}
              </div>
            </div>
          </div>

          <div className="report-score-hero">
            <div className="score-circle">
              {scores?.compositeScore}%
            </div>
            <div className="score-hero-details">
              <span className="score-hero-badge">
                {scores?.badgeEmoji} Grade {scores?.letterGrade}
              </span>
              <span className="score-hero-tier">
                {scores?.tierTitle}
              </span>
            </div>
          </div>
        </header>

        {/* ── 4 Analytical KPI Metric Cards ── */}
        <div className="report-metrics-grid">
          
          {/* 1. Quiz Accuracy */}
          <div className="kpi-card">
            <span className="kpi-icon">🎯</span>
            <div className="kpi-value">{scores?.quizAccuracyPercent}%</div>
            <div className="kpi-label">Concept Mastery</div>
            <div className="kpi-sub">{quizReview?.correctCount} of {quizReview?.totalQuestions} correct</div>
          </div>

          {/* 2. Focus & Attention Index */}
          <div className="kpi-card">
            <span className="kpi-icon">👁️</span>
            <div className="kpi-value">{scores?.attentionIndex}%</div>
            <div className="kpi-label">Spatial Focus</div>
            <div className="kpi-sub">{attentionTelemetry?.focusDrops || 0} attention lapses</div>
          </div>

          {/* 3. 3D Drishti Participation */}
          <div className="kpi-card">
            <span className="kpi-icon">✋</span>
            <div className="kpi-value">{scores?.participationIndex}%</div>
            <div className="kpi-label">3D Participation</div>
            <div className="kpi-sub">{participationTelemetry?.gestureInteractions || 0} gesture inputs</div>
          </div>

          {/* 4. Lesson Duration */}
          <div className="kpi-card">
            <span className="kpi-icon">⏱️</span>
            <div className="kpi-value">{lesson?.durationMinutes || "1.0"}m</div>
            <div className="kpi-label">Time in Session</div>
            <div className="kpi-sub">{quizReview?.avgResponseTimeSec}s avg speed</div>
          </div>

        </div>

        {/* ── Bloom's Cognitive Taxonomy Profile ── */}
        <section className="blooms-section">
          <div className="blooms-header">
            <span>🧠 Bloom&apos;s Cognitive & Spatial Taxonomy Profile</span>
            <span style={{ fontSize: 11, fontFamily: "JetBrains Mono, monospace", color: "#E03622", fontWeight: 700 }}>
              AI EVALUATION ENGINE
            </span>
          </div>

          <div className="blooms-grid">
            <div className="bloom-item">
              <div className="bloom-label-row">
                <span>Concept Recall</span>
                <span>{bloomsProfile?.remember || 90}%</span>
              </div>
              <div className="bloom-track">
                <div className="bloom-fill" style={{ width: `${bloomsProfile?.remember || 90}%` }} />
              </div>
            </div>

            <div className="bloom-item">
              <div className="bloom-label-row">
                <span>Conceptual Understanding</span>
                <span>{bloomsProfile?.understand || 85}%</span>
              </div>
              <div className="bloom-track">
                <div className="bloom-fill" style={{ width: `${bloomsProfile?.understand || 85}%` }} />
              </div>
            </div>

            <div className="bloom-item">
              <div className="bloom-label-row">
                <span>Problem Solving & Application</span>
                <span>{bloomsProfile?.apply || 82}%</span>
              </div>
              <div className="bloom-track">
                <div className="bloom-fill" style={{ width: `${bloomsProfile?.apply || 82}%` }} />
              </div>
            </div>

            <div className="bloom-item">
              <div className="bloom-label-row">
                <span>Direct 3D Spatial Perception</span>
                <span>{bloomsProfile?.spatialPerception || 92}%</span>
              </div>
              <div className="bloom-track">
                <div className="bloom-fill" style={{ width: `${bloomsProfile?.spatialPerception || 92}%` }} />
              </div>
            </div>
          </div>
        </section>

        {/* ── AI Acharya Pedagogical Diagnosis ── */}
        <section className="diagnosis-section">
          <div className="diagnosis-title">
            <span>💡 AI Acharya Pedagogical Diagnosis & Growth Plan</span>
          </div>

          <ul className="diagnosis-list">
            {(diagnosis?.strengths || []).map((str, i) => (
              <li key={`str-${i}`} className="diagnosis-item">
                <span className="diagnosis-icon" style={{ color: "#10B981" }}>✓</span>
                <span><strong>Strength:</strong> {str}</span>
              </li>
            ))}
            {(diagnosis?.growthAreas || []).map((ga, i) => (
              <li key={`ga-${i}`} className="diagnosis-item">
                <span className="diagnosis-icon" style={{ color: "#E03622" }}>✦</span>
                <span><strong>Growth Area:</strong> {ga}</span>
              </li>
            ))}
          </ul>

          {diagnosis?.nextStepPlan && (
            <div className="diagnosis-next-plan">
              <strong>🚀 Personalized Next Step:</strong> {diagnosis.nextStepPlan}
            </div>
          )}
        </section>

        {/* ── Quiz Questions Review ── */}
        {quizReview?.questions && quizReview.questions.length > 0 && (
          <section className="quiz-review-section">
            <div className="quiz-review-header">
              <span>📝 Classroom Assessment Review ({quizReview.questions.length} questions)</span>
              {quizReview.questions.length > 3 && (
                <button
                  type="button"
                  style={{ background: "none", border: "none", color: "#E03622", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
                  onClick={() => setShowAllQuestions(!showAllQuestions)}
                >
                  {showAllQuestions ? "Show Less" : "View All Questions"}
                </button>
              )}
            </div>

            <div className="quiz-items-list">
              {questionsToShow.map((q, idx) => (
                <div key={idx} className="quiz-item-row">
                  <div className="quiz-item-header">
                    <span style={{ color: "#065F46", fontFamily: "JetBrains Mono, monospace" }}>
                      Q{idx + 1} · Concept: {q.conceptId}
                    </span>
                    <span className={`quiz-ans-pill ${q.isCorrect ? "correct" : "incorrect"}`}>
                      {q.isCorrect ? "✓ Correct" : "✕ Needs Review"}
                    </span>
                  </div>
                  <div className="quiz-q-text">{q.question}</div>
                  <div style={{ fontSize: 12, color: "#064E3B", display: "flex", gap: 14 }}>
                    <span>Selected: <strong>{q.options?.[q.pickedIndex] || "None"}</strong></span>
                    {!q.isCorrect && (
                      <span style={{ color: "#065F46" }}>Correct Answer: <strong>{q.options?.[q.correctIndex] || "Correct Option"}</strong></span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Modal Footer Controls ── */}
        <footer className="report-actions-row">
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" className="report-btn secondary" onClick={handlePrint}>
              🖨️ Print / Save Marksheet
            </button>
            {onRetry && (
              <button type="button" className="report-btn secondary" onClick={onRetry}>
                🔄 Replay Lesson
              </button>
            )}
          </div>

          <button
            type="button"
            className="report-btn primary"
            onClick={onExitToDashboard || onClose}
          >
            🏫 Back to Dashboard
          </button>
        </footer>

      </div>
    </div>
  );
}
