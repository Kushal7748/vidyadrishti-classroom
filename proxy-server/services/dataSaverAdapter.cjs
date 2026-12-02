// CJS adapter for dataSaver.js (ESM) used by test suites
// The main src/lib/dataSaver.js is ESM; this mirrors its logic for CJS test runners.

'use strict';

const ASSET_CATEGORY = {
  CORE: 'core',
  OPTIONAL: 'optional',
  LARGE: 'large',
};

const OPTIONAL_ASSET_PATTERNS = [
  { pattern: /solar.*background/i, category: ASSET_CATEGORY.OPTIONAL },
  { pattern: /vr.*scene/i, category: ASSET_CATEGORY.OPTIONAL },
  { pattern: /decorative/i, category: ASSET_CATEGORY.OPTIONAL },
  { pattern: /\.glb$/i, category: ASSET_CATEGORY.LARGE },
  { pattern: /\.zip$/i, category: ASSET_CATEGORY.LARGE },
];

function shouldDefer(assetPath, saverState) {
  const { dataSaverEnabled = false, largeAssetConsent = false } = saverState || {};
  const matchedRule = OPTIONAL_ASSET_PATTERNS.find(({ pattern }) => pattern.test(assetPath));
  if (!matchedRule) {
    return { defer: false, reason: 'Core asset — always served', category: ASSET_CATEGORY.CORE };
  }
  if (matchedRule.category === ASSET_CATEGORY.LARGE) {
    if (!largeAssetConsent) {
      return { defer: true, reason: 'Large asset (>5MB) — requires explicit user consent', category: ASSET_CATEGORY.LARGE };
    }
    return { defer: false, reason: 'Large asset — user has consented', category: ASSET_CATEGORY.LARGE };
  }
  if (dataSaverEnabled) {
    return { defer: true, reason: 'Optional visual asset deferred in data-saver mode', category: ASSET_CATEGORY.OPTIONAL };
  }
  return { defer: false, reason: 'Optional asset — data-saver not active', category: ASSET_CATEGORY.OPTIONAL };
}

function detectConnectionHint() {
  return { isSlow: false, type: 'unknown' };
}

const INITIAL_DATA_SAVER_STATE = {
  dataSaverEnabled: false,
  largeAssetConsent: false,
  connectionHint: null,
  packStatus: {
    installed: [],
    downloading: null,
    downloadProgress: 0,
    error: null,
  },
};

module.exports = {
  ASSET_CATEGORY,
  OPTIONAL_ASSET_PATTERNS,
  shouldDefer,
  detectConnectionHint,
  INITIAL_DATA_SAVER_STATE,
};
