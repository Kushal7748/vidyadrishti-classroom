/**
 * Content Pack Manifest Schema & Validator (E08)
 * Vidhyadhirsti — Low-Data Web Mode, Content Caching & Pack Manifest
 *
 * A versioned curriculum pack manifest defines everything needed to load
 * one offline or low-data lesson: its identity, content, hashes, and compatibility.
 *
 * This file exports:
 *   - PACK_MANIFEST_VERSION  — current format version string
 *   - validatePackManifest   — validates a manifest object; returns { valid, errors }
 *   - verifyAssetHash        — checks a content hash against known content
 *   - isPackCompatible       — checks app vs pack compatibility
 *   - CACHE_KEY_PREFIX       — prefix for cache storage keys (prevents cross-learner leak)
 *   - buildCacheKey          — deterministic learner-scoped cache key builder
 */

'use strict';

// Current manifest schema version understood by this app version
const PACK_MANIFEST_VERSION = '1.0';

// Minimum app version required by each manifest format version
const SCHEMA_COMPAT_MAP = {
  '1.0': '1.0.0',
};

// Prefix prevents learner A's cached content from being served to learner B
const CACHE_KEY_PREFIX = 'sm_pack_';

/**
 * Build a cache key scoped to a learner session pseudonym.
 * Never includes raw learner ID or PII; uses a hashed session token.
 * @param {string} packId - unique pack identifier
 * @param {string} sessionToken - pseudonymous session token (not raw learner ID)
 * @param {string} [assetPath] - optional sub-asset path within the pack
 * @returns {string}
 */
function buildCacheKey(packId, sessionToken, assetPath = '') {
  if (!packId || typeof packId !== 'string') throw new Error('packId required');
  if (!sessionToken || typeof sessionToken !== 'string') throw new Error('sessionToken required');
  const base = `${CACHE_KEY_PREFIX}${packId}__${sessionToken}`;
  return assetPath ? `${base}__${assetPath}` : base;
}

/**
 * Validate a pack manifest object.
 * Returns { valid: boolean, errors: string[] }.
 *
 * Required manifest fields:
 *   manifestVersion, packId, version, language, classLevel, subject,
 *   lessonIds[], conceptGraphSnapshot{}, sourceTrustSnapshot{},
 *   quizIds[], captionTrackIds[], audioRefs[], assetHashes{},
 *   totalSizeBytes, compatibilityVersion, createdAt
 *
 * @param {object} manifest
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validatePackManifest(manifest) {
  const errors = [];

  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, errors: ['Manifest must be a non-null object'] };
  }

  // --- Required string fields ---
  const requiredStrings = [
    'manifestVersion', 'packId', 'version', 'language',
    'subject', 'compatibilityVersion', 'createdAt',
  ];
  for (const field of requiredStrings) {
    if (!manifest[field] || typeof manifest[field] !== 'string') {
      errors.push(`Missing or invalid string field: ${field}`);
    }
  }

  // --- classLevel: integer 1–4 ---
  if (
    typeof manifest.classLevel !== 'number' ||
    !Number.isInteger(manifest.classLevel) ||
    manifest.classLevel < 1 ||
    manifest.classLevel > 4
  ) {
    errors.push('classLevel must be an integer between 1 and 4');
  }

  // --- Required array fields ---
  const requiredArrays = ['lessonIds', 'quizIds', 'captionTrackIds', 'audioRefs'];
  for (const field of requiredArrays) {
    if (!Array.isArray(manifest[field])) {
      errors.push(`${field} must be an array`);
    } else if (manifest[field].length === 0 && field === 'lessonIds') {
      errors.push('lessonIds must contain at least one lesson');
    }
  }

  // --- Required object fields ---
  const requiredObjects = ['conceptGraphSnapshot', 'sourceTrustSnapshot', 'assetHashes'];
  for (const field of requiredObjects) {
    if (!manifest[field] || typeof manifest[field] !== 'object' || Array.isArray(manifest[field])) {
      errors.push(`${field} must be a non-null object`);
    }
  }

  // --- assetHashes: each value must be a non-empty string ---
  if (manifest.assetHashes && typeof manifest.assetHashes === 'object') {
    for (const [assetPath, hash] of Object.entries(manifest.assetHashes)) {
      if (!hash || typeof hash !== 'string' || hash.length < 8) {
        errors.push(`assetHashes["${assetPath}"] must be a non-empty hash string (>=8 chars)`);
      }
    }
  }

  // --- totalSizeBytes: positive number ---
  if (typeof manifest.totalSizeBytes !== 'number' || manifest.totalSizeBytes <= 0) {
    errors.push('totalSizeBytes must be a positive number');
  }

  // --- manifestVersion: must be known ---
  if (manifest.manifestVersion && !SCHEMA_COMPAT_MAP[manifest.manifestVersion]) {
    errors.push(`Unknown manifestVersion: "${manifest.manifestVersion}". Supported: ${Object.keys(SCHEMA_COMPAT_MAP).join(', ')}`);
  }

  // --- createdAt: must be ISO 8601 parseable ---
  if (manifest.createdAt) {
    const d = new Date(manifest.createdAt);
    if (isNaN(d.getTime())) {
      errors.push('createdAt must be a valid ISO 8601 date string');
    }
  }

  // --- approvalMetadata: optional but if present must have approvedBy ---
  if (manifest.approvalMetadata !== undefined) {
    if (typeof manifest.approvalMetadata !== 'object' || !manifest.approvalMetadata.approvedBy) {
      errors.push('approvalMetadata.approvedBy is required when approvalMetadata is present');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Check whether the current app version can load this pack.
 * @param {string} packCompatibilityVersion - from manifest.compatibilityVersion
 * @param {string} appVersion - current app semantic version string
 * @returns {{ compatible: boolean, reason: string }}
 */
function isPackCompatible(packCompatibilityVersion, appVersion) {
  if (!packCompatibilityVersion || !appVersion) {
    return { compatible: false, reason: 'Missing version strings' };
  }

  // Simple semver major.minor comparison: pack must not require a higher major version
  const parseSemver = (v) => {
    const parts = String(v).replace(/^v/, '').split('.').map(Number);
    return { major: parts[0] || 0, minor: parts[1] || 0, patch: parts[2] || 0 };
  };

  const pack = parseSemver(packCompatibilityVersion);
  const app = parseSemver(appVersion);

  if (pack.major > app.major) {
    return {
      compatible: false,
      reason: `Pack requires app v${pack.major}.x but current app is v${app.major}.x. Please update the app.`,
    };
  }

  return { compatible: true, reason: 'Compatible' };
}

/**
 * Verify a content hash against content string.
 * Uses a simple FNV-1a 32-bit hash for browser-safe, no-crypto-API verification.
 * For production, use SubtleCrypto SHA-256 where available.
 * @param {string} content - the text content to hash
 * @param {string} expectedHash - hex string from manifest.assetHashes
 * @returns {{ match: boolean, computed: string }}
 */
function verifyAssetHash(content, expectedHash) {
  if (typeof content !== 'string') throw new Error('content must be a string');
  if (typeof expectedHash !== 'string') throw new Error('expectedHash must be a string');

  // FNV-1a 32-bit hash (fast, browser-safe, no SubtleCrypto needed for offline)
  let hash = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    hash ^= content.charCodeAt(i);
    hash = (hash * 0x01000193) >>> 0; // force unsigned 32-bit
  }
  const computed = hash.toString(16).padStart(8, '0');
  return { match: computed === expectedHash, computed };
}

/**
 * Compute an FNV-1a hash for content (for generating hashes during pack creation).
 * @param {string} content
 * @returns {string} hex hash string
 */
function computeHash(content) {
  return verifyAssetHash(content, '').computed;
}

module.exports = {
  PACK_MANIFEST_VERSION,
  SCHEMA_COMPAT_MAP,
  CACHE_KEY_PREFIX,
  buildCacheKey,
  validatePackManifest,
  isPackCompatible,
  verifyAssetHash,
  computeHash,
};
