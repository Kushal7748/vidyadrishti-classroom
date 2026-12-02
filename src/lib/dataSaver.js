/**
 * Data Saver State & Low-Data Web Mode (E08)
 * Vidhyadhirsti — Client-side data saver control
 *
 * Provides:
 *   - DataSaverStore  — Zustand-style state for data-saver mode
 *   - OPTIONAL_ASSETS — list of assets that may be deferred in low-data mode
 *   - shouldDefer     — decide if an asset should be deferred based on data-saver state
 *
 * Rules:
 *   - Core text, quiz content, and lesson JSON are NEVER deferred.
 *   - Optional 3D VR assets, background textures, large audio may be deferred.
 *   - User can always manually override data-saver mode.
 *   - Connection hints (navigator.connection) are advisory only.
 */

/**
 * Asset categories
 */
const ASSET_CATEGORY = {
  CORE: 'core',       // Never deferred: lesson text, quiz, captions, core UI
  OPTIONAL: 'optional', // May defer in low-data: 3D backgrounds, decorative textures
  LARGE: 'large',     // Always requires explicit user consent: model files > 5MB
};

/**
 * Known optional asset path patterns that may be deferred.
 * These are matched against asset paths using startsWith or regex.
 * 3D model GLBs are in LARGE — never auto-downloaded without consent.
 */
const OPTIONAL_ASSET_PATTERNS = [
  // Solar system background / environment textures
  { pattern: /solar.*background/i, category: ASSET_CATEGORY.OPTIONAL },
  { pattern: /vr.*scene/i, category: ASSET_CATEGORY.OPTIONAL },
  { pattern: /decorative/i, category: ASSET_CATEGORY.OPTIONAL },
  // 3D GLB models are LARGE — always require explicit consent
  { pattern: /\.glb$/i, category: ASSET_CATEGORY.LARGE },
  { pattern: /\.zip$/i, category: ASSET_CATEGORY.LARGE },
];

/**
 * Determine if an asset should be deferred given the current data-saver state.
 *
 * @param {string} assetPath
 * @param {{ dataSaverEnabled: boolean, largeAssetConsent: boolean }} saverState
 * @returns {{ defer: boolean, reason: string, category: string }}
 */
function shouldDefer(assetPath, saverState) {
  const { dataSaverEnabled = false, largeAssetConsent = false } = saverState || {};

  // Always serve core assets
  const matchedRule = OPTIONAL_ASSET_PATTERNS.find(({ pattern }) => pattern.test(assetPath));
  if (!matchedRule) {
    return { defer: false, reason: 'Core asset — always served', category: ASSET_CATEGORY.CORE };
  }

  if (matchedRule.category === ASSET_CATEGORY.LARGE) {
    if (!largeAssetConsent) {
      return {
        defer: true,
        reason: 'Large asset (>5MB) — requires explicit user consent before downloading',
        category: ASSET_CATEGORY.LARGE,
      };
    }
    return { defer: false, reason: 'Large asset — user has consented', category: ASSET_CATEGORY.LARGE };
  }

  if (dataSaverEnabled && matchedRule.category === ASSET_CATEGORY.OPTIONAL) {
    return {
      defer: true,
      reason: 'Optional visual asset deferred in data-saver mode',
      category: ASSET_CATEGORY.OPTIONAL,
    };
  }

  return { defer: false, reason: 'Optional asset — data-saver not active', category: ASSET_CATEGORY.OPTIONAL };
}

/**
 * Detect if the browser reports a metered/slow connection.
 * Only advisory — user can always override.
 * @returns {{ isSlow: boolean, type: string }}
 */
function detectConnectionHint() {
  if (typeof navigator === 'undefined' || !navigator.connection) {
    return { isSlow: false, type: 'unknown' };
  }
  const conn = navigator.connection;
  const slowTypes = ['slow-2g', '2g'];
  const type = conn.effectiveType || conn.type || 'unknown';
  return {
    isSlow: slowTypes.includes(type) || conn.saveData === true,
    type,
  };
}

/**
 * Initial data-saver state for React/Zustand stores.
 */
const INITIAL_DATA_SAVER_STATE = {
  dataSaverEnabled: false,    // user-controlled toggle
  largeAssetConsent: false,   // user explicitly agreed to download large assets
  connectionHint: null,       // filled by detectConnectionHint() on mount
  packStatus: {
    installed: [],            // array of { packId, version, sizeBytes, installedAt }
    downloading: null,        // currently downloading pack ID or null
    downloadProgress: 0,      // 0-100
    error: null,
  },
};

export {
  ASSET_CATEGORY,
  OPTIONAL_ASSET_PATTERNS,
  shouldDefer,
  detectConnectionHint,
  INITIAL_DATA_SAVER_STATE,
};
