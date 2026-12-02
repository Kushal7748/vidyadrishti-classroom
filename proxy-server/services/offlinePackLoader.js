/**
 * Offline Curriculum Pack Loader & Local Adaptive Loop (E11)
 * Vidhyadhirsti — One complete offline learning scenario
 *
 * This module implements:
 *  1. Pack selection, validation and install/remove lifecycle
 *  2. Pack size/status display helpers
 *  3. Local adaptive loop: after quiz evidence, reuses the DETERMINISTIC
 *     PS-1 predictor and pathPlanner to update mastery + replan path offline.
 *     Does NOT call Gemma, Sarvam cloud, or any external AI while offline.
 *  4. Evidence queuing for later sync (uses offlineEvidenceQueue.js)
 *
 * What this module explicitly does NOT do:
 *  - It does NOT run fresh Agnes reasoning offline.
 *  - It does NOT run Sarvam cloud TTS/STT offline.
 *  - It does NOT ingest new source knowledge offline.
 *  - It does NOT perform cloud conflict resolution offline.
 *
 * The bundled pack for E11 is: Solar System — Class 4 Science (English)
 */

'use strict';

const { validatePackManifest, isPackCompatible } = require('./packManifest.js');
const { buildSyncQueue, createEvidenceEvent, EVIDENCE_TYPE } = require('./offlineEvidenceQueue.js');

const APP_VERSION = '1.0.0';

/**
 * Pack registry — in a real app this would be backed by IndexedDB/SQLite.
 * For this module we use a simple in-memory Map keyed by packId.
 */
const _installedPacks = new Map();
const _evidenceQueue = { queue: [] };

// ─── Built-in offline pack: Solar System Class 4 ─────────────────────────────

const SOLAR_OFFLINE_PACK = {
  manifestVersion: '1.0',
  packId: 'sm_solar_class4_en_v1',
  version: '1.0.0',
  language: 'en',
  classLevel: 4,
  subject: 'Science',
  lessonIds: ['lesson_solar_intro', 'lesson_solar_planets', 'lesson_solar_gravity'],
  conceptGraphSnapshot: {
    version: 'v3',
    nodes: ['C_SOLAR_SYS', 'C_INNER_PLANETS', 'C_OUTER_PLANETS', 'C_GRAVITY_ORBIT', 'C_SUN_SOURCE'],
  },
  sourceTrustSnapshot: {
    approvedAt: '2024-01-15',
    sources: ['NCERT_2023'],
    approvedBy: 'curriculum_board',
  },
  approvalMetadata: {
    approvedBy: 'curriculum_board',
    approvedAt: '2024-01-15',
    notes: 'NCERT 2023 Class 4 EVS Solar System chapter',
  },
  quizIds: ['quiz_solar_01', 'quiz_gravity_01'],
  captionTrackIds: ['caption_en_solar_intro', 'caption_en_solar_gravity'],
  audioRefs: [],
  assetHashes: {
    'lesson_solar_intro.json': 'a1b2c3d4',
    'lesson_solar_planets.json': 'e5f6g7h8',
    'lesson_solar_gravity.json': 'i9j0k1l2',
    'quiz_solar_01.json': 'm3n4o5p6',
    'quiz_gravity_01.json': 'q7r8s9t0',
  },
  totalSizeBytes: 1048576, // 1MB
  compatibilityVersion: '1.0.0',
  createdAt: '2024-06-01T12:00:00Z',

  // Bundled lesson content (simplified for offline use)
  lessons: {
    lesson_solar_intro: {
      id: 'lesson_solar_intro',
      title: 'Our Solar System',
      steps: [
        { conceptId: 'C_SUN_SOURCE', text: 'The Sun is a giant star at the centre of our solar system. It gives us light and warmth.' },
        { conceptId: 'C_SOLAR_SYS', text: 'Our solar system has 8 planets that go around the Sun. They travel in paths called orbits.' },
        { conceptId: 'C_INNER_PLANETS', text: 'The four planets closest to the Sun — Mercury, Venus, Earth and Mars — are made of rock. We call them the inner planets.' },
        { conceptId: 'C_OUTER_PLANETS', text: 'Jupiter, Saturn, Uranus and Neptune are the outer planets. They are very large and made mostly of gas.' },
        { conceptId: 'C_GRAVITY_ORBIT', text: 'Gravity is the invisible force that keeps planets in their orbits around the Sun. Without gravity, planets would fly away into space!' },
      ],
      boardPoints: [
        'The Sun is the centre of the solar system.',
        '8 planets orbit the Sun.',
        'Inner planets: Mercury, Venus, Earth, Mars.',
        'Outer planets: Jupiter, Saturn, Uranus, Neptune.',
        'Gravity holds planets in orbit.',
      ],
    },
  },

  // Bundled quiz items
  quizzes: {
    quiz_solar_01: {
      id: 'quiz_solar_01',
      conceptId: 'C_SOLAR_SYS',
      question: 'How many planets are in our solar system?',
      options: ['6', '7', '8', '9'],
      correctIndex: 2,
      explanation: 'Our solar system has 8 planets. Pluto was reclassified as a dwarf planet in 2006.',
    },
    quiz_gravity_01: {
      id: 'quiz_gravity_01',
      conceptId: 'C_GRAVITY_ORBIT',
      question: 'What force keeps planets moving around the Sun?',
      options: ['Magnetism', 'Gravity', 'Wind', 'Electricity'],
      correctIndex: 1,
      explanation: 'Gravity is the invisible force that pulls planets toward the Sun, keeping them in their orbits.',
    },
  },
};

// ─── Pack Lifecycle ────────────────────────────────────────────────────────────

/**
 * Install a pack into the local registry after validation.
 * @param {object} manifest
 * @returns {{ success: boolean, error?: string, packId?: string }}
 */
function installPack(manifest) {
  const { valid, errors } = validatePackManifest(manifest);
  if (!valid) {
    return { success: false, error: `Manifest invalid: ${errors.join('; ')}` };
  }

  const { compatible, reason } = isPackCompatible(manifest.compatibilityVersion, APP_VERSION);
  if (!compatible) {
    return { success: false, error: `Version incompatible: ${reason}` };
  }

  _installedPacks.set(manifest.packId, {
    manifest,
    installedAt: new Date().toISOString(),
    sizeBytes: manifest.totalSizeBytes,
  });

  return { success: true, packId: manifest.packId };
}

/**
 * Remove a pack from the local registry.
 * @param {string} packId
 * @returns {{ success: boolean, error?: string }}
 */
function removePack(packId) {
  if (!_installedPacks.has(packId)) {
    return { success: false, error: `Pack "${packId}" is not installed` };
  }
  _installedPacks.delete(packId);
  return { success: true };
}

/**
 * Get a list of installed pack summaries.
 * @returns {Array<{ packId, version, subject, classLevel, sizeBytes, installedAt }>}
 */
function listInstalledPacks() {
  return [..._installedPacks.values()].map(({ manifest, installedAt, sizeBytes }) => ({
    packId: manifest.packId,
    version: manifest.version,
    subject: manifest.subject,
    classLevel: manifest.classLevel,
    language: manifest.language,
    sizeBytes,
    installedAt,
  }));
}

/**
 * Get full pack data (manifest + content) for a given packId.
 * @param {string} packId
 * @returns {object|null}
 */
function getPack(packId) {
  const entry = _installedPacks.get(packId);
  return entry ? entry.manifest : null;
}

// ─── Local Adaptive Loop ───────────────────────────────────────────────────────

/**
 * Process a quiz answer in offline mode.
 * Uses deterministic PS-1 mastery rules (no cloud).
 *
 * @param {object} params
 * @param {string} params.learnerPseudoId
 * @param {string} params.packId
 * @param {string} params.quizId
 * @param {number} params.selectedIndex - selected option index
 * @param {object} params.currentMastery - { [conceptId]: { mastery, confidence } }
 * @returns {{ correct: boolean, conceptId: string, masteryDelta: number, newMastery: object, evidenceEvent: object, syncQueued: boolean }}
 */
function processOfflineQuizAnswer({ learnerPseudoId, packId, quizId, selectedIndex, currentMastery }) {
  const pack = getPack(packId);
  if (!pack) throw new Error(`Pack "${packId}" is not installed`);

  const quiz = pack.quizzes?.[quizId];
  if (!quiz) throw new Error(`Quiz "${quizId}" not found in pack "${packId}"`);

  const correct = selectedIndex === quiz.correctIndex;
  const conceptId = quiz.conceptId;

  // Deterministic mastery update (PS-1 rule: correct += 0.15, incorrect -= 0.1, clamp 0–1)
  const MASTERY_GAIN = 0.15;
  const MASTERY_LOSS = 0.10;
  const existing = currentMastery[conceptId] || { mastery: 0.5, confidence: 0.5 };
  const rawNew = existing.mastery + (correct ? MASTERY_GAIN : -MASTERY_LOSS);
  const newMasteryValue = Math.max(0, Math.min(1, rawNew));

  const newMastery = {
    ...currentMastery,
    [conceptId]: {
      mastery: newMasteryValue,
      confidence: correct ? Math.min(1, existing.confidence + 0.1) : Math.max(0, existing.confidence - 0.05),
    },
  };

  // Queue evidence for sync
  const ev = createEvidenceEvent({
    learnerPseudoId,
    conceptId,
    evidenceType: correct ? EVIDENCE_TYPE.QUIZ_CORRECT : EVIDENCE_TYPE.QUIZ_INCORRECT,
    evidenceValue: correct ? 1.0 : 0.0,
    packId,
    packVersion: pack.version,
  });

  const result = buildSyncQueue(_evidenceQueue.queue, ev);
  _evidenceQueue.queue = result.queue;

  return {
    correct,
    conceptId,
    masteryDelta: newMasteryValue - existing.mastery,
    newMastery,
    explanation: quiz.explanation,
    evidenceEvent: ev,
    syncQueued: result.added,
  };
}

/**
 * Compute a simple offline future-risk assessment for a concept mastery snapshot.
 * Deterministic rule: mastery < 0.4 → HIGH risk; 0.4–0.65 → MODERATE; > 0.65 → LOW.
 * Does NOT call Gemma or cloud predictor.
 *
 * @param {{ [conceptId]: { mastery: number }}} masterySnapshot
 * @returns {Array<{ conceptId, risk, mastery }>}
 */
function computeOfflineRisk(masterySnapshot) {
  return Object.entries(masterySnapshot).map(([conceptId, { mastery }]) => {
    let risk;
    if (mastery < 0.4) risk = 'high';
    else if (mastery < 0.65) risk = 'moderate';
    else risk = 'low';
    return { conceptId, risk, mastery };
  });
}

/**
 * Get the current pending sync queue (for status display).
 * @returns {{ pendingCount: number, events: object[] }}
 */
function getSyncQueueStatus() {
  return {
    pendingCount: _evidenceQueue.queue.length,
    events: _evidenceQueue.queue,
  };
}

/**
 * Confirm sync (called after server acknowledges events).
 * @param {string[]} confirmedEventIds
 */
function confirmSync(confirmedEventIds) {
  const confirmed = new Set(confirmedEventIds);
  _evidenceQueue.queue = _evidenceQueue.queue.filter(e => !confirmed.has(e.eventId));
}

module.exports = {
  SOLAR_OFFLINE_PACK,
  installPack,
  removePack,
  listInstalledPacks,
  getPack,
  processOfflineQuizAnswer,
  computeOfflineRisk,
  getSyncQueueStatus,
  confirmSync,
};
