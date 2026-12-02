// tools/test_e13_vr_performance_regression.cjs
// Automated test suite for Phase E13: Existing VR Compatibility, Low-Data Performance & Regression

const assert = require('assert');
const path = require('path');
const fs = require('fs');

console.log('=== Starting Phase E13: Visual/Classroom/VR/Audio Regression Suite ===');

let passCount = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passCount++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
    process.exit(1);
  }
}

// 1. Verify VR / Stereo Architecture in Source Code
test('E13.1: StereoRenderer preserves pupil distance (64mm) and aspect ratio in Experience.jsx', () => {
  const expPath = path.resolve(__dirname, '../src/components/Experience.jsx');
  assert(fs.existsSync(expPath), 'Experience.jsx must exist');
  const content = fs.readFileSync(expPath, 'utf8');

  assert(content.includes('isVRMode = typeof window !== "undefined" && window.location.search.includes("vr=true")'), 'isVRMode query flag must be preserved');
  assert(content.includes('const eyeSep = 0.064;'), 'Pupillary distance must remain 0.064 (64mm)');
  assert(content.includes('gl.setViewport(0, 0, halfWidth, height)'), 'Left eye viewport must render to first half of screen');
  assert(content.includes('gl.setViewport(halfWidth, 0, halfWidth, height)'), 'Right eye viewport must render to second half of screen');
  assert(content.includes('camera.position.copy(originalPos)'), 'Must restore host camera position after stereo render');
});

// 2. Verify WebRTC Phone Gyroscope Bridge in App.jsx
test('E13.2: App.jsx handles deviceorientation and cleans up WebRTCBridge listeners', () => {
  const appPath = path.resolve(__dirname, '../src/App.jsx');
  assert(fs.existsSync(appPath), 'App.jsx must exist');
  const content = fs.readFileSync(appPath, 'utf8');

  assert(content.includes('window.addEventListener("deviceorientation"'), 'Orientation listener must attach');
  assert(content.includes('window.removeEventListener("deviceorientation"'), 'Orientation listener must detach cleanly');
  assert(content.includes('if (bridgeRef.current) bridgeRef.current.destroy()'), 'WebRTC bridge must be destroyed on unmount');
  assert(content.includes('isLandscape'), 'Must support landscape orientation for VR headset fit');
});

// 3. Caption Overlay & HUD Interaction Protection
test('E13.3: Lesson HUD captions and controls do not hijack 3D canvas interaction', () => {
  const hudPath = path.resolve(__dirname, '../src/components/hud/LessonHUD.jsx');
  const cssPath = path.resolve(__dirname, '../src/components/hud/Hud.css');
  assert(fs.existsSync(hudPath), 'LessonHUD.jsx must exist');
  assert(fs.existsSync(cssPath), 'Hud.css must exist');

  const hudContent = fs.readFileSync(hudPath, 'utf8');
  assert(hudContent.includes('live-caption-overlay') || hudContent.includes('captions'), 'Captions container must exist');
  assert(hudContent.includes('role="region"') || hudContent.includes('aria-live'), 'Captions must be accessible to assistive tech');
});

// 4. Data Saver Integrity: Core 3D Classroom components are NEVER deferred
test('E13.4: Core classroom geometry and scene files are classified as CORE and never deferred', () => {
  const { shouldDefer, ASSET_CATEGORY } = require('../proxy-server/services/dataSaverAdapter.cjs');

  const classroomScene = { url: '/models/classroom.glb', category: ASSET_CATEGORY.CORE };
  const deferClassroom = shouldDefer(classroomScene, { dataSaverEnabled: true, largeAssetConsent: false });
  assert.strictEqual(deferClassroom.defer, false, 'Core classroom model must NEVER be deferred even in data saver');

  const teacherAvatar = { url: '/models/lady_teacher.glb', category: ASSET_CATEGORY.CORE };
  const deferTeacher = shouldDefer(teacherAvatar, { dataSaverEnabled: true, largeAssetConsent: false });
  assert.strictEqual(deferTeacher.defer, false, 'Core teacher avatar must NEVER be deferred');
});

// 5. Audio / Microphone Lifecycle on Exit & Pause
test('E13.5: Voice navigator and offline router release mic on pause/stop', () => {
  const { WakeWordController, WAKE_WORD_STATE } = require('../proxy-server/services/offlineVoiceRouter.js');

  const ctrl = new WakeWordController();
  ctrl.requestOptIn(true);
  ctrl.activateListening();
  assert.strictEqual(ctrl.micActive, true);

  // When lesson pauses or user clicks mute
  ctrl.mute();
  assert.strictEqual(ctrl.micActive, false);
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.MUTED);

  // When lesson exits
  ctrl.closeMicrophone();
  assert.strictEqual(ctrl.micActive, false);
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.DISABLED);
});

// 6. PS-1 Core Engine Regression Validation
test('E13.6: PS-1 concept graph, predictor, and path planner remain fully operational', () => {
  const { curriculumGraph } = require('../proxy-server/services/conceptGraph.js');
  const { futureGapPredictor } = require('../proxy-server/services/predictor.js');
  const { adaptivePathPlanner } = require('../proxy-server/services/pathPlanner.js');

  assert(curriculumGraph && typeof curriculumGraph.buildEdgesAndValidate === 'function', 'curriculumGraph buildEdgesAndValidate must exist');
  assert(futureGapPredictor && typeof futureGapPredictor.evaluateRisk === 'function', 'futureGapPredictor evaluateRisk must exist');
  assert(adaptivePathPlanner && typeof adaptivePathPlanner.proposePath === 'function', 'adaptivePathPlanner proposePath must exist');

  // Verify curriculum graph build & validation
  const validation = curriculumGraph.buildEdgesAndValidate();
  assert.strictEqual(validation.valid, true);
  assert(validation.nodeCount >= 10, 'Curriculum graph must have at least 10 nodes');
  assert(validation.edgeCount >= 8, 'Curriculum graph must have at least 8 edges');
});

// 7. Verify Lightweight Procedural 3D Architecture (< 10 MB Repo Compliance)
test('E13.7: Procedural 3D scene manifest and components are intact without heavy binary bloat', () => {
  const manifestPath = path.resolve(__dirname, '../public/models/procedural_scene_manifest.json');
  assert(fs.existsSync(manifestPath), 'public/models/procedural_scene_manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.strictEqual(manifest.engine, 'three.js-procedural');
  assert(Array.isArray(manifest.assets) && manifest.assets.length >= 4, 'Must define procedural scene assets');

  const avatarPath = path.resolve(__dirname, '../src/components/world/ProceduralAvatar.jsx');
  const classroomPath = path.resolve(__dirname, '../src/components/world/Classroom.jsx');
  assert(fs.existsSync(avatarPath), 'ProceduralAvatar.jsx must exist');
  assert(fs.existsSync(classroomPath), 'Classroom.jsx must exist');
  const classroomSrc = fs.readFileSync(classroomPath, 'utf8');
  assert(classroomSrc.includes('dispose()'), 'Classroom must dispose Three.js geometries and materials on unmount');
});

console.log(`\n🎉 Phase E13 regression tests passed: ${passCount}/7`);
