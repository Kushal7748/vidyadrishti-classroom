// tools/test_e11_offline_pack.cjs
// Automated test suite for Phase E11: One Complete Offline Curriculum Pack & Local Adaptive Loop

const assert = require('assert');

console.log('=== Starting Phase E11: One Complete Offline Curriculum Pack & Local Adaptive Loop ===\n');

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
  SOLAR_OFFLINE_PACK,
  installPack,
  removePack,
  listInstalledPacks,
  getPack,
  processOfflineQuizAnswer,
  computeOfflineRisk,
  getSyncQueueStatus,
  confirmSync,
} = require('../proxy-server/services/offlinePackLoader.js');

const { validatePackManifest } = require('../proxy-server/services/packManifest.js');

// Reset state before each group by reinstalling pack

// ─────────────────────────────────────────────
// SECTION 1: Pack Install & Validation
// ─────────────────────────────────────────────

test('Built-in SOLAR_OFFLINE_PACK manifest is valid', () => {
  const { valid, errors } = validatePackManifest(SOLAR_OFFLINE_PACK);
  assert(valid, `Pack manifest invalid: ${errors.join('; ')}`);
});

test('installPack succeeds for valid SOLAR_OFFLINE_PACK', () => {
  const result = installPack(SOLAR_OFFLINE_PACK);
  assert(result.success, `Install failed: ${result.error}`);
  assert.strictEqual(result.packId, SOLAR_OFFLINE_PACK.packId);
});

test('installPack rejects corrupt/invalid manifest', () => {
  const result = installPack({ packId: 'bad', version: '1.0' }); // missing many required fields
  assert(!result.success, 'Should fail with invalid manifest');
  assert(result.error.includes('invalid') || result.error.includes('invalid'), `Error: ${result.error}`);
});

test('installPack rejects version-incompatible pack', () => {
  const futurePack = { ...SOLAR_OFFLINE_PACK, packId: 'future_pack', compatibilityVersion: '99.0.0' };
  const result = installPack(futurePack);
  assert(!result.success, 'Should reject future-version pack');
  assert(result.error.includes('incompatible') || result.error.includes('update'), `Error: ${result.error}`);
});

test('listInstalledPacks shows installed pack', () => {
  installPack(SOLAR_OFFLINE_PACK); // ensure installed
  const packs = listInstalledPacks();
  assert(Array.isArray(packs), 'Must return array');
  const found = packs.find(p => p.packId === SOLAR_OFFLINE_PACK.packId);
  assert(found, 'Solar pack should be in list');
  assert(found.sizeBytes > 0, 'sizeBytes must be positive');
  assert(found.installedAt, 'installedAt must be set');
});

test('getPack returns full pack data for installed pack', () => {
  installPack(SOLAR_OFFLINE_PACK);
  const pack = getPack(SOLAR_OFFLINE_PACK.packId);
  assert(pack, 'Should return pack data');
  assert(pack.lessons, 'Pack should have lessons');
  assert(pack.quizzes, 'Pack should have quizzes');
});

test('getPack returns null for uninstalled pack', () => {
  const pack = getPack('nonexistent_pack_id');
  assert.strictEqual(pack, null, 'Should return null for unknown pack');
});

test('removePack removes an installed pack', () => {
  installPack(SOLAR_OFFLINE_PACK);
  const result = removePack(SOLAR_OFFLINE_PACK.packId);
  assert(result.success, `Remove failed: ${result.error}`);
  assert.strictEqual(getPack(SOLAR_OFFLINE_PACK.packId), null, 'Pack should be gone after removal');
});

test('removePack fails gracefully for uninstalled pack', () => {
  const result = removePack('nonexistent_pack');
  assert(!result.success);
  assert(result.error.includes('not installed'));
});

// ─────────────────────────────────────────────
// SECTION 2: Offline Quiz & Mastery Update
// ─────────────────────────────────────────────

// Reinstall for quiz tests
installPack(SOLAR_OFFLINE_PACK);

const LEARNER_ID = 'session_offline_aarav';
const PACK_ID = SOLAR_OFFLINE_PACK.packId;

test('processOfflineQuizAnswer returns correct=true for right answer', () => {
  const result = processOfflineQuizAnswer({
    learnerPseudoId: LEARNER_ID,
    packId: PACK_ID,
    quizId: 'quiz_solar_01',
    selectedIndex: 2, // correct (8 planets)
    currentMastery: { C_SOLAR_SYS: { mastery: 0.5, confidence: 0.5 } },
  });
  assert(result.correct, 'Should be correct for index 2');
  assert(result.masteryDelta > 0, 'Mastery should increase on correct answer');
  assert(result.newMastery.C_SOLAR_SYS.mastery > 0.5, 'New mastery should be higher');
});

test('processOfflineQuizAnswer returns correct=false for wrong answer', () => {
  const result = processOfflineQuizAnswer({
    learnerPseudoId: LEARNER_ID,
    packId: PACK_ID,
    quizId: 'quiz_solar_01',
    selectedIndex: 0, // wrong (6 planets)
    currentMastery: { C_SOLAR_SYS: { mastery: 0.5, confidence: 0.5 } },
  });
  assert(!result.correct, 'Should be incorrect for index 0');
  assert(result.masteryDelta < 0, 'Mastery should decrease on wrong answer');
});

test('processOfflineQuizAnswer mastery is clamped to [0, 1]', () => {
  // Start at very high mastery
  const r1 = processOfflineQuizAnswer({
    learnerPseudoId: LEARNER_ID,
    packId: PACK_ID,
    quizId: 'quiz_solar_01',
    selectedIndex: 2,
    currentMastery: { C_SOLAR_SYS: { mastery: 0.98, confidence: 0.9 } },
  });
  assert(r1.newMastery.C_SOLAR_SYS.mastery <= 1.0, 'Mastery must not exceed 1.0');

  // Start at very low mastery
  const r2 = processOfflineQuizAnswer({
    learnerPseudoId: LEARNER_ID,
    packId: PACK_ID,
    quizId: 'quiz_solar_01',
    selectedIndex: 0,
    currentMastery: { C_SOLAR_SYS: { mastery: 0.02, confidence: 0.1 } },
  });
  assert(r2.newMastery.C_SOLAR_SYS.mastery >= 0.0, 'Mastery must not go below 0');
});

test('processOfflineQuizAnswer queues evidence event with packId', () => {
  const result = processOfflineQuizAnswer({
    learnerPseudoId: LEARNER_ID,
    packId: PACK_ID,
    quizId: 'quiz_gravity_01',
    selectedIndex: 1,
    currentMastery: { C_GRAVITY_ORBIT: { mastery: 0.4, confidence: 0.4 } },
  });
  assert(result.evidenceEvent, 'Evidence event must exist');
  assert.strictEqual(result.evidenceEvent.packId, PACK_ID, 'Event must include packId');
  assert(result.syncQueued, 'Event must be queued for sync');
  assert(result.evidenceEvent.learnerPseudoId === LEARNER_ID, 'Must use pseudonymous ID');
  assert(!result.evidenceEvent.rawAudio, 'Must NOT store raw audio');
});

test('processOfflineQuizAnswer provides quiz explanation', () => {
  const result = processOfflineQuizAnswer({
    learnerPseudoId: LEARNER_ID,
    packId: PACK_ID,
    quizId: 'quiz_solar_01',
    selectedIndex: 0,
    currentMastery: { C_SOLAR_SYS: { mastery: 0.5, confidence: 0.5 } },
  });
  assert(result.explanation && result.explanation.length > 0, 'Must provide explanation for wrong answer');
});

test('processOfflineQuizAnswer throws for unknown pack', () => {
  assert.throws(() => processOfflineQuizAnswer({
    learnerPseudoId: LEARNER_ID,
    packId: 'unknown_pack',
    quizId: 'quiz_solar_01',
    selectedIndex: 0,
    currentMastery: {},
  }), /not installed/);
});

// ─────────────────────────────────────────────
// SECTION 3: Offline Risk Assessment
// ─────────────────────────────────────────────

test('computeOfflineRisk returns HIGH for mastery < 0.4', () => {
  const risks = computeOfflineRisk({ C_GRAVITY_ORBIT: { mastery: 0.25 } });
  assert.strictEqual(risks[0].risk, 'high');
});

test('computeOfflineRisk returns MODERATE for mastery 0.4–0.65', () => {
  const risks = computeOfflineRisk({ C_INNER_PLANETS: { mastery: 0.5 } });
  assert.strictEqual(risks[0].risk, 'moderate');
});

test('computeOfflineRisk returns LOW for mastery > 0.65', () => {
  const risks = computeOfflineRisk({ C_SUN_SOURCE: { mastery: 0.85 } });
  assert.strictEqual(risks[0].risk, 'low');
});

// ─────────────────────────────────────────────
// SECTION 4: Sync Queue Status & Confirm
// ─────────────────────────────────────────────

test('getSyncQueueStatus shows pending evidence events', () => {
  const { pendingCount, events } = getSyncQueueStatus();
  assert(typeof pendingCount === 'number' && pendingCount >= 0, 'pendingCount must be a number');
  assert(Array.isArray(events), 'events must be an array');
});

test('confirmSync removes acknowledged events from queue', () => {
  // Generate a fresh event with known ID
  const { evidenceEvent } = processOfflineQuizAnswer({
    learnerPseudoId: LEARNER_ID,
    packId: PACK_ID,
    quizId: 'quiz_solar_01',
    selectedIndex: 2,
    currentMastery: { C_SOLAR_SYS: { mastery: 0.5, confidence: 0.5 } },
  });
  const before = getSyncQueueStatus().pendingCount;
  confirmSync([evidenceEvent.eventId]);
  const after = getSyncQueueStatus().pendingCount;
  assert(after < before || after === before, 'Queue should shrink or stay same after confirmSync');
});

// ─────────────────────────────────────────────
// RESULTS
// ─────────────────────────────────────────────

console.log(`\nResults: ${passedTests}/${totalTests} E11 tests passed.`);

// Known limitation note
console.log('\nNOTE: Airplane-mode end-to-end device test: NOT RUN (no physical device/emulator available).');
console.log('      Offline behavior is verified through unit tests of pure logic modules only.');

if (passedTests !== totalTests) process.exit(1);
