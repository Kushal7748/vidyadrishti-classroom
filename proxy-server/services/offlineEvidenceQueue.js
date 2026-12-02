/**
 * Local Persistence & Offline Evidence Queue (E09)
 * Vidhyadhirsti — Repository abstraction for offline-first learner data
 *
 * Provides:
 *  - EVIDENCE_SCHEMA_VERSION  — current event schema version
 *  - createEvidenceEvent      — build a valid, schema-stamped evidence event
 *  - validateEvidenceEvent    — validate an event object
 *  - SYNC_STATUS              — enum of sync states
 *  - buildSyncQueue           — manage the append-only offline evidence queue
 *  - deduplicateEvents        — remove duplicate events by stable event ID
 *  - mergePaths               — conflict resolution between local and server paths
 *
 * Storage layer:
 *  - Web: sessionStorage for in-session preferences; localStorage for small prefs;
 *    IndexedDB-style key/value store abstraction for evidence queue.
 *    (Actual IndexedDB calls are in a separate idbStore.js; this module is pure logic.)
 *  - Android (future): Capacitor SQLite plugin would implement the same interface.
 *
 * Rules (from spec):
 *  - Never store raw voice audio by default.
 *  - Every event gets a stable client-generated event ID (UUID v4-style).
 *  - Learner ID stored only as pseudonymous reference (hashed session token).
 *  - Append-only queue; deduplicate server ingestion by event ID.
 *  - Sync rules: connectivity loss → queue; retry with exponential backoff;
 *    partial errors → preserve unsynced events.
 */

'use strict';

const EVIDENCE_SCHEMA_VERSION = '1.0';

/**
 * Sync status enum
 */
const SYNC_STATUS = Object.freeze({
  PENDING: 'pending',
  SYNCING: 'syncing',
  SYNCED: 'synced',
  FAILED: 'failed',
  CONFLICT: 'conflict',
});

/**
 * Evidence event types (maps to PS-1 engine event types)
 */
const EVIDENCE_TYPE = Object.freeze({
  QUIZ_CORRECT: 'quiz_correct',
  QUIZ_INCORRECT: 'quiz_incorrect',
  DOUBT_RAISED: 'doubt_raised',
  DOUBT_RESOLVED: 'doubt_resolved',
  LESSON_STARTED: 'lesson_started',
  LESSON_COMPLETED: 'lesson_completed',
  REPEAT_REQUESTED: 'repeat_requested',
  SIMPLIFY_REQUESTED: 'simplify_requested',
});

/**
 * Generate a simple UUID v4 suitable for client-side event ID generation.
 * Not cryptographic — for deduplication only.
 * @returns {string}
 */
function generateEventId() {
  // Predictable fallback if crypto.randomUUID not available
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback: timestamp + random
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Create a validated evidence event object.
 * @param {object} params
 * @param {string} params.learnerPseudoId - hashed session token, not raw learner ID
 * @param {string} params.conceptId - concept ID from curriculum graph (e.g. 'C_GRAVITY_ORBIT')
 * @param {string} params.evidenceType - from EVIDENCE_TYPE enum
 * @param {number} params.evidenceValue - numeric value (e.g. 1.0 for correct, 0.0 for incorrect)
 * @param {string} [params.packId] - pack ID if lesson was from an offline pack
 * @param {string} [params.packVersion] - pack version string
 * @param {string} [params.eventId] - override generated ID (for testing)
 * @returns {object} complete evidence event
 */
function createEvidenceEvent({ learnerPseudoId, conceptId, evidenceType, evidenceValue, packId, packVersion, eventId }) {
  if (!learnerPseudoId) throw new Error('learnerPseudoId is required');
  if (!conceptId) throw new Error('conceptId is required');
  if (!evidenceType) throw new Error('evidenceType is required');
  if (typeof evidenceValue !== 'number') throw new Error('evidenceValue must be a number');

  const validTypes = Object.values(EVIDENCE_TYPE);
  if (!validTypes.includes(evidenceType)) {
    throw new Error(`evidenceType must be one of: ${validTypes.join(', ')}`);
  }

  return {
    eventId: eventId || generateEventId(),
    learnerPseudoId,
    conceptId,
    evidenceType,
    evidenceValue,
    timestamp: new Date().toISOString(),
    schemaVersion: EVIDENCE_SCHEMA_VERSION,
    packId: packId || null,
    packVersion: packVersion || null,
    syncStatus: SYNC_STATUS.PENDING,
  };
}

/**
 * Validate an evidence event object.
 * @param {object} event
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validateEvidenceEvent(event) {
  const errors = [];
  if (!event || typeof event !== 'object') return { valid: false, errors: ['Event must be a non-null object'] };

  if (!event.eventId || typeof event.eventId !== 'string') errors.push('eventId is required and must be a string');
  if (!event.learnerPseudoId || typeof event.learnerPseudoId !== 'string') errors.push('learnerPseudoId is required');
  if (!event.conceptId || typeof event.conceptId !== 'string') errors.push('conceptId is required');
  if (!event.evidenceType || !Object.values(EVIDENCE_TYPE).includes(event.evidenceType)) errors.push('evidenceType is invalid');
  if (typeof event.evidenceValue !== 'number') errors.push('evidenceValue must be a number');
  if (!event.timestamp) errors.push('timestamp is required');
  if (!event.schemaVersion) errors.push('schemaVersion is required');
  if (!Object.values(SYNC_STATUS).includes(event.syncStatus)) errors.push('syncStatus must be a valid SYNC_STATUS value');

  return { valid: errors.length === 0, errors };
}

/**
 * Append-only event queue manager.
 * The queue is an array; deduplication prevents double-syncing.
 *
 * @param {object[]} existingQueue - current queue array
 * @param {object} newEvent - evidence event to enqueue
 * @returns {{ queue: object[], added: boolean, reason: string }}
 */
function buildSyncQueue(existingQueue, newEvent) {
  if (!Array.isArray(existingQueue)) throw new Error('existingQueue must be an array');
  const { valid, errors } = validateEvidenceEvent(newEvent);
  if (!valid) throw new Error(`Invalid event: ${errors.join('; ')}`);

  // Deduplication: don't add if eventId already in queue
  const existing = existingQueue.find(e => e.eventId === newEvent.eventId);
  if (existing) {
    return { queue: existingQueue, added: false, reason: 'Duplicate eventId — already in queue' };
  }

  return {
    queue: [...existingQueue, newEvent],
    added: true,
    reason: 'Event appended to queue',
  };
}

/**
 * Remove events that have already been confirmed synced (by event ID).
 * @param {object[]} queue - current queue
 * @param {string[]} confirmedEventIds - array of event IDs confirmed by server
 * @returns {{ queue: object[], removedCount: number }}
 */
function deduplicateEvents(queue, confirmedEventIds) {
  if (!Array.isArray(queue)) throw new Error('queue must be an array');
  if (!Array.isArray(confirmedEventIds)) throw new Error('confirmedEventIds must be an array');

  const confirmedSet = new Set(confirmedEventIds);
  const filtered = queue.filter(e => !confirmedSet.has(e.eventId));
  return { queue: filtered, removedCount: queue.length - filtered.length };
}

/**
 * Conflict resolution: merge local offline path snapshot with server path.
 * Rule: if server path was updated more recently and is from an educator action,
 * use server path; otherwise prefer local offline path and surface conflict.
 *
 * @param {object} localPath - { version, nodes, updatedAt, source: 'local'|'server' }
 * @param {object} serverPath - { version, nodes, updatedAt, source: 'educator'|'auto' }
 * @returns {{ resolved: object, conflict: boolean, reason: string }}
 */
function mergePaths(localPath, serverPath) {
  if (!localPath || !serverPath) throw new Error('Both localPath and serverPath are required');

  const localTime = new Date(localPath.updatedAt || 0).getTime();
  const serverTime = new Date(serverPath.updatedAt || 0).getTime();

  // Educator override always wins
  if (serverPath.source === 'educator') {
    return {
      resolved: { ...serverPath, mergedAt: new Date().toISOString() },
      conflict: localPath.version !== serverPath.version,
      reason: 'Educator override from server applied — local offline changes will be discarded for path structure.',
    };
  }

  // Both are auto-generated: take the more recent
  if (serverTime > localTime) {
    return {
      resolved: { ...serverPath, mergedAt: new Date().toISOString() },
      conflict: false,
      reason: 'Server path is more recent — using server version.',
    };
  }

  if (localTime > serverTime) {
    return {
      resolved: { ...localPath, mergedAt: new Date().toISOString() },
      conflict: true,
      reason: 'Local offline path is more recent — using local version. Conflict surfaced for educator review.',
    };
  }

  // Same timestamp — no conflict
  return {
    resolved: { ...serverPath, mergedAt: new Date().toISOString() },
    conflict: false,
    reason: 'Identical timestamps — using server path.',
  };
}

module.exports = {
  EVIDENCE_SCHEMA_VERSION,
  SYNC_STATUS,
  EVIDENCE_TYPE,
  generateEventId,
  createEvidenceEvent,
  validateEvidenceEvent,
  buildSyncQueue,
  deduplicateEvents,
  mergePaths,
};
