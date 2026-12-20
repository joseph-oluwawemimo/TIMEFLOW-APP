import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { build } from 'esbuild';

console.log('>>> RUNNING VERIFICATION FOR CRAZE FONT, TIMER PHASES, END OF EVENT & EMERGENCY TIMER <<<');

// 1. Verify bundled Inter bold stage font & CSS styling declarations (Craze replaced)
assert.ok(fs.existsSync('node_modules/@fontsource/inter/900.css'), '@fontsource/inter 900.css must be installed offline');
const mainTsx = fs.readFileSync('src/main.tsx', 'utf8');
assert.ok(mainTsx.includes("@fontsource/inter/900.css"), 'src/main.tsx must import bundled Inter 900 font');
const css = fs.readFileSync('src/index.css', 'utf8');
assert.ok(!css.includes('Craze.otf'), 'Craze.otf @font-face must be removed cleanly');
assert.ok(css.includes('.font-stage-timer'), 'src/index.css must define .font-stage-timer utility');
assert.ok(css.includes("font-feature-settings") && css.includes("tnum"), 'src/index.css must enable tabular numerals on stage font');
assert.ok(css.includes('.tf-light-blink'), 'src/index.css must define .tf-light-blink keyframe animation');
assert.ok(css.includes('.glow-thick-red'), 'src/index.css must define .glow-thick-red class');
console.log('✓ TEST 1 PASSED: Bundled Inter Bold geometric font and stage CSS utilities verified.');

// Bundle real TS modules in an isolated VM sandbox
const built = await build({
  stdin: {
    contents: `
      export { TimerEngine } from './src/services/timerEngine';
      export { deriveTimerDisplayPhase } from './src/utils/timerPhase';
      export { RemoteServer } from './src/services/remoteServerService';
      export { parseProgrammeSmartPaste, buildEventFromParsedDraft, validateParsedRow } from './src/services/programmeTextImporter';
      export { normalizeClock } from './src/services/clockSchedule';
    `,
    resolveDir: process.cwd(),
    loader: 'ts'
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  loader: { '.png': 'dataurl', '.mp3': 'dataurl', '.mp4': 'dataurl' },
  define: { 'import.meta.hot': 'false' },
  plugins: [{
    name: 'isolated-timer-io',
    setup(builder) {
      builder.onResolve({ filter: /^\.\/(storage|audioEngine|speechEngine|displaySync)$/ }, args => {
        if (!args.importer.endsWith('timerEngine.ts')) return;
        return { path: args.path.slice(2), namespace: 'test-io' };
      });
      builder.onLoad({ filter: /.*/, namespace: 'test-io' }, args => {
        const names = { storage: 'StorageService', audioEngine: 'AudioEngine', speechEngine: 'SpeechEngine', displaySync: 'DisplaySync' };
        const name = names[args.path];
        return { contents: `export const ${name} = globalThis.testIO.${name};`, loader: 'js' };
      });
    }
  }]
});

function createRuntime() {
  let clock = 2_000_000;
  let monotonicClock = 2_000_000;
  let nextInterval = 1;
  const intervals = new Map();
  const history = [];
  const alarms = [];
  const broadcasts = [];
  const stored = new Map([['timeflow_init_flag_v1', 'true']]);
  const settings = {
    defaultRunMode: 'continuous',
    soundMode: 'bell_only',
    voiceVolume: 1,
    voiceRate: 1,
    voicePitch: 1,
    voiceProfile: 'nigerian_commanding',
    voiceAnnounceTitles: false,
    voiceAnnounceTimeUp: false,
    timeUpSound: true,
    graceSound: false,
    transitionSound: false,
    bellTone: 'timeflow_hand_bell',
    alarmIntensity: 'medium',
    preEndWarningSeconds: 10,
    continuousTimeUpHoldSeconds: 5
  };
  const noop = () => {};
  const ctx = vm.createContext({
    console,
    module: { exports: {} },
    performance: { now: () => monotonicClock },
    Event: class { constructor(type) { this.type = type; } },
    localStorage: {
      getItem: k => stored.get(k) ?? null,
      setItem: (k, v) => stored.set(k, String(v)),
      removeItem: k => stored.delete(k)
    },
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [clock])); }
      static now() { return clock; }
    },
    window: {
      location: { search: '' },
      dispatchEvent: noop,
      addEventListener: noop,
      speechSynthesis: { getVoices: () => [], cancel: noop, resume: noop, speak: noop },
      setInterval(cb) { const id = nextInterval++; intervals.set(id, cb); return id; }
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    clearInterval(id) { intervals.delete(id); },
    testIO: {
      StorageService: {
        getSettings: () => settings,
        saveActiveSession: noop,
        clearActiveSession: noop,
        saveHistoryRecord: rec => history.push(rec),
        getRecordingById: () => null
      },
      AudioEngine: {
        setMuted: noop,
        setIntensity: noop,
        setVolume: noop,
        stopAllRecordedAudio: noop,
        playGraceGrantedSound: noop,
        playTone: noop,
        playTransitionChime: noop,
        playAudioDataUri: noop,
        playTimeUpAlarm: (_intensity, tone) => alarms.push({ clock, tone })
      },
      SpeechEngine: { setConfig: noop, stop: noop, speak: noop, announceTimeUp: noop, announceSegmentStart: noop },
      DisplaySync: { broadcast: msg => broadcasts.push(structuredClone(msg)), clearRelayState: noop }
    }
  });
  vm.runInContext(built.outputFiles[0].text, ctx);
  const exports = ctx.module.exports;
  return {
    ...exports,
    history,
    alarms,
    broadcasts,
    advance(ms) {
      clock += ms;
      monotonicClock += ms;
      [...intervals.values()].forEach(cb => cb());
    }
  };
}

// 2. Pure state derivation tests for deriveTimerDisplayPhase
{
  const rt = createRuntime();
  const d = rt.deriveTimerDisplayPhase;

  const pCountdown = d({ timerStatus: 'ACTIVE', runMode: 'continuous', remainingSeconds: 11, plannedDurationSeconds: 60 });
  assert.equal(pCountdown.phase, 'COUNTDOWN');
  assert.equal(pCountdown.digits, '00:11');

  const pTimeUpIn9 = d({ timerStatus: 'ACTIVE', runMode: 'continuous', remainingSeconds: 9, plannedDurationSeconds: 60 });
  assert.equal(pTimeUpIn9.phase, 'TIME_UP_IN');
  assert.equal(pTimeUpIn9.headline, 'TIME UP IN');
  assert.equal(pTimeUpIn9.digits, '9');

  const pContinuousBlink = d({ timerStatus: 'TIME_UP', runMode: 'continuous', remainingSeconds: 0, plannedDurationSeconds: 60, timeUpHoldElapsedSeconds: 2, timeUpHoldTargetSeconds: 5 });
  assert.equal(pContinuousBlink.phase, 'TIME_UP_BLINK');
  assert.equal(pContinuousBlink.shouldBlink, true);
  assert.equal(pContinuousBlink.holdSecondsLeft, 3);

  const pApprovalBlink5s = d({ timerStatus: 'TIME_UP', runMode: 'approval', remainingSeconds: -4, plannedDurationSeconds: 60, overtimeSeconds: 4 });
  assert.equal(pApprovalBlink5s.phase, 'TIME_UP_BLINK');
  assert.equal(pApprovalBlink5s.headline, 'TIME UP');
  assert.equal(pApprovalBlink5s.shouldBlink, true);

  const pApprovalExtra = d({ timerStatus: 'TIME_UP', runMode: 'approval', remainingSeconds: -6, plannedDurationSeconds: 60, overtimeSeconds: 6 });
  assert.equal(pApprovalExtra.phase, 'EXTRA_TIME_BLINK');
  assert.equal(pApprovalExtra.digits, '-00:01');
  assert.equal(pApprovalExtra.shouldBlink, true);
  assert.equal(pApprovalExtra.isDanger, true);

  const pEnd = d({ timerStatus: 'COMPLETED', runMode: 'continuous', remainingSeconds: 0, plannedDurationSeconds: 60, eventConcluded: true });
  assert.equal(pEnd.phase, 'END_OF_EVENT');
  assert.equal(pEnd.headline, 'TIME UP');
  assert.equal(pEnd.subHeadline, 'END OF EVENT');

  console.log('✓ TEST 2 PASSED: All deriveTimerDisplayPhase transitions match exact visual specs.');
}

// 3. Continuous Mode: Single bell at 10s, TIME UP IN 10..1, 5s blink hold, silent advance, END OF EVENT hold
{
  const rt = createRuntime();
  const timer = rt.TimerEngine;
  timer.initEvent('evt-cont', 'Continuous Phase QA', '2026-12-13', [
    { id: 'seg-1', type: 'segment', name: 'Worship', plannedDuration: 20, isFlexible: false, warningThreshold: 0 },
    { id: 'seg-2', type: 'segment', name: 'Word', plannedDuration: 15, isFlexible: false, warningThreshold: 0 }
  ], 'continuous');
  timer.startEvent();

  // Advance 9s -> 11s left -> no bell yet
  rt.advance(9000);
  assert.equal(timer.getRemainingSeconds(), 11);
  assert.equal(rt.alarms.length, 0, 'No bell before 10s mark');

  // Advance 1s -> 10s left -> bell rings ONCE at start of 10s "TIME UP IN"
  rt.advance(1000);
  assert.equal(timer.getRemainingSeconds(), 10);
  assert.equal(rt.alarms.length, 1, 'Single bell must trigger at 10s remaining');

  // Advance remaining 10s -> reaches 00:00 (Real Time Up)
  rt.advance(10000);
  assert.equal(timer.getCurrentItem().id, 'seg-1', 'Must stay on Worship during 5s TIME UP blink');
  assert.equal(timer.getSession().status, 'TIME_UP');
  assert.equal(rt.alarms.length, 1, 'Must NOT ring bell a second time at 00:00');

  // Advance 4s -> still blinking TIME UP
  rt.advance(4000);
  assert.equal(timer.getCurrentItem().id, 'seg-1');
  assert.equal(timer.getSession().timeUpHoldElapsedSeconds, 4);

  // Advance 1s (5th blink second completes) -> silently advances to Word without ringing bell
  rt.advance(1000);
  assert.equal(timer.getCurrentItem().id, 'seg-2', 'Must advance silently to seg-2 after 5s blink');
  assert.equal(rt.alarms.length, 1, 'Zero bell on transition to next item');
  assert.equal(timer.getSession().completedSegmentRecords[0].actualDuration, 20, 'Planned duration not polluted by 5s transition hold');

  // Now finish seg-2 (5s to hit 10s warning + 10s to hit 00:00 + 5s blink)
  rt.advance(5000);
  assert.equal(rt.alarms.length, 2, 'Bell rings once for seg-2 at 10s left');
  rt.advance(10000);
  assert.equal(timer.getSession().status, 'TIME_UP');
  assert.equal(rt.alarms.length, 2, 'No second bell at 00:00 for final segment');
  rt.advance(5000);

  // Must hold cleanly at COMPLETED + isFinalHold (TIME UP · END OF EVENT)
  assert.equal(timer.getSession().status, 'COMPLETED');
  assert.equal(timer.getSession().isFinalHold, true);
  assert.equal(rt.broadcasts.at(-1).eventConcluded, true);
  assert.equal(rt.history.length, 1, 'History saved cleanly once');

  timer.dismissEndHold();
  assert.equal(timer.getSession().isFinalHold, false);
  console.log('✓ TEST 3 PASSED: Continuous 10s single-bell, 5s blink hold, silent advance & END OF EVENT verified.');
}

// 4. Approval Mode: 10s bell -> 5s TIME UP blink -> Extra Time blink & overrun report
{
  const rt = createRuntime();
  const timer = rt.TimerEngine;
  timer.initEvent('evt-app', 'Approval Phase QA', '2026-12-13', [
    { id: 'a1', type: 'segment', name: 'Prayer', plannedDuration: 15, isFlexible: false, warningThreshold: 0 },
    { id: 'a2', type: 'segment', name: 'Closing', plannedDuration: 15, isFlexible: false, warningThreshold: 0 }
  ], 'approval');
  timer.startEvent();

  rt.advance(5000); // 10s left -> single bell
  assert.equal(rt.alarms.length, 1);
  rt.advance(10000); // 00:00 reached -> TIME_UP blink starts, no second bell
  assert.equal(timer.getSession().status, 'TIME_UP');
  assert.equal(rt.alarms.length, 1);

  rt.advance(6000); // 6s past time up -> displays -00:01 EXTRA TIME BLINK in UI, logs 6s overrun
  assert.equal(rt.broadcasts.at(-1).overtimeSeconds, 6);
  const derivedExtra = rt.deriveTimerDisplayPhase(rt.broadcasts.at(-1));
  assert.equal(derivedExtra.phase, 'EXTRA_TIME_BLINK');
  assert.equal(derivedExtra.digits, '-00:01');

  timer.nextSegment();
  assert.equal(timer.getSession().completedSegmentRecords[0].approvalExtraTime, 6);
  assert.equal(timer.getCurrentItem().id, 'a2');

  timer.completeEvent();
  assert.equal(timer.getSession().status, 'COMPLETED');
  assert.equal(timer.getSession().isFinalHold, true);
  assert.equal(rt.history.length, 1);
  console.log('✓ TEST 4 PASSED: Approval 5s TIME UP blink -> Extra Time blink -> END OF EVENT verified.');
}

// 5. Emergency Timer: Ad-hoc creation, chronological collation, Remote START_EMERGENCY_NEXT & report
{
  const rt = createRuntime();
  const timer = rt.TimerEngine;
  const s = timer.initEmergencyEvent({
    eventName: 'Emergency Evening Service',
    firstActivityName: 'Praise & Worship',
    durationSeconds: 1200,
    personInCharge: 'Choir'
  });
  assert.equal(s.isEmergencyMode, true);
  assert.equal(s.runMode, 'approval');
  assert.equal(timer.getCurrentItem().name, 'Praise & Worship');
  assert.equal(timer.getRemainingSeconds(), 1200);

  rt.advance(300000); // 5 mins used of 20m

  // Launch next activity via RemoteServer START_EMERGENCY_NEXT
  const msg = rt.RemoteServer.executeHostCommand({
    type: 'REMOTE_COMMAND',
    id: 'emg-remote-1',
    action: 'START_EMERGENCY_NEXT',
    sessionId: s.sessionId,
    payload: { name: 'Opening Prayer', durationSeconds: 300, personInCharge: 'Pastor Joe' }
  });
  assert.match(msg, /start emergency next/i);
  assert.equal(timer.getCurrentItem().name, 'Opening Prayer');
  assert.equal(timer.getRemainingSeconds(), 300);

  rt.advance(120000); // 2 mins used

  // Launch 3rd activity directly via Engine
  timer.startNextEmergencyActivity({ name: 'Word / Sermon', durationSeconds: 1800 });
  rt.advance(600000); // 10 mins used

  // End Emergency Event
  timer.completeEvent();
  assert.equal(timer.getSession().isFinalHold, true);
  assert.equal(rt.history.length, 1);
  const rec = rt.history[0];
  assert.deepEqual(JSON.parse(JSON.stringify(rec.segmentRecords.map(r => r.name))), ['Praise & Worship', 'Opening Prayer', 'Word / Sermon']);
  assert.deepEqual(JSON.parse(JSON.stringify(rec.segmentRecords.map(r => r.actualDuration))), [300, 120, 600]);
  console.log('✓ TEST 5 PASSED: Emergency Timer chronological flow, remote control & report collation verified.');
}

// 6. Instant 00:00 Emergency Timer + Continuous Loop & Approval Loop + Optional Metadata & Clean Standby End
{
  const rt = createRuntime();
  const timer = rt.TimerEngine;
  const standby = timer.openEmergencyStandby(0);
  assert.equal(standby.emergencyAwaitingSetup, true);
  assert.equal(timer.getCurrentItem().plannedDuration, 0);
  assert.throws(() => timer.startEmergencySetupCountdown(), /at least 00:01/i);

  // Simulate user arrow keys setting 01:00 (60s)
  timer.setEmergencySetupDuration(60);
  assert.equal(timer.getCurrentItem().plannedDuration, 60);

  // Enable Continuous Loop (e.g. Testimony Time 01:00 per person)
  timer.configureEmergencyLoop({ enabled: true, mode: 'continuous' });
  timer.startEmergencySetupCountdown();
  timer.updateEmergencyMetadata({ eventName: 'Victory Night', segmentName: 'Testimony' });
  assert.equal(timer.getSession().eventName, 'Victory Night');
  assert.equal(timer.getCurrentItem().name, 'Testimony');

  // Run full 60s -> in Continuous Loop, should immediately log Turn #1 and start Turn #2 at 60s!
  rt.advance(60000);
  assert.equal(timer.getSession().emergencyLoopTurnNumber, 2, 'Continuous loop must advance straight to Turn #2 at 00:00');
  assert.equal(timer.getRemainingSeconds(), 60);
  assert.equal(timer.getSession().completedSegmentRecords[0].loopTurnNumber, 1);
  const groupId = timer.getSession().completedSegmentRecords[0].loopGroupId;
  assert.ok(groupId, 'Loop turn record must carry loopGroupId');

  // Switch to Approval Loop while Turn #2 is active
  timer.configureEmergencyLoop({ enabled: true, mode: 'approval' });
  rt.advance(66000); // 60s + 6s extra time
  assert.equal(timer.getSession().status, 'TIME_UP', 'Approval loop must hold TIME UP until operator clicks End Turn');
  assert.equal(timer.getSession().emergencyLoopTurnNumber, 2);

  timer.advanceEmergencyLoopTurn();
  assert.equal(timer.getSession().emergencyLoopTurnNumber, 3);
  assert.equal(timer.getSession().completedSegmentRecords[1].loopTurnNumber, 2);
  assert.equal(timer.getSession().completedSegmentRecords[1].approvalExtraTime, 6);

  // Move to next activity 00:00 standby, then immediately click End Event without starting -> must NOT add 0s standby item
  timer.prepareNextEmergencySetup();
  assert.equal(timer.getSession().emergencyAwaitingSetup, true);
  assert.equal(timer.getCurrentItem().plannedDuration, 0);
  timer.completeEvent();
  assert.equal(rt.history.length, 1);
  assert.equal(rt.history[0].segmentRecords.length, 2, 'Unstarted 00:00 standby must not pollute report');
  console.log('✓ TEST 6 PASSED: Instant 00:00 setup, Approval/Continuous Loop turns & clean report logging verified.');
}

// 7. Offline AI Arranger Prompt & Smart Paste Importer (AI format + messy human input + missing-time repair)
{
  const rt = createRuntime();
  const sampleAI = [
    '```text',
    'EVENT: Sunday Celebration Service',
    'DATE: 2026-12-13',
    'START: 09:00 AM',
    'END: 11:30 AM',
    'MODE: approval',
    '',
    '1. Praise & Worship | 25:00 | Anchor: Sis Grace',
    '   - High Praise | 15:00',
    '   - Slow Worship | 10:00',
    '2. Announcements | [MISSING TIME]',
    '3. Word / Sermon | 45:00 | Anchor: Pastor John | Fixed',
    '```'
  ].join('\n');

  const parsed = rt.parseProgrammeSmartPaste(sampleAI);
  assert.equal(parsed.eventName, 'Sunday Celebration Service');
  assert.equal(rt.normalizeClock(parsed.startTime), '09:00');
  assert.equal(rt.normalizeClock(parsed.targetEndTime), '11:30');
  assert.equal(parsed.rows.length, 5);
  assert.equal(parsed.rows[3].name, 'Announcements');
  assert.ok(parsed.rows[3].errors.length > 0, 'Missing time row must surface editable inline error');
  assert.throws(() => rt.buildEventFromParsedDraft(parsed), /Announcements/);

  // Fix highlighted missing row inline and compile valid EventModel
  parsed.rows[3] = rt.validateParsedRow({ ...parsed.rows[3], durationText: '10:00' });
  const builtEvent = rt.buildEventFromParsedDraft(parsed);
  assert.equal(builtEvent.items.length, 3);
  assert.equal(builtEvent.items[0].children.length, 2);
  assert.equal(builtEvent.items[1].plannedDuration, 600);
  assert.equal(builtEvent.items[2].isFlexible, false);

  // Verify unstructured rough notes also parse cleanly
  const humanNotes = `Opening Prayer 5 mins\nPraise and worship 25 mins (by Sis Joy)\n09:30 - 10:15 Sermon (Pastor Sam)`;
  const roughParsed = rt.parseProgrammeSmartPaste(humanNotes);
  assert.equal(roughParsed.rows.length, 3);
  assert.equal(roughParsed.rows[0].durationText, '05:00');
  assert.equal(roughParsed.rows[1].durationText, '25:00');
  assert.equal(roughParsed.rows[1].personInCharge, 'Sis Joy');
  assert.equal(roughParsed.rows[2].durationText, '45:00');
  console.log('✓ TEST 7 PASSED: Offline AI Arranger & messy Smart Paste parsing, inline error detection & Event build verified.');
}

// 8. Live inline upcoming adding, editing, reordering & lock enforcement on completed/active items
{
  const rt = createRuntime();
  const timer = rt.TimerEngine;
  const s = timer.openEmergencyStandby(1200);
  timer.startEmergencySetupCountdown();
  const activeId = timer.getCurrentItem().id;

  // Cannot edit or remove currently active item via inline upcoming API (locked!)
  assert.throws(() => timer.updateUpcomingItemInline(activeId, { name: 'Hacked' }), /locked/i);
  assert.throws(() => timer.removeUpcomingItemInline(activeId), /locked/i);

  // Add two items below active item while running
  timer.addUpcomingActivityInline({ afterItemId: activeId, name: 'Choir Ministration', durationSeconds: 600, personInCharge: 'Choir' });
  timer.addUpcomingActivityInline({ name: 'Word / Sermon', durationSeconds: 1800 });
  assert.deepEqual(JSON.parse(JSON.stringify(timer.getFlattenedItems().map(i => i.name))), ['Live Session', 'Choir Ministration', 'Word / Sermon']);

  // Edit & reorder upcoming items seamlessly without touching live timer
  const choirId = timer.getFlattenedItems()[1].id;
  const wordId = timer.getFlattenedItems()[2].id;
  timer.updateUpcomingItemInline(choirId, { name: 'Mass Choir', durationSeconds: 720 });
  timer.reorderUpcomingItemsInline(wordId, choirId);
  assert.deepEqual(JSON.parse(JSON.stringify(timer.getFlattenedItems().map(i => i.name))), ['Live Session', 'Word / Sermon', 'Mass Choir']);
  console.log('✓ TEST 8 PASSED: Live running item lock, inline add under running event & drag reorder verified.');
}

console.log('>>> ALL STAGE FONT, TIMER PHASES, INSTANT EMERGENCY LOOP & SMART PASTE TESTS PASSED! <<<');
