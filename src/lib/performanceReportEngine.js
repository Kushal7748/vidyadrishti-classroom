/**
 * VidyaDrishti 3D — Student Performance & Evaluation Engine
 * 
 * Captures real-time classroom telemetry:
 * - Quiz MCQ accuracy, question response times, concept IDs
 * - Face gaze focus, attention drops, and sleepiness alerts
 * - Touchless gesture Drishti interactions and hand-raise doubts
 * - Cognitive Bloom's taxonomy mapping & pedagogical diagnostic feedback
 */

class StudentPerformanceReportEngine {
  constructor() {
    this.currentSession = null;
  }

  /**
   * Initializes a new session tracking performance for the learner.
   */
  startSession(config = {}) {
    const learnerName = config.userName || "Explorer";
    const learnerId = config.learnerId || `learner_${learnerName.toLowerCase().replace(/\s+/g, "_")}`;

    this.currentSession = {
      sessionId: `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      learnerId,
      studentName: learnerName,
      grade: config.classLevel || 3,
      subject: config.subject || "Science",
      topic: config.topic || "Lesson",
      teacherName: config.teacher?.name || "Acharya",
      startTime: Date.now(),
      endTime: null,
      durationSeconds: 0,

      // Telemetry buckets
      quizAttempts: [],
      attentionEvents: {
        focusDrops: 0,
        sleepinessAlerts: 0,
        totalFocusSeconds: 0,
        focusLossSeconds: 0,
      },
      participation: {
        handRaises: 0,
        doubtsAsked: [],
        gestureInteractions: 0,
        whiteboardInteractions: 0,
        solarTourInteractions: 0,
        assistanceRequests: [],
      },
      conceptsCovered: [],
    };

    return this.currentSession;
  }

  /**
   * Records a student's answer to a quiz MCQ.
   */
  recordQuizAnswer(questionData, pickedIndex, isCorrect, responseTimeMs = 0) {
    if (!this.currentSession) return;

    const attempt = {
      questionIndex: questionData.index ?? this.currentSession.quizAttempts.length,
      question: questionData.question || "Concept question",
      options: questionData.options || [],
      correctIndex: questionData.correct,
      pickedIndex,
      isCorrect: Boolean(isCorrect),
      conceptId: questionData.concept_id || questionData.conceptId || "C_CORE",
      responseTimeMs: Math.max(100, responseTimeMs),
      timestamp: Date.now(),
    };

    this.currentSession.quizAttempts.push(attempt);
    if (!this.currentSession.conceptsCovered.includes(attempt.conceptId)) {
      this.currentSession.conceptsCovered.push(attempt.conceptId);
    }
  }

  /**
   * Records attention lapse or sleepiness alert.
   */
  recordAttentionLapse(type = "focus_drop", durationMs = 3000) {
    if (!this.currentSession) return;
    if (type === "sleepy") {
      this.currentSession.attentionEvents.sleepinessAlerts += 1;
    } else {
      this.currentSession.attentionEvents.focusDrops += 1;
      this.currentSession.attentionEvents.focusLossSeconds += Math.round(durationMs / 1000);
    }
  }

  /**
   * Records touchless gesture interaction.
   */
  recordGestureInteraction(kind = "gesture") {
    if (!this.currentSession) return;
    if (kind === "hand_raise") {
      this.currentSession.participation.handRaises += 1;
    } else if (kind === "whiteboard") {
      this.currentSession.participation.whiteboardInteractions += 1;
    } else if (kind === "solar") {
      this.currentSession.participation.solarTourInteractions += 1;
    } else {
      this.currentSession.participation.gestureInteractions += 1;
    }
  }

  /**
   * Records silent inclusive assistance requests (self-advocacy telemetry).
   */
  recordAssistanceEvent(presetId = "help") {
    if (!this.currentSession) return;
    if (!Array.isArray(this.currentSession.participation.assistanceRequests)) {
      this.currentSession.participation.assistanceRequests = [];
    }
    this.currentSession.participation.assistanceRequests.push({
      presetId,
      timestamp: Date.now(),
    });
  }

  /**
   * Records doubt asked by the student.
   */
  recordDoubt(doubtText, answered = true) {
    if (!this.currentSession) return;
    this.currentSession.participation.doubtsAsked.push({
      text: doubtText,
      answered,
      timestamp: Date.now(),
    });
  }

  /**
   * Computes comprehensive analytics, grades, and narrative pedagogical report.
   */
  generateReport(lessonPlan = null) {
    if (!this.currentSession) return null;

    const s = this.currentSession;
    s.endTime = Date.now();
    s.durationSeconds = Math.max(1, Math.round((s.endTime - s.startTime) / 1000));

    // 1. Quiz Analytics
    const totalQuestions = s.quizAttempts.length;
    const correctCount = s.quizAttempts.filter((a) => a.isCorrect).length;
    const quizAccuracyPercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 100;
    const avgResponseTimeSec = totalQuestions > 0
      ? (s.quizAttempts.reduce((acc, q) => acc + q.responseTimeMs, 0) / (totalQuestions * 1000)).toFixed(1)
      : "0.0";

    // 2. Attention & Engagement Index (0-100)
    const focusPenalty = (s.attentionEvents.focusDrops * 5) + (s.attentionEvents.sleepinessAlerts * 10);
    const attentionIndex = Math.max(55, Math.min(100, 100 - focusPenalty));

    // 3. 3D Spatial Participation Index (0-100)
    const participationTotal =
      (s.participation.gestureInteractions * 4) +
      (s.participation.handRaises * 15) +
      (s.participation.doubtsAsked.length * 10) +
      (s.participation.solarTourInteractions * 8) +
      (s.participation.whiteboardInteractions * 5);
    const participationIndex = Math.max(60, Math.min(100, 60 + Math.min(40, participationTotal)));

    // 4. Overall Composite Mastery Score (0-100)
    const compositeScore = Math.round(
      (quizAccuracyPercent * 0.45) +
      (attentionIndex * 0.25) +
      (participationIndex * 0.30)
    );

    // 5. Letter Grade & Sanskrit Recognition
    let letterGrade = "A+";
    let tierTitle = "Spatial Master";
    let sanskritMotto = "Peak Spatial Knowledge";
    let badgeEmoji = "🌟";

    if (compositeScore >= 90) {
      letterGrade = "A+";
      tierTitle = "Cosmic Spatial Master";
      sanskritMotto = "Supreme Knowledge — Ultimate Achievement";
      badgeEmoji = "👑";
    } else if (compositeScore >= 80) {
      letterGrade = "A";
      tierTitle = "Advanced Spatial Explorer";
      sanskritMotto = "Well Done — Knowledge is Growing";
      badgeEmoji = "🚀";
    } else if (compositeScore >= 70) {
      letterGrade = "B+";
      tierTitle = "Active Inquisitive Learner";
      sanskritMotto = "Be Steady — Practice Leads to Mastery";
      badgeEmoji = "⭐";
    } else {
      letterGrade = "B";
      tierTitle = "Developing Spatial Explorer";
      sanskritMotto = "Keep Practising Continuously";
      badgeEmoji = "🌱";
    }

    // 6. Cognitive Bloom's Taxonomy Profile
    const bloomsProfile = {
      remember: Math.min(100, Math.round(quizAccuracyPercent * 0.95 + 5)),
      understand: Math.min(100, Math.round(quizAccuracyPercent * 0.90 + (s.participation.doubtsAsked.length > 0 ? 10 : 0))),
      apply: Math.min(100, Math.round(compositeScore * 0.88 + 8)),
      spatialPerception: Math.min(100, Math.round(participationIndex * 0.94 + 6)),
    };

    // 7. Auto-Generated Pedagogical Diagnosis
    const diagnosis = this._generateDiagnosis({
      studentName: s.studentName,
      subject: s.subject,
      topic: s.topic,
      accuracy: quizAccuracyPercent,
      attentionIndex,
      participationTotal,
      doubtsCount: s.participation.doubtsAsked.length,
      correctCount,
      totalQuestions,
    });

    const report = {
      reportId: `REP_${s.sessionId}`,
      generatedAt: new Date().toISOString(),
      student: {
        name: s.studentName,
        learnerId: s.learnerId,
        grade: s.grade,
      },
      lesson: {
        subject: s.subject,
        topic: s.topic,
        teacherName: s.teacherName,
        durationMinutes: (s.durationSeconds / 60).toFixed(1),
        durationSeconds: s.durationSeconds,
      },
      scores: {
        compositeScore,
        quizAccuracyPercent,
        attentionIndex,
        participationIndex,
        letterGrade,
        tierTitle,
        sanskritMotto,
        badgeEmoji,
      },
      quizReview: {
        totalQuestions,
        correctCount,
        avgResponseTimeSec,
        questions: s.quizAttempts,
      },
      attentionTelemetry: {
        focusDrops: s.attentionEvents.focusDrops,
        sleepinessAlerts: s.attentionEvents.sleepinessAlerts,
        focusLossSeconds: s.attentionEvents.focusLossSeconds,
        attentionIndex,
      },
      participationTelemetry: {
        handRaises: s.participation.handRaises,
        doubtsAsked: s.participation.doubtsAsked,
        gestureInteractions: s.participation.gestureInteractions,
        whiteboardInteractions: s.participation.whiteboardInteractions,
        assistanceRequests: s.participation.assistanceRequests || [],
      },
      bloomsProfile,
      diagnosis,
    };

    // Save to localStorage & optionally sync with backend
    this._persistReportLocally(report);
    this._syncReportWithBackend(report);

    return report;
  }

  /**
   * Synthesizes actionable feedback for student, teacher, and parents.
   */
  _generateDiagnosis({ studentName, subject, topic, accuracy, attentionIndex, doubtsCount, correctCount, totalQuestions }) {
    let strengths = [];
    let growthAreas = [];
    let nextStepPlan = "";

    if (accuracy >= 80) {
      strengths.push(`Flawless grasp of core ${topic} concepts (${correctCount}/${totalQuestions} quiz answers correct).`);
    } else {
      growthAreas.push(`Review foundational definitions for ${topic} — missed ${totalQuestions - correctCount} question(s).`);
    }

    if (attentionIndex >= 85) {
      strengths.push(`Sustained high gaze focus and active spatial posture throughout the lesson.`);
    } else {
      growthAreas.push(`Brief attentional drift detected during segment transitions. Recommend 2-minute visual pauses.`);
    }

    if (doubtsCount > 0) {
      strengths.push(`Exemplary inquisitiveness: proactively raised hands to clarify doubts with the AI teacher.`);
    }

    // Default fallbacks if empty
    if (strengths.length === 0) {
      strengths.push(`Completed the interactive 3D session with curiosity and active presence.`);
    }
    if (growthAreas.length === 0) {
      growthAreas.push(`Ready for advanced multi-body spatial problem-solving in the next grade module.`);
    }

    nextStepPlan = accuracy >= 80
      ? `Advance to the next conceptual chapter in ${subject}. Encourage exploring the interactive 3D simulation sandbox.`
      : `Re-run the 3-minute 3D interactive model recap for ${topic} before proceeding to new chapters.`;

    return {
      strengths,
      growthAreas,
      nextStepPlan,
      teacherNote: `${studentName} demonstrated strong spatial aptitude in today's ${subject} class. Direct 3D perception is accelerating concept retention.`,
    };
  }

  /**
   * Persists report in localStorage for offline review and dashboard recall.
   */
  _persistReportLocally(report) {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      const KEY = "vidyadrishti_student_reports";
      const existing = JSON.parse(window.localStorage.getItem(KEY) || "[]");
      existing.unshift(report);
      // Keep up to 30 recent reports
      window.localStorage.setItem(KEY, JSON.stringify(existing.slice(0, 30)));
      window.localStorage.setItem("vidyadrishti_latest_report", JSON.stringify(report));
    } catch (err) {
      console.warn("[performanceEngine] Failed to save report locally:", err);
    }
  }

  /**
   * Asynchronously submits performance report to the server.
   */
  async _syncReportWithBackend(report) {
    try {
      if (typeof window === "undefined" || !window.fetch) return;
      await fetch(`/api/learners/${encodeURIComponent(report.student.learnerId)}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(report),
      });
    } catch (_) {
      // Non-blocking sync
    }
  }

  /**
   * Retrieves all historical reports from localStorage.
   */
  getStoredReports() {
    try {
      if (typeof window === "undefined" || !window.localStorage) return [];
      const KEY = "vidyadrishti_student_reports";
      return JSON.parse(window.localStorage.getItem(KEY) || "[]");
    } catch (_) {
      return [];
    }
  }

  /**
   * Retrieves latest report.
   */
  getLatestReport() {
    try {
      if (typeof window === "undefined" || !window.localStorage) return null;
      const r = window.localStorage.getItem("vidyadrishti_latest_report");
      return r ? JSON.parse(r) : null;
    } catch (_) {
      return null;
    }
  }
}

// Singleton export
export const performanceEngine = new StudentPerformanceReportEngine();
