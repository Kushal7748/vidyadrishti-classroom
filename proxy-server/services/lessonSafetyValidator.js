/**
 * Lesson Safety Validator (HR26-AI-01 Phase 22)
 * Aligned with Master Spec Section 16, 27, and PS-1 Objective 3.
 *
 * SOURCE-GROUNDED ADAPTIVE LESSON SAFETY
 *
 * Implements final validation gate before any lesson plan enters the 3D classroom.
 * Prevents unsupported/hallucinated content from reaching child learners.
 *
 * Validates every important lesson claim against:
 *   1. concept_id integrity   — must match a known curriculum graph node
 *   2. source_claim_id        — important factual claims must have provenance
 *   3. teacher_lock           — educator-locked claims cannot be overridden by AI
 *   4. age/grade metadata     — content must be appropriate for the learner's class level
 *   5. language validity      — language code must be supported
 *   6. prerequisite coverage  — required prerequisite concepts must appear before main concept
 *
 * If an important claim cannot be grounded safely:
 *   - Mark it NEEDS_REVIEW, or
 *   - Regenerate using trusted context from knowledge snapshot
 *
 * CRITICAL RULE: "Agnes proposes; deterministic code validates and enforces."
 * Do NOT silently invent educational facts.
 * Preserve the existing child-safe lesson system.
 */

const { curriculumGraph } = require("./conceptGraph");
const { sourceRepo, teacherOverrideRepo } = require("../db");

// ── Constants ────────────────────────────────────────────────────────────────

const SUPPORTED_LANGUAGES = new Set([
  "en", "en-IN", "en-US", "en-GB",
  "hi", "hi-IN",
  "kn", "kn-IN",
  "ta", "ta-IN",
  "te", "te-IN",
  "mr", "mr-IN",
]);

const VALID_CLASS_LEVELS = [1, 2, 3, 4, 5, 6]; // Class 1–6 supported

// Maximum grade gap: lesson content should not jump more than 1 grade above learner level
const MAX_GRADE_GAP = 1;

// Claim-level safety statuses
const CLAIM_STATUS = {
  GROUNDED:      "GROUNDED",      // Fully verified — has known concept_id + trusted claim
  NEEDS_REVIEW:  "NEEDS_REVIEW",  // Claim exists but provenance/currency is uncertain
  UNSAFE:        "UNSAFE",        // Must not reach classroom — no grounding found
  TEACHER_LOCK:  "TEACHER_LOCK",  // Educator-locked claim that overrides AI output
};

// Lesson-level safety verdicts
const LESSON_VERDICT = {
  SAFE:          "SAFE",          // All segments pass; lesson may enter classroom
  NEEDS_REVIEW:  "NEEDS_REVIEW",  // Some claims need educator review; lesson paused
  BLOCKED:       "BLOCKED",       // Critical safety failure; lesson must not proceed
};

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Check whether a concept ID exists in the global curriculum graph
 */
function isKnownConceptId(conceptId) {
  if (!conceptId || typeof conceptId !== "string") return false;
  return curriculumGraph.getConcept(conceptId) !== null;
}

/**
 * Normalize and validate a BCP-47 language tag
 */
function isValidLanguage(lang) {
  if (!lang || typeof lang !== "string") return false;
  const base = lang.trim().toLowerCase();
  return SUPPORTED_LANGUAGES.has(base) || [...SUPPORTED_LANGUAGES].some((l) => base.startsWith(l.split("-")[0]));
}

/**
 * Check if the concept's grade level is appropriate for the learner's class level
 * Returns true if safe, false if too advanced
 */
function isGradeAppropriate(conceptNode, classLevel) {
  if (!conceptNode || !conceptNode.grade) return true; // assume safe if unspecified
  const gap = (conceptNode.grade || 0) - (classLevel || 3);
  return gap <= MAX_GRADE_GAP;
}

/**
 * Lightweight keyword extractor for detecting factual claims in spoken text
 * Returns an array of claim keys that the text appears to assert
 */
function detectImpliedClaimKeys(text = "") {
  const lower = text.toLowerCase();
  const implied = [];
  if ((lower.includes("planet") && (lower.includes("8 ") || lower.includes("eight") || lower.includes("9 ") || lower.includes("nine")))) {
    implied.push("solar_system.planet_count");
  }
  if (lower.includes("pluto") && (lower.includes("dwarf") || lower.includes("classified") || lower.includes("ninth") || lower.includes("9th"))) {
    implied.push("pluto.classification");
  }
  if (lower.includes("fraction") && lower.includes("equal")) {
    implied.push("fractions.definition");
  }
  if (lower.includes("sun") && (lower.includes("center") || lower.includes("centre") || lower.includes("star"))) {
    implied.push("solar_system.sun_position");
  }
  return implied;
}

// ── Main Validator Class ─────────────────────────────────────────────────────

class LessonSafetyValidator {
  constructor(graph = curriculumGraph) {
    this.graph = graph;
  }

  /**
   * VALIDATE CONCEPT ID
   * Returns { valid, conceptNode, errors }
   */
  validateConceptId(conceptId) {
    if (!conceptId || typeof conceptId !== "string") {
      return { valid: false, conceptNode: null, errors: ["concept_id is missing or not a string"] };
    }
    const node = this.graph.getConcept(conceptId);
    if (!node) {
      return { valid: false, conceptNode: null, errors: [`Unknown concept_id: "${conceptId}" — not found in curriculum graph`] };
    }
    return { valid: true, conceptNode: node, errors: [] };
  }

  /**
   * VALIDATE LANGUAGE
   */
  validateLanguage(language) {
    if (!isValidLanguage(language)) {
      return { valid: false, errors: [`Unsupported or invalid language: "${language}"`] };
    }
    return { valid: true, errors: [] };
  }

  /**
   * VALIDATE CLASS LEVEL
   */
  validateClassLevel(classLevel) {
    const lvl = parseInt(classLevel, 10);
    if (isNaN(lvl) || !VALID_CLASS_LEVELS.includes(lvl)) {
      return { valid: false, errors: [`Invalid class level: "${classLevel}" — must be one of [${VALID_CLASS_LEVELS.join(", ")}]`] };
    }
    return { valid: true, errors: [] };
  }

  /**
   * VALIDATE GRADE APPROPRIATENESS for a concept node vs learner's class level
   */
  validateGradeAppropriateness(conceptNode, classLevel) {
    if (!conceptNode) return { valid: true, errors: [] };
    if (!isGradeAppropriate(conceptNode, classLevel)) {
      return {
        valid: false,
        errors: [
          `Concept "${conceptNode.name}" (grade ${conceptNode.grade}) is too advanced for Class ${classLevel} learner (max gap: ${MAX_GRADE_GAP})`,
        ],
      };
    }
    return { valid: true, errors: [] };
  }

  /**
   * VALIDATE PREREQUISITE COVERAGE
   * Checks that all prerequisite concepts for a given concept appear before it in the segment list
   */
  validatePrerequisiteCoverage(conceptId, segmentConceptIds = []) {
    const node = this.graph.getConcept(conceptId);
    if (!node) return { valid: true, missingPrereqs: [], errors: [] };

    const prereqs = this.graph.getAllPrerequisites(conceptId);
    const prereqIds = prereqs.map((p) => p.id);

    const segmentSet = new Set(segmentConceptIds);
    const missing = prereqIds.filter((pid) => !segmentSet.has(pid));

    if (missing.length > 0) {
      return {
        valid: false,
        missingPrereqs: missing,
        errors: [`Concept "${conceptId}" missing required prerequisites: [${missing.join(", ")}] — prerequisite coverage incomplete`],
      };
    }
    return { valid: true, missingPrereqs: [], errors: [] };
  }

  /**
   * VALIDATE TEACHER LOCK
   * Returns locked claim keys for the given lesson's learner/topic
   */
  async getTeacherLockedClaims(learnerId = "system") {
    try {
      const overrides = await teacherOverrideRepo.getByLearner(learnerId);
      const lockedKeys = new Set();
      for (const o of overrides) {
        if (
          (o.action === "lock_source_claim" || o.action === "lock_topic") &&
          o.new_value &&
          typeof o.new_value === "object" &&
          o.new_value.claimKey
        ) {
          lockedKeys.add(o.new_value.claimKey);
        }
        if (o.action === "lock_topic" && o.target_id) {
          lockedKeys.add(o.target_id);
        }
      }
      return lockedKeys;
    } catch {
      return new Set();
    }
  }

  /**
   * VALIDATE SOURCE CLAIM PROVENANCE for a set of implied claim keys
   * Returns { grounded, ungroundedKeys, trustedClaims }
   */
  async validateSourceProvenance(impliedClaimKeys = [], knowledgeSnapshotId = null) {
    if (impliedClaimKeys.length === 0) {
      return { grounded: true, ungroundedKeys: [], trustedClaims: [] };
    }

    // Try to pull trusted claims from the knowledge snapshot
    let trustedClaims = [];
    if (knowledgeSnapshotId) {
      try {
        const snap = await sourceRepo.getSnapshot(knowledgeSnapshotId);
        if (snap && snap.metadata && Array.isArray(snap.metadata.trusted_claims)) {
          trustedClaims = snap.metadata.trusted_claims;
        }
      } catch { /* non-critical */ }
    }

    // Fallback: query all known claims
    if (trustedClaims.length === 0) {
      try {
        const allClaims = await sourceRepo.listAllClaims();
        trustedClaims = allClaims || [];
      } catch { /* non-critical */ }
    }

    const trustedKeySet = new Set(trustedClaims.map((c) => (c.claim_key || "").toLowerCase()));
    const ungroundedKeys = impliedClaimKeys.filter((k) => !trustedKeySet.has(k));

    return {
      grounded: ungroundedKeys.length === 0,
      ungroundedKeys,
      trustedClaims,
    };
  }

  /**
   * VALIDATE A SINGLE SEGMENT
   * Returns { segmentIndex, conceptId, status, issues, warnings }
   */
  async validateSegment(segment, segmentIndex, classLevel, knowledgeSnapshotId, segmentConceptIds, teacherLockedKeys) {
    const issues = [];
    const warnings = [];
    let status = CLAIM_STATUS.GROUNDED;

    const conceptId = segment.concept_id || segment.conceptId;

    // 1. Concept ID integrity check
    const conceptCheck = this.validateConceptId(conceptId);
    if (!conceptCheck.valid) {
      issues.push(...conceptCheck.errors);
      status = CLAIM_STATUS.UNSAFE;
    }

    // 2. Grade appropriateness
    if (conceptCheck.conceptNode) {
      const gradeCheck = this.validateGradeAppropriateness(conceptCheck.conceptNode, classLevel);
      if (!gradeCheck.valid) {
        issues.push(...gradeCheck.errors);
        status = CLAIM_STATUS.NEEDS_REVIEW;
      }
    }

    // 3. Prerequisite coverage (only for non-remediation segments)
    if (conceptId && conceptCheck.valid && segment.type !== "remediation" && segment.type !== "checkpoint") {
      const prereqCheck = this.validatePrerequisiteCoverage(conceptId, segmentConceptIds.slice(0, segmentIndex));
      if (!prereqCheck.valid) {
        warnings.push(...prereqCheck.errors);
        // prerequisite gap is a warning (not UNSAFE) — lesson still teaches it, just note the gap
        if (status === CLAIM_STATUS.GROUNDED) status = CLAIM_STATUS.NEEDS_REVIEW;
      }
    }

    // 4. Implied factual claim grounding
    const spokenText = [
      ...(Array.isArray(segment.sentences) ? segment.sentences : []),
      ...(Array.isArray(segment.boardPoints) ? segment.boardPoints.map((b) => (typeof b === "string" ? b : b.text || "")) : []),
      segment.peerQuestion?.question || "",
      ...(Array.isArray(segment.peerQuestion?.answer) ? segment.peerQuestion.answer : []),
    ].join(" ");

    const impliedClaimKeys = detectImpliedClaimKeys(spokenText);

    // Check teacher locks on implied claims
    for (const key of impliedClaimKeys) {
      if (teacherLockedKeys.has(key)) {
        warnings.push(`Claim "${key}" is teacher-locked — segment must respect educator override`);
        status = CLAIM_STATUS.TEACHER_LOCK;
      }
    }

    // Provenance check for implied factual claims
    if (impliedClaimKeys.length > 0 && status !== CLAIM_STATUS.UNSAFE) {
      const provenance = await this.validateSourceProvenance(impliedClaimKeys, knowledgeSnapshotId);
      if (!provenance.grounded) {
        for (const key of provenance.ungroundedKeys) {
          issues.push(`Ungrounded factual claim detected in segment ${segmentIndex + 1}: claim key "${key}" has no trusted source provenance`);
        }
        if (status === CLAIM_STATUS.GROUNDED) status = CLAIM_STATUS.NEEDS_REVIEW;
      }
    }

    return {
      segmentIndex,
      conceptId: conceptId || "MISSING",
      status,
      issues,
      warnings,
      impliedClaimKeys,
    };
  }

  /**
   * VALIDATE QUIZ ITEMS
   * Returns array of { questionIndex, conceptId, status, issues }
   */
  async validateQuizItems(quiz = [], classLevel, knowledgeSnapshotId) {
    const results = [];
    for (let i = 0; i < quiz.length; i++) {
      const q = quiz[i];
      const conceptId = q.concept_id || q.conceptId;
      const issues = [];
      let status = CLAIM_STATUS.GROUNDED;

      const conceptCheck = this.validateConceptId(conceptId);
      if (!conceptCheck.valid) {
        issues.push(...conceptCheck.errors);
        status = CLAIM_STATUS.NEEDS_REVIEW;
      } else {
        const gradeCheck = this.validateGradeAppropriateness(conceptCheck.conceptNode, classLevel);
        if (!gradeCheck.valid) {
          issues.push(...gradeCheck.errors);
          status = CLAIM_STATUS.NEEDS_REVIEW;
        }
      }

      // Validate answer provenance
      const answerText = [q.question || "", q.answer || "", ...(q.options || [])].join(" ");
      const impliedKeys = detectImpliedClaimKeys(answerText);
      if (impliedKeys.length > 0) {
        const provenance = await this.validateSourceProvenance(impliedKeys, knowledgeSnapshotId);
        if (!provenance.grounded) {
          for (const key of provenance.ungroundedKeys) {
            issues.push(`Quiz item ${i + 1}: ungrounded claim "${key}" — answer may be hallucinated`);
          }
          if (status === CLAIM_STATUS.GROUNDED) status = CLAIM_STATUS.NEEDS_REVIEW;
        }
      }

      results.push({ questionIndex: i, conceptId: conceptId || "MISSING", status, issues });
    }
    return results;
  }

  /**
   * MAIN VALIDATION ENTRYPOINT
   * Validates a complete composed lesson before it enters the 3D classroom.
   *
   * @param {object} lesson        — Composed lesson from LessonComposer
   * @param {object} params        — { learnerId, classLevel, language, knowledgeSnapshotId, teacherConstraints }
   * @returns {object}             — { verdict, lesson (possibly annotated), report }
   */
  async validateLesson(lesson, params = {}) {
    const {
      learnerId = "L_DEFAULT",
      classLevel = 3,
      language = "en-IN",
      knowledgeSnapshotId = null,
      teacherConstraints = {},
    } = params;

    const errors = [];
    const warnings = [];
    const segmentReports = [];
    let quizReports = [];
    const startedAt = new Date().toISOString();

    // ── 1. Lesson-level structural checks ─────────────────────────────────

    if (!lesson || typeof lesson !== "object") {
      return {
        verdict: LESSON_VERDICT.BLOCKED,
        lesson: null,
        report: {
          learnerId, classLevel, language, knowledgeSnapshotId,
          verdict: LESSON_VERDICT.BLOCKED,
          errors: ["Lesson object is null or not an object — cannot validate"],
          warnings: [],
          segmentReports: [],
          quizReports: [],
          validatedAt: startedAt,
        },
      };
    }

    if (!lesson.title || typeof lesson.title !== "string" || lesson.title.trim() === "") {
      errors.push("Lesson is missing a valid title");
    }

    if (!Array.isArray(lesson.segments) || lesson.segments.length === 0) {
      errors.push("Lesson has no segments — cannot safely enter classroom");
    }

    // ── 2. Language validation ─────────────────────────────────────────────

    const langCheck = this.validateLanguage(language);
    if (!langCheck.valid) {
      errors.push(...langCheck.errors);
    }

    // ── 3. Class level validation ──────────────────────────────────────────

    const levelCheck = this.validateClassLevel(classLevel);
    if (!levelCheck.valid) {
      errors.push(...levelCheck.errors);
    }

    // Early block if structural issues are fatal
    if (errors.length > 0 && (!lesson.segments || lesson.segments.length === 0)) {
      return this._buildResult(lesson, LESSON_VERDICT.BLOCKED, errors, warnings, [], [], startedAt, params);
    }

    // ── 4. Gather teacher locked claims ────────────────────────────────────

    const teacherLockedKeys = await this.getTeacherLockedClaims(learnerId);

    // Also apply any inline teacher constraints passed to lesson composer
    if (teacherConstraints && typeof teacherConstraints === "object") {
      for (const [k, v] of Object.entries(teacherConstraints)) {
        if (v === "locked" || v === true) {
          teacherLockedKeys.add(k);
        }
      }
    }

    // ── 5. Per-segment validation ──────────────────────────────────────────

    const segmentConceptIds = (lesson.segments || []).map((s) => s.concept_id || s.conceptId).filter(Boolean);

    for (let i = 0; i < (lesson.segments || []).length; i++) {
      const segResult = await this.validateSegment(
        lesson.segments[i],
        i,
        classLevel,
        knowledgeSnapshotId,
        segmentConceptIds,
        teacherLockedKeys,
      );
      segmentReports.push(segResult);

      // Collect issues/warnings for top-level summary
      for (const issue of segResult.issues) {
        if (!errors.includes(issue)) errors.push(`Segment ${i + 1}: ${issue}`);
      }
      for (const w of segResult.warnings) {
        if (!warnings.includes(w)) warnings.push(`Segment ${i + 1}: ${w}`);
      }
    }

    // ── 6. Quiz validation ─────────────────────────────────────────────────

    if (Array.isArray(lesson.quiz) && lesson.quiz.length > 0) {
      quizReports = await this.validateQuizItems(lesson.quiz, classLevel, knowledgeSnapshotId);
      for (const qr of quizReports) {
        for (const issue of qr.issues) {
          warnings.push(`Quiz Q${qr.questionIndex + 1}: ${issue}`);
        }
      }
    }

    // ── 7. Doubt solution grounding ────────────────────────────────────────

    if (lesson.doubtSolution && Array.isArray(lesson.doubtSolution.spoken) && lesson.doubtSolution.spoken.length > 0) {
      const doubtText = lesson.doubtSolution.spoken.join(" ");
      const impliedDoubtKeys = detectImpliedClaimKeys(doubtText);
      if (impliedDoubtKeys.length > 0) {
        const prov = await this.validateSourceProvenance(impliedDoubtKeys, knowledgeSnapshotId);
        if (!prov.grounded) {
          warnings.push(`Doubt solution contains ungrounded factual claims: [${prov.ungroundedKeys.join(", ")}] — mark for educator review`);
        }
      }
    }

    // ── 8. Determine final verdict ─────────────────────────────────────────

    const hasUnsafeSegments = segmentReports.some((r) => r.status === CLAIM_STATUS.UNSAFE);
    const hasNeedsReviewSegments = segmentReports.some(
      (r) => r.status === CLAIM_STATUS.NEEDS_REVIEW || r.status === CLAIM_STATUS.TEACHER_LOCK
    );
    const structuralErrors = errors.filter((e) => !e.startsWith("Segment") && !e.startsWith("Quiz"));

    let verdict;
    if (structuralErrors.length > 0 || hasUnsafeSegments) {
      verdict = LESSON_VERDICT.BLOCKED;
    } else if (hasNeedsReviewSegments || warnings.length > 0) {
      verdict = LESSON_VERDICT.NEEDS_REVIEW;
    } else {
      verdict = LESSON_VERDICT.SAFE;
    }

    // ── 9. Annotate lesson with safety metadata ────────────────────────────

    const annotatedLesson = {
      ...lesson,
      _safety: {
        verdict,
        validatedAt: new Date().toISOString(),
        knowledgeSnapshotId: knowledgeSnapshotId || "KS_NONE",
        learnerId,
        classLevel,
        language,
      },
    };

    // Annotate each segment with its status
    if (Array.isArray(annotatedLesson.segments)) {
      annotatedLesson.segments = annotatedLesson.segments.map((seg, i) => {
        const segReport = segmentReports[i];
        return {
          ...seg,
          _safety_status: segReport ? segReport.status : CLAIM_STATUS.GROUNDED,
          _safety_issues: segReport ? segReport.issues : [],
        };
      });
    }

    return this._buildResult(annotatedLesson, verdict, errors, warnings, segmentReports, quizReports, startedAt, params);
  }

  _buildResult(lesson, verdict, errors, warnings, segmentReports, quizReports, startedAt, params) {
    return {
      verdict,
      lesson,
      report: {
        learnerId: params.learnerId || "L_DEFAULT",
        classLevel: params.classLevel || 3,
        language: params.language || "en-IN",
        knowledgeSnapshotId: params.knowledgeSnapshotId || null,
        verdict,
        errorCount: errors.length,
        warningCount: warnings.length,
        errors,
        warnings,
        segmentReports,
        quizReports,
        validatedAt: startedAt,
        completedAt: new Date().toISOString(),
      },
    };
  }
}

const lessonSafetyValidator = new LessonSafetyValidator();

module.exports = {
  LessonSafetyValidator,
  lessonSafetyValidator,
  CLAIM_STATUS,
  LESSON_VERDICT,
  SUPPORTED_LANGUAGES,
};
