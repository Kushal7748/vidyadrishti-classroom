// tools/test_e12_wake_word_offline_asr.cjs
// Automated test suite for Phase E12: Optional Local Wake Word & Offline STT Evaluation

const assert = require('assert');
const {
  WAKE_WORD_STATE,
  OFFLINE_COMMAND_ALLOWLIST,
  evaluateWakeWordFeasibility,
  WakeWordController,
  routeOfflineCommand
} = require('../proxy-server/services/offlineVoiceRouter.js');

console.log('=== Starting Phase E12: Optional Local Wake Word & Offline STT Evaluation ===');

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

// 1. Feasibility and Recommendation evaluation
test('E12.1: Feasibility report marks wake-word NOT RECOMMENDED FOR THIS RELEASE', () => {
  const report = evaluateWakeWordFeasibility();
  assert.strictEqual(report.recommendation, 'NOT RECOMMENDED FOR THIS RELEASE');
  assert(report.primaryReasons.length >= 3, 'Must document at least 3 feasibility blockers');
  assert.strictEqual(report.recommendedAlternative, 'PUSH_TO_TALK_WITH_OFFLINE_ROUTER');
  assert(report.evaluatedEngines.length >= 2, 'Must evaluate at least 2 candidate engines');
});

// 2. Wake-word opt-in and consent safety
test('E12.2: Controller initializes in DISABLED state and mic inactive', () => {
  const ctrl = new WakeWordController();
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.DISABLED);
  assert.strictEqual(ctrl.micActive, false);
});

test('E12.3: Cannot activate listening without explicit user consent', () => {
  const ctrl = new WakeWordController();
  assert.throws(() => {
    ctrl.activateListening();
  }, /explicit user consent/);
});

test('E12.4: Opt-in consent transitions to MUTED and allows subsequent activation', () => {
  const ctrl = new WakeWordController();
  const res = ctrl.requestOptIn(true);
  assert.strictEqual(res.success, true);
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.MUTED);

  const act = ctrl.activateListening();
  assert.strictEqual(act.state, WAKE_WORD_STATE.ACTIVE_LISTENING);
  assert.strictEqual(ctrl.micActive, true);
});

test('E12.5: User denying consent disables controller immediately', () => {
  const ctrl = new WakeWordController();
  ctrl.requestOptIn(true);
  ctrl.activateListening();
  const denied = ctrl.requestOptIn(false);
  assert.strictEqual(denied.success, false);
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.DISABLED);
  assert.strictEqual(ctrl.micActive, false);
});

// 3. Mute and route change handling
test('E12.6: Muting turns mic inactive and sets state to MUTED', () => {
  const ctrl = new WakeWordController();
  ctrl.requestOptIn(true);
  ctrl.activateListening();
  ctrl.mute();
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.MUTED);
  assert.strictEqual(ctrl.micActive, false);
});

test('E12.7: Route change terminates microphone cleanly and disables listening', () => {
  let tracksStopped = 0;
  const mockTrack = { stop: () => { tracksStopped++; } };
  const ctrl = new WakeWordController();
  ctrl.requestOptIn(true);
  ctrl.activateListening();
  ctrl.audioStream = { getTracks: () => [mockTrack, mockTrack] };

  ctrl.handleRouteChange();
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.DISABLED);
  assert.strictEqual(ctrl.micActive, false);
  assert.strictEqual(tracksStopped, 2);
});

// 4. False activation rejection & keyword recognition
test('E12.8: Low confidence keyword detection rejected as false activation', () => {
  const ctrl = new WakeWordController({ confidenceThreshold: 0.8 });
  ctrl.requestOptIn(true);
  ctrl.activateListening();
  const res = ctrl.processKeywordEvent('hey vidhyadhirsti', 0.6); // below 0.8
  assert.strictEqual(res.triggered, false);
  assert(res.reason.includes('below threshold'));
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.ACTIVE_LISTENING);
});

test('E12.9: Irrelevant words do not trigger wake event even at high confidence', () => {
  const ctrl = new WakeWordController();
  ctrl.requestOptIn(true);
  ctrl.activateListening();
  const res = ctrl.processKeywordEvent('random background chatter', 0.95);
  assert.strictEqual(res.triggered, false);
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.ACTIVE_LISTENING);
});

test('E12.10: Valid wake word triggers event only when active listening', () => {
  let triggerFired = false;
  const ctrl = new WakeWordController({ onTrigger: () => { triggerFired = true; } });
  ctrl.requestOptIn(true);
  ctrl.activateListening();
  const res = ctrl.processKeywordEvent('hey vidhyadhirsti', 0.88);
  assert.strictEqual(res.triggered, true);
  assert.strictEqual(ctrl.state, WAKE_WORD_STATE.TRIGGERED);
  assert.strictEqual(triggerFired, true);
});

// 5. Offline command router (deterministic, no Agnes, strict allowlist)
test('E12.11: Allows recognized navigation and classroom control keywords', () => {
  const pauseRes = routeOfflineCommand('please pause');
  assert.strictEqual(pauseRes.success, true);
  assert.strictEqual(pauseRes.intent, 'PAUSE_LESSON');
  assert.strictEqual(pauseRes.isOfflineAction, true);

  const resumeRes = routeOfflineCommand('resume');
  assert.strictEqual(resumeRes.success, true);
  assert.strictEqual(resumeRes.intent, 'RESUME_LESSON');

  const nextRes = routeOfflineCommand('next');
  assert.strictEqual(nextRes.success, true);
  assert.strictEqual(nextRes.intent, 'NEXT_SLIDE');

  const repeatRes = routeOfflineCommand('say again');
  assert.strictEqual(repeatRes.success, true);
  assert.strictEqual(repeatRes.intent, 'REPEAT_EXPLANATION');
});

test('E12.12: Supports regional multilingual keywords in allowlist (Hindi/Hinglish)', () => {
  const rokoRes = routeOfflineCommand('roko');
  assert.strictEqual(rokoRes.success, true);
  assert.strictEqual(rokoRes.intent, 'PAUSE_LESSON');

  const chalaoRes = routeOfflineCommand('chalao');
  assert.strictEqual(chalaoRes.success, true);
  assert.strictEqual(chalaoRes.intent, 'RESUME_LESSON');

  const ansRes = routeOfflineCommand('pehla');
  assert.strictEqual(ansRes.success, true);
  assert.strictEqual(ansRes.intent, 'SUBMIT_ANSWER_A');
});

test('E12.13: Quiz answer option voice selection works offline', () => {
  const ansA = routeOfflineCommand('choice a');
  assert.strictEqual(ansA.intent, 'SUBMIT_ANSWER_A');

  const ansC = routeOfflineCommand('option c');
  assert.strictEqual(ansC.intent, 'SUBMIT_ANSWER_C');
});

test('E12.14: Unrecognized commands fail safely without inventing actions or cloud calls', () => {
  const unknown = routeOfflineCommand('tell me about black holes in quantum physics');
  assert.strictEqual(unknown.success, false);
  assert.strictEqual(unknown.intent, null);
  assert.strictEqual(unknown.error, 'UNRECOGNIZED_OFFLINE_COMMAND');
  assert(unknown.safeFallbackMessage.includes('not supported offline'));
});

test('E12.15: Low confidence speech fails safely and prompts user to use buttons', () => {
  const lowConf = routeOfflineCommand('pause', { confidence: 0.3, minConfidence: 0.65 });
  assert.strictEqual(lowConf.success, false);
  assert.strictEqual(lowConf.intent, null);
  assert.strictEqual(lowConf.error, 'LOW_CONFIDENCE');
});

test('E12.16: Empty or whitespace input returns safe error', () => {
  const empty = routeOfflineCommand('   ');
  assert.strictEqual(empty.success, false);
  assert.strictEqual(empty.error, 'EMPTY_UTTERANCE');
});

console.log(`\n🎉 Phase E12 tests passed: ${passCount}/16`);
