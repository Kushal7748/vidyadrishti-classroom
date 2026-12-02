// tools/test_e08_low_data_pack_manifest.cjs
// Automated test suite for Phase E08: Low-Data Web Mode, Content Caching & Pack Manifest

const assert = require('assert');
const path = require('path');

console.log('=== Starting Phase E08: Low-Data Web Mode, Content Caching & Pack Manifest ===\n');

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

// Load modules
const {
  validatePackManifest,
  isPackCompatible,
  verifyAssetHash,
  computeHash,
  buildCacheKey,
  PACK_MANIFEST_VERSION,
  CACHE_KEY_PREFIX,
} = require('../proxy-server/services/packManifest.js');

const {
  shouldDefer,
  detectConnectionHint,
  INITIAL_DATA_SAVER_STATE,
  ASSET_CATEGORY,
} = require('../proxy-server/services/dataSaverAdapter.cjs');

// ─────────────────────────────────────────────
// SECTION 1: Pack Manifest Validation
// ─────────────────────────────────────────────

const VALID_MANIFEST = {
  manifestVersion: '1.0',
  packId: 'sm_solar_class4_en_v1',
  version: '1.0.0',
  language: 'en',
  classLevel: 4,
  subject: 'Science',
  lessonIds: ['lesson_solar_intro', 'lesson_solar_planets'],
  conceptGraphSnapshot: {
    version: 'v3',
    nodes: ['C_SOLAR_SYS', 'C_INNER_PLANETS', 'C_GRAVITY_ORBIT'],
  },
  sourceTrustSnapshot: {
    approvedAt: '2024-01-15',
    sources: ['NCERT_2023'],
  },
  quizIds: ['quiz_solar_01', 'quiz_gravity_01'],
  captionTrackIds: ['caption_en_solar_intro'],
  audioRefs: [],
  assetHashes: {
    'lesson_solar_intro.json': 'a1b2c3d4',
    'quiz_solar_01.json': 'e5f6g7h8',
  },
  totalSizeBytes: 524288,
  compatibilityVersion: '1.0.0',
  createdAt: '2024-06-01T12:00:00Z',
};

test('Valid manifest passes validation', () => {
  const { valid, errors } = validatePackManifest(VALID_MANIFEST);
  assert(valid, `Expected valid but got errors: ${errors.join('; ')}`);
  assert.strictEqual(errors.length, 0);
});

test('Missing packId fails validation', () => {
  const { valid, errors } = validatePackManifest({ ...VALID_MANIFEST, packId: undefined });
  assert(!valid, 'Should be invalid when packId is missing');
  assert(errors.some(e => e.includes('packId')), `Expected packId error, got: ${errors.join('; ')}`);
});

test('Invalid classLevel (5) fails validation', () => {
  const { valid, errors } = validatePackManifest({ ...VALID_MANIFEST, classLevel: 5 });
  assert(!valid, 'Should be invalid when classLevel is 5');
  assert(errors.some(e => e.includes('classLevel')));
});

test('Empty lessonIds array fails validation', () => {
  const { valid, errors } = validatePackManifest({ ...VALID_MANIFEST, lessonIds: [] });
  assert(!valid, 'Should be invalid when lessonIds is empty');
  assert(errors.some(e => e.includes('lessonIds')));
});

test('Missing assetHashes object fails validation', () => {
  const { valid, errors } = validatePackManifest({ ...VALID_MANIFEST, assetHashes: null });
  assert(!valid);
  assert(errors.some(e => e.includes('assetHashes')));
});

test('Short hash value (< 8 chars) fails validation', () => {
  const { valid, errors } = validatePackManifest({
    ...VALID_MANIFEST,
    assetHashes: { 'lesson.json': 'abc' },
  });
  assert(!valid);
  assert(errors.some(e => e.includes('assetHashes')));
});

test('Negative totalSizeBytes fails validation', () => {
  const { valid, errors } = validatePackManifest({ ...VALID_MANIFEST, totalSizeBytes: -1 });
  assert(!valid);
  assert(errors.some(e => e.includes('totalSizeBytes')));
});

test('Unknown manifestVersion fails validation', () => {
  const { valid, errors } = validatePackManifest({ ...VALID_MANIFEST, manifestVersion: '9.9' });
  assert(!valid);
  assert(errors.some(e => e.includes('manifestVersion')));
});

test('Invalid createdAt date string fails validation', () => {
  const { valid, errors } = validatePackManifest({ ...VALID_MANIFEST, createdAt: 'not-a-date' });
  assert(!valid);
  assert(errors.some(e => e.includes('createdAt')));
});

test('approvalMetadata without approvedBy fails validation', () => {
  const { valid, errors } = validatePackManifest({
    ...VALID_MANIFEST,
    approvalMetadata: { notes: 'approved' }, // missing approvedBy
  });
  assert(!valid);
  assert(errors.some(e => e.includes('approvalMetadata')));
});

test('Null manifest returns invalid', () => {
  const { valid } = validatePackManifest(null);
  assert(!valid);
});

// ─────────────────────────────────────────────
// SECTION 2: Version Compatibility
// ─────────────────────────────────────────────

test('Pack v1.0.0 is compatible with app v1.2.0', () => {
  const { compatible } = isPackCompatible('1.0.0', '1.2.0');
  assert(compatible);
});

test('Pack v2.0.0 is NOT compatible with app v1.5.0', () => {
  const { compatible, reason } = isPackCompatible('2.0.0', '1.5.0');
  assert(!compatible, `Expected incompatible but got: ${reason}`);
  assert(reason.includes('update'));
});

test('Missing version strings return incompatible', () => {
  const { compatible } = isPackCompatible('', '1.0.0');
  assert(!compatible);
});

// ─────────────────────────────────────────────
// SECTION 3: Content Hash Verification
// ─────────────────────────────────────────────

test('Hash computed for content is deterministic and stable', () => {
  const h1 = computeHash('Hello, Aarav!');
  const h2 = computeHash('Hello, Aarav!');
  assert.strictEqual(h1, h2, 'Hash must be deterministic');
  assert(typeof h1 === 'string' && h1.length === 8, 'Hash must be 8 hex chars');
});

test('verifyAssetHash matches self-computed hash', () => {
  const content = JSON.stringify({ lesson: 'solar', steps: [1, 2, 3] });
  const hash = computeHash(content);
  const { match } = verifyAssetHash(content, hash);
  assert(match, 'Hash should match computed value');
});

test('verifyAssetHash detects tampered content (hash mismatch)', () => {
  const content = 'Original lesson content';
  const hash = computeHash(content);
  const { match } = verifyAssetHash('Tampered lesson content', hash);
  assert(!match, 'Should detect hash mismatch for tampered content');
});

// ─────────────────────────────────────────────
// SECTION 4: Cache Key Isolation
// ─────────────────────────────────────────────

test('buildCacheKey includes pack ID and session token', () => {
  const key = buildCacheKey('sm_solar_v1', 'session_abc123');
  assert(key.startsWith(CACHE_KEY_PREFIX), 'Must start with cache prefix');
  assert(key.includes('sm_solar_v1'), 'Must include pack ID');
  assert(key.includes('session_abc123'), 'Must include session token');
});

test('Different session tokens produce different cache keys (no cross-learner leak)', () => {
  const key1 = buildCacheKey('sm_solar_v1', 'session_learner_A');
  const key2 = buildCacheKey('sm_solar_v1', 'session_learner_B');
  assert.notStrictEqual(key1, key2, 'Different learners must have different cache keys');
});

test('buildCacheKey with asset path produces unique sub-key', () => {
  const baseKey = buildCacheKey('sm_solar_v1', 'session_abc');
  const assetKey = buildCacheKey('sm_solar_v1', 'session_abc', 'lesson_solar.json');
  assert.notStrictEqual(baseKey, assetKey);
  assert(assetKey.includes('lesson_solar.json'));
});

test('buildCacheKey throws on missing packId', () => {
  assert.throws(() => buildCacheKey('', 'session_abc'), /packId required/);
});

// ─────────────────────────────────────────────
// SECTION 5: Data Saver Asset Deferral
// ─────────────────────────────────────────────

test('Core lesson JSON is never deferred regardless of data-saver mode', () => {
  const { defer, category } = shouldDefer('lesson_solar_intro.json', { dataSaverEnabled: true });
  assert(!defer, 'Core asset must never be deferred');
  assert.strictEqual(category, ASSET_CATEGORY.CORE);
});

test('Optional solar background deferred when data-saver is ON', () => {
  const { defer } = shouldDefer('solar_background_texture.png', { dataSaverEnabled: true });
  assert(defer, 'Optional background should be deferred in data-saver mode');
});

test('Optional solar background NOT deferred when data-saver is OFF', () => {
  const { defer } = shouldDefer('solar_background_texture.png', { dataSaverEnabled: false });
  assert(!defer, 'Optional background should load normally when data-saver is off');
});

test('GLB model file always requires explicit large-asset consent (defer without consent)', () => {
  const { defer, category } = shouldDefer('models/teacher.glb', { dataSaverEnabled: false, largeAssetConsent: false });
  assert(defer, 'GLB must be deferred until user grants consent');
  assert.strictEqual(category, ASSET_CATEGORY.LARGE);
});

test('GLB model file loads when large-asset consent is granted', () => {
  const { defer } = shouldDefer('models/teacher.glb', { dataSaverEnabled: false, largeAssetConsent: true });
  assert(!defer, 'GLB should load once user has granted consent');
});

test('ZIP file is also treated as LARGE and requires consent', () => {
  const { defer, category } = shouldDefer('assets/npc.zip', { largeAssetConsent: false });
  assert(defer);
  assert.strictEqual(category, ASSET_CATEGORY.LARGE);
});

// ─────────────────────────────────────────────
// SECTION 6: Initial State Integrity
// ─────────────────────────────────────────────

test('INITIAL_DATA_SAVER_STATE has correct default values', () => {
  assert.strictEqual(INITIAL_DATA_SAVER_STATE.dataSaverEnabled, false);
  assert.strictEqual(INITIAL_DATA_SAVER_STATE.largeAssetConsent, false);
  assert(Array.isArray(INITIAL_DATA_SAVER_STATE.packStatus.installed));
  assert.strictEqual(INITIAL_DATA_SAVER_STATE.packStatus.downloading, null);
  assert.strictEqual(INITIAL_DATA_SAVER_STATE.packStatus.downloadProgress, 0);
});

// ─────────────────────────────────────────────
// RESULTS
// ─────────────────────────────────────────────

console.log(`\nResults: ${passedTests}/${totalTests} E08 tests passed.`);
if (passedTests !== totalTests) {
  process.exit(1);
}
