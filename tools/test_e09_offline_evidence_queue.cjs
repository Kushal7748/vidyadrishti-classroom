// tools/test_e09_offline_evidence_queue.cjs
// Automated test suite for Phase E09: Local Persistence, Offline Evidence Queue & Sync Contract

const assert = require('assert');

console.log('=== Starting Phase E09: Local Persistence, Offline Evidence Queue & Sync Contract ===\n');

let passedTests = 0;
let totalTests = 0;

function test(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
  }
}

const {
  EVIDENCE_SCHEMA_VERSION,
  SYNC_STATUS,
  EVIDENCE_TYPE,
  createEvidenceEvent,
  validateEvidenceEvent,
  buildSyncQueue,
  deduplicateEvents,
  mergePaths,
} = require('../proxy-server/services/offlineEvidenceQueue.js');

// ─────────────────────────────────────────────
// SECTION 1: Evidence Event Creation & Schema
// ─────────────────────────────────────────────

test('createEvidenceEvent returns a valid event object', () => {
  const ev = createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT,
    evidenceValue: 1.0,
  });
  assert(ev.eventId && typeof ev.eventId === 'string', 'eventId must be a string');
  assert(ev.schemaVersion === EVIDENCE_SCHEMA_VERSION, 'schemaVersion must match');
  assert(ev.syncStatus === SYNC_STATUS.PENDING, 'New events must start as PENDING');
  assert(ev.timestamp, 'timestamp is required');
  assert.strictEqual(ev.conceptId, 'C_GRAVITY_ORBIT');
  assert.strictEqual(ev.evidenceValue, 1.0);
});

test('createEvidenceEvent uses provided eventId for testing determinism', () => {
  const ev = createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: EVIDENCE_TYPE.QUIZ_INCORRECT,
    evidenceValue: 0.0,
    eventId: 'test-event-001',
  });
  assert.strictEqual(ev.eventId, 'test-event-001');
});

test('createEvidenceEvent throws on missing learnerPseudoId', () => {
  assert.throws(() => createEvidenceEvent({
    conceptId: 'C_INNER_PLANETS',
    evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT,
    evidenceValue: 1.0,
  }), /learnerPseudoId/);
});

test('createEvidenceEvent throws on missing conceptId', () => {
  assert.throws(() => createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT,
    evidenceValue: 1.0,
  }), /conceptId/);
});

test('createEvidenceEvent throws on invalid evidenceType', () => {
  assert.throws(() => createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: 'FAKE_TYPE',
    evidenceValue: 1.0,
  }), /evidenceType/);
});

test('createEvidenceEvent throws when evidenceValue is not a number', () => {
  assert.throws(() => createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT,
    evidenceValue: 'yes',
  }), /evidenceValue/);
});

test('Evidence event does NOT store raw audio fields', () => {
  const ev = createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: EVIDENCE_TYPE.DOUBT_RAISED,
    evidenceValue: 0.5,
  });
  assert(!ev.rawAudio, 'rawAudio must not exist');
  assert(!ev.audioBlob, 'audioBlob must not exist');
  assert(!ev.transcript, 'transcript must not be stored by default');
});

// ─────────────────────────────────────────────
// SECTION 2: validateEvidenceEvent
// ─────────────────────────────────────────────

test('validateEvidenceEvent accepts a valid event', () => {
  const ev = createEvidenceEvent({
    learnerPseudoId: 'session_xyz',
    conceptId: 'C_SOLAR_SYS',
    evidenceType: EVIDENCE_TYPE.LESSON_COMPLETED,
    evidenceValue: 1.0,
  });
  const { valid, errors } = validateEvidenceEvent(ev);
  assert(valid, `Should be valid but errors: ${errors.join('; ')}`);
});

test('validateEvidenceEvent rejects null', () => {
  const { valid } = validateEvidenceEvent(null);
  assert(!valid);
});

test('validateEvidenceEvent rejects missing eventId', () => {
  const ev = createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT,
    evidenceValue: 1.0,
  });
  const { valid, errors } = validateEvidenceEvent({ ...ev, eventId: '' });
  assert(!valid);
  assert(errors.some(e => e.includes('eventId')));
});

// ─────────────────────────────────────────────
// SECTION 3: Append-Only Queue
// ─────────────────────────────────────────────

test('buildSyncQueue appends a valid event to empty queue', () => {
  const ev = createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT,
    evidenceValue: 1.0,
  });
  const { queue, added } = buildSyncQueue([], ev);
  assert(added, 'Event should be added');
  assert.strictEqual(queue.length, 1);
});

test('buildSyncQueue rejects duplicate eventId (deduplication)', () => {
  const ev = createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT,
    evidenceValue: 1.0,
    eventId: 'dup-id-001',
  });
  const { queue: q1 } = buildSyncQueue([], ev);
  const { queue: q2, added } = buildSyncQueue(q1, ev); // same eventId
  assert(!added, 'Duplicate should not be added');
  assert.strictEqual(q2.length, 1, 'Queue length should remain 1');
});

test('buildSyncQueue accumulates multiple distinct events', () => {
  const makeEv = (id, type) => createEvidenceEvent({
    learnerPseudoId: 'session_abc',
    conceptId: 'C_GRAVITY_ORBIT',
    evidenceType: type,
    evidenceValue: 1.0,
    eventId: id,
  });
  let q = [];
  const r1 = buildSyncQueue(q, makeEv('ev-001', EVIDENCE_TYPE.QUIZ_CORRECT));
  const r2 = buildSyncQueue(r1.queue, makeEv('ev-002', EVIDENCE_TYPE.QUIZ_INCORRECT));
  const r3 = buildSyncQueue(r2.queue, makeEv('ev-003', EVIDENCE_TYPE.DOUBT_RAISED));
  assert.strictEqual(r3.queue.length, 3);
});

test('buildSyncQueue throws on invalid event object', () => {
  assert.throws(() => buildSyncQueue([], { broken: true }), /Invalid event/);
});

// ─────────────────────────────────────────────
// SECTION 4: deduplicateEvents (after server ack)
// ─────────────────────────────────────────────

test('deduplicateEvents removes confirmed events from queue', () => {
  const ev1 = createEvidenceEvent({ learnerPseudoId: 's', conceptId: 'C_A', evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT, evidenceValue: 1, eventId: 'e1' });
  const ev2 = createEvidenceEvent({ learnerPseudoId: 's', conceptId: 'C_A', evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT, evidenceValue: 1, eventId: 'e2' });
  const ev3 = createEvidenceEvent({ learnerPseudoId: 's', conceptId: 'C_A', evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT, evidenceValue: 1, eventId: 'e3' });
  const queue = [ev1, ev2, ev3];
  const { queue: result, removedCount } = deduplicateEvents(queue, ['e1', 'e3']);
  assert.strictEqual(result.length, 1, 'Should keep only unconfirmed event');
  assert.strictEqual(result[0].eventId, 'e2');
  assert.strictEqual(removedCount, 2);
});

test('deduplicateEvents with empty confirmed list keeps all events', () => {
  const ev = createEvidenceEvent({ learnerPseudoId: 's', conceptId: 'C_A', evidenceType: EVIDENCE_TYPE.QUIZ_CORRECT, evidenceValue: 1, eventId: 'keep' });
  const { queue } = deduplicateEvents([ev], []);
  assert.strictEqual(queue.length, 1);
});

// ─────────────────────────────────────────────
// SECTION 5: Path Merge & Conflict Resolution
// ─────────────────────────────────────────────

const basePath = (v, updatedAt, source = 'auto') => ({
  version: v,
  nodes: ['A', 'B'],
  updatedAt,
  source,
});

test('Educator override always wins over local offline path', () => {
  const local = basePath('v2', '2024-06-02T10:00:00Z', 'local');
  const server = basePath('v3', '2024-06-01T10:00:00Z', 'educator');
  const { resolved, reason } = mergePaths(local, server);
  assert(reason.includes('Educator override'), `Expected educator override, got: ${reason}`);
  assert.strictEqual(resolved.version, 'v3');
});

test('Server auto-path wins when more recent than local offline path', () => {
  const local = basePath('v2', '2024-06-01T08:00:00Z');
  const server = basePath('v3', '2024-06-02T10:00:00Z');
  const { resolved, conflict } = mergePaths(local, server);
  assert(!conflict, 'No conflict when server is newer');
  assert.strictEqual(resolved.version, 'v3');
});

test('Local offline path surfaced as conflict when more recent than server auto-path', () => {
  const local = basePath('v5', '2024-06-03T12:00:00Z', 'local');
  const server = basePath('v4', '2024-06-01T10:00:00Z');
  const { resolved, conflict, reason } = mergePaths(local, server);
  assert(conflict, 'Should surface conflict when local is newer');
  assert(reason.includes('local'), `Expected local-path reason, got: ${reason}`);
  assert.strictEqual(resolved.version, 'v5');
});

test('mergePaths throws when either path is missing', () => {
  assert.throws(() => mergePaths(null, basePath('v1', '2024-01-01T00:00:00Z')), /required/);
  assert.throws(() => mergePaths(basePath('v1', '2024-01-01T00:00:00Z'), null), /required/);
});

// ─────────────────────────────────────────────
// RESULTS
// ─────────────────────────────────────────────

console.log(`\nResults: ${passedTests}/${totalTests} E09 tests passed.`);
if (passedTests !== totalTests) process.exit(1);
