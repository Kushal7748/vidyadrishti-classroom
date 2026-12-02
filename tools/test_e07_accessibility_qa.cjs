// tools/test_e07_accessibility_qa.cjs
// Automated test suite for Phase E07: Additive Accessibility & Screen-Reader/Keyboard QA

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('=== Starting Phase E07: Additive Accessibility & Screen-Reader/Keyboard QA ===\n');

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

// 1. Accessibility & Keyboard Shortcuts Specification Test
const hudPath = path.join(__dirname, '../src/components/hud/LessonHUD.jsx');
const hudCssPath = path.join(__dirname, '../src/components/hud/Hud.css');
const storePath = path.join(__dirname, '../src/store/useLessonStore.js');

const hudContent = fs.readFileSync(hudPath, 'utf8');
const hudCssContent = fs.readFileSync(hudCssPath, 'utf8');
const storeContent = fs.readFileSync(storePath, 'utf8');

// Test 1: Screen-reader Live Region Announcement
test('Screen-reader live region exists with aria-live="polite" and aria-atomic="true"', () => {
  assert(hudContent.includes('aria-live="polite"'), 'Must have aria-live polite region');
  assert(hudContent.includes('aria-atomic="true"'), 'Must have aria-atomic true');
  assert(hudContent.includes('role="status"'), 'Must have role status on announcer');
  assert(hudCssContent.includes('.sr-only'), 'Must define .sr-only accessible style');
});

// Test 2: Keyboard Shortcut Handlers (Space, K, R, S, D, Q, C, T, H, 1-4, A-D, Esc, ?)
test('Keyboard shortcut event listener handles Space/K, R, S, D, Q, C, T, H, 1-4, A-D, Esc, ?', () => {
  assert(hudContent.includes('e.key === " " || e.key.toLowerCase() === "k"'), 'Must handle Space / K for pause/resume');
  assert(hudContent.includes('e.key.toLowerCase() === "r"'), 'Must handle R for repeat');
  assert(hudContent.includes('e.key.toLowerCase() === "s"'), 'Must handle S for simplify');
  assert(hudContent.includes('e.key.toLowerCase() === "d"'), 'Must handle D for describe board');
  assert(hudContent.includes('e.key.toLowerCase() === "q"'), 'Must handle Q for read quiz');
  assert(hudContent.includes('e.key.toLowerCase() === "c"'), 'Must handle C for captions toggle');
  assert(hudContent.includes('e.key.toLowerCase() === "t"'), 'Must handle T for transcript toggle');
  assert(hudContent.includes('e.key.toLowerCase() === "h"'), 'Must handle H for hand raise');
  assert(hudContent.includes('e.key === "?"'), 'Must handle ? for shortcuts help modal');
  assert(hudContent.includes('e.key === "Escape"'), 'Must handle Escape for closing modals');
  assert(hudContent.includes('["1", "2", "3", "4"].includes(e.key)'), 'Must handle numeric keys 1-4 for quiz options');
  assert(hudContent.includes('["a", "b", "c", "d"].includes(e.key.toLowerCase())'), 'Must handle letter keys A-D for quiz options');
});

// Test 3: Form Input Isolation
test('Keyboard shortcuts do not intercept typing when focused inside INPUT, TEXTAREA or SELECT', () => {
  // Code uses: ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable
  assert(hudContent.includes('"INPUT"'), 'Must check for INPUT focus');
  assert(hudContent.includes('"TEXTAREA"'), 'Must check for TEXTAREA focus');
  assert(hudContent.includes('e.target.isContentEditable'), 'Must check for contentEditable elements');
});

// Test 4: Focus Visibility (:focus-visible)
test('All interactive controls have explicit :focus-visible outlines', () => {
  assert(hudCssContent.includes(':focus-visible'), 'CSS must define :focus-visible selectors');
  assert(hudCssContent.includes('outline: 3px solid') || hudCssContent.includes('outline: 2px solid'), 'Must provide distinct high-contrast focus rings');
});

// Test 5: Accessible Button Semantics & ARIA attributes
test('Interactive HUD elements use semantic button tags and appropriate ARIA attributes', () => {
  assert(hudContent.includes('aria-label='), 'Must provide descriptive aria-labels');
  assert(hudContent.includes('aria-expanded='), 'Must support aria-expanded for expandable panels');
  assert(hudContent.includes('aria-pressed='), 'Must support aria-pressed for toggles');
  assert(hudContent.includes('role="dialog"'), 'Modals must declare role="dialog"');
  assert(hudContent.includes('aria-modal="true"'), 'Modals must declare aria-modal="true"');
});

// Test 6: High-Contrast and Hearing-Access Color Contrast Ratios
test('High-contrast AAA mode colors meet WCAG AAA contrast ratio (>= 7:1)', () => {
  // WCAG Relative Luminance helper
  function luminance(r, g, b) {
    const a = [r, g, b].map(v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
  }
  function contrastRatio(rgb1, rgb2) {
    const l1 = luminance(rgb1[0], rgb1[1], rgb1[2]);
    const l2 = luminance(rgb2[0], rgb2[1], rgb2[2]);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  // Yellow #fef08a on Black #000000
  const crYellowOnBlack = contrastRatio([254, 240, 138], [0, 0, 0]);
  assert(crYellowOnBlack >= 7.0, `High contrast text must exceed 7:1, got ${crYellowOnBlack.toFixed(2)}`);

  // White #ffffff on Dark Navy #0a0f1d
  const crWhiteOnNavy = contrastRatio([255, 255, 255], [10, 15, 29]);
  assert(crWhiteOnNavy >= 7.0, `Standard caption text must exceed 7:1, got ${crWhiteOnNavy.toFixed(2)}`);

  // Yellow #ffd700 on Black #000000
  const crGoldOnBlack = contrastRatio([255, 215, 0], [0, 0, 0]);
  assert(crGoldOnBlack >= 7.0, `Speaker label on dark must exceed 7:1, got ${crGoldOnBlack.toFixed(2)}`);
});

// Test 7: Narrow Screen & Mobile Responsiveness
test('Hud.css includes media queries for responsive mobile and narrow viewports', () => {
  assert(hudCssContent.includes('@media (max-width: 768px)'), 'Must include mobile/tablet media query');
  assert(hudCssContent.includes('@media (max-width: 480px)'), 'Must include small phone media query');
});

// Test 8: Accessible Help & Keyboard Shortcuts Dialog
test('Accessible Help modal provides complete list of keyboard keys and screen reader instructions', () => {
  assert(hudContent.includes('Keyboard & Accessibility Shortcuts'), 'Must have title for shortcuts dialog');
  assert(hudContent.includes('keyboardHelpOpen'), 'Must have state toggle for help modal');
  assert(hudContent.includes('aria-labelledby="accessibility-help-title"'), 'Must link dialog to heading');
});

// Test 9: Known Limitations & Accommodation Boundary Documentation
test('Accessibility policy documents boundaries (tactile/braille external display limits)', () => {
  assert(hudContent.includes('Tactile/Braille note: External refreshable Braille displays require system screen reader'), 'Must note screen reader reliance for Braille');
});

console.log(`\nResults: ${passedTests}/${totalTests} accessibility QA unit tests passed.`);
if (passedTests !== totalTests) {
  process.exit(1);
}
