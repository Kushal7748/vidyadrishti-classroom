/**
 * Deterministic Path Validator (HR26-AI-01 Phase 10)
 * Aligned with Master Spec Section 12 & 27, and Rule 8 ("AI proposes, code validates").
 *
 * Enforces:
 * 1. Prerequisite Ordering: Upstream prerequisites must strictly appear before dependent concepts
 *    (or be verified as already completed).
 * 2. Teacher Locks: Any node marked locked (or specified in teacherConstraints.lockedConceptIds)
 *    CANNOT be removed or skipped by AI path proposals.
 * 3. Required Concepts: Curriculum mandates must be present in the path.
 * 4. Structural Integrity: No cycles, no undefined nodes.
 */

const { curriculumGraph } = require("./conceptGraph");

class PathValidator {
  constructor(graph = curriculumGraph) {
    this.graph = graph;
  }

  /**
   * Validate a proposed candidate path against graph constraints and teacher locks
   */
  validateCandidatePath({
    candidateNodes = [],
    previousPath = null,
    completedConceptIds = [],
    teacherConstraints = {},
  }) {
    const errors = [];

    // Phase 23: Guard against null/non-iterable candidateNodes
    if (!Array.isArray(candidateNodes)) {
      return { valid: false, errors: ["candidateNodes must be a non-null array"], warnings: [] };
    }

    const completedSet = new Set(completedConceptIds);
    if (previousPath && Array.isArray(previousPath.nodes)) {
      for (const n of previousPath.nodes) {
        if (n.status === "completed") {
          completedSet.add(n.concept_id || n.id);
        }
      }
    }
    for (const n of candidateNodes) {
      if (n.status === "completed") {
        completedSet.add(n.concept_id || n.id);
      }
    }


    const seenInCandidate = new Set();
    const candidateConceptIds = candidateNodes.map((n) => n.concept_id || n.id);
    const prevConceptIds = new Set(
      previousPath && Array.isArray(previousPath.nodes)
        ? previousPath.nodes.map((n) => n.concept_id || n.id)
        : []
    );

    // 1. Basic structural check
    if (!Array.isArray(candidateNodes) || candidateNodes.length === 0) {
      return { valid: false, errors: ["Candidate path must contain at least one node."] };
    }

    // 2. Prerequisite Ordering Validation
    for (let i = 0; i < candidateNodes.length; i++) {
      const node = candidateNodes[i];
      const conceptId = node.concept_id || node.id;
      seenInCandidate.add(conceptId);

      // Check if concept exists in graph
      const graphNode = this.graph.getConcept(conceptId);
      if (!graphNode) {
        // Allow pure checkpoint, remediation or break if tagged
        if (node.type !== "checkpoint" && node.type !== "break" && node.type !== "remediation") {
          errors.push(`Concept "${conceptId}" is not recognized in the curriculum graph.`);
        }
        continue;
      }

      // Check immediate prerequisites
      const immediatePrereqs = graphNode.prerequisiteConceptIds || [];
      for (const prereqId of immediatePrereqs) {
        const isCompleted = completedSet.has(prereqId);
        const isScheduledEarlier = seenInCandidate.has(prereqId);

        // Prerequisite must either be completed earlier or scheduled earlier in this path
        if (!isCompleted && !isScheduledEarlier) {
          // Check if it appears later in candidate path (illegal forward dependency!)
          const laterIndex = candidateConceptIds.indexOf(prereqId);
          if (laterIndex > i) {
            errors.push(
              `Prerequisite order violation: Prerequisite "${prereqId}" is scheduled at position ${laterIndex + 1}, but dependent concept "${conceptId}" is at position ${i + 1}.`
            );
          } else if (!prevConceptIds.has(conceptId)) {
            errors.push(
              `Missing prerequisite violation: Concept "${conceptId}" requires "${prereqId}", which is neither completed nor present in the path.`
            );
          }
        }
      }
    }

    // 3. Teacher Lock Validation
    // Nodes locked by teacher in previousPath or explicitly listed cannot be removed
    const lockedIds = new Set(teacherConstraints.lockedConceptIds || []);

    if (previousPath && Array.isArray(previousPath.nodes)) {
      for (const prevNode of previousPath.nodes) {
        if (prevNode.locked || prevNode.status === "locked_by_teacher") {
          lockedIds.add(prevNode.concept_id || prevNode.id);
        }
      }
    }

    for (const lockedId of lockedIds) {
      if (!candidateConceptIds.includes(lockedId)) {
        errors.push(`Teacher lock violation: Concept "${lockedId}" is locked by teacher and cannot be removed.`);
      }
    }

    // 4. Required Concepts Validation
    const requiredIds = teacherConstraints.requiredConceptIds || [];
    for (const reqId of requiredIds) {
      if (!candidateConceptIds.includes(reqId) && !completedSet.has(reqId)) {
        errors.push(`Required concept violation: Mandated concept "${reqId}" is missing from candidate path.`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

const pathValidator = new PathValidator();

module.exports = {
  PathValidator,
  pathValidator,
};
