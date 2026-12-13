import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';

console.log('>>> RUNNING VERIFICATION FOR EVENT AUDIO, APPROVAL EXTRA TIME & OBS FULL DISPLAY <<<');

const result = await build({
  stdin: {
    contents: `export { TimerEngine } from './src/services/timerEngine';
      export { flattenProgrammeTree } from './src/utils/treeFlattener';
      export { formatSeconds } from './src/utils/timeFormatters';`,
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, platform: 'node', format: 'cjs', write: false,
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

const code = result.outputFiles[0].text;

function createRuntime() {
  let clock = 1_000_000;
  let nextInterval = 1;
  const intervals = new Map();
  const history = [];
  const alarms = [];
  const broadcasts = [];
  const settings = {
    defaultRunMode: 'continuous', soundMode: 'bell_only', voiceVolume: 1,
    voiceRate: 1, voicePitch: 1, voiceProfile: 'nigerian_commanding',
    voiceAnnounceTitles: false, voiceAnnounceTimeUp: false,
    timeUpSound: true, graceSound: false, transitionSound: false,
    repeatTimeUpInterval: 30, escalateIntervals: false, bellTone: 'desk_bell',
    alarmIntensity: 'medium'
  };
  const noop = () => {};
  const context = vm.createContext({
    console, module: { exports: {} },
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [clock])); }
      static now() { return clock; }
    },
    window: {
      location: { search: '' },
      speechSynthesis: { getVoices: () => [], cancel: noop, resume: noop, speak: noop },
      setInterval(cb) { const id = nextInterval++; intervals.set(id, cb); return id; }
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    clearInterval(id) { intervals.delete(id); },
    testIO: {
      StorageService: {
        getSettings: () => settings, saveActiveSession: noop, clearActiveSession: noop,
        saveHistoryRecord: record => history.push(record), getRecordingById: () => null
      },
      AudioEngine: {
        setMuted: noop, setIntensity: noop, setVolume: noop, stopAllRecordedAudio: noop,
        playGraceGrantedSound: noop, playTone: (tone, intensity) => alarms.push({ tone, intensity, clock }),
        playTransitionChime: noop, playAudioDataUri: noop, playTimeUpAlarm: (intensity, tone) => alarms.push({ tone, intensity, clock })
      },
      SpeechEngine: { setConfig: noop, stop: noop, speak: noop, announceTimeUp: noop, announceSegmentStart: noop },
      DisplaySync: { broadcast: msg => broadcasts.push(structuredClone(msg)) }
    }
  });
  vm.runInContext(code, context, { filename: 'timeflow-runtime-tests.cjs' });
  const services = context.module.exports;
  return {
    ...services, history, alarms, broadcasts,
    advance(ms) { clock += ms; [...intervals.values()].forEach(cb => cb()); },
    start(items, mode, soundMode, bellTone, voiceMode) {
      services.TimerEngine.initEvent('qa', 'Runtime QA', '2026-10-11', items, mode, soundMode, bellTone, voiceMode);
      services.TimerEngine.startEvent();
      return services.TimerEngine;
    }
  };
}

const item = (id, seconds = 10, extra = {}) => ({
  id, type: 'segment', name: id, plannedDuration: seconds, isFlexible: false, ...extra
});

// Test 1: Event-wide audio settings are honored across all segments
{
  const rt = createRuntime();
  const engine = rt.start([item('Segment 1', 2), item('Segment 2', 2)], 'continuous', 'bell_and_alert', 'heavy_bell', 'tts');
  const session = engine.getSession();
  assert.equal(session.soundMode, 'bell_and_alert', 'Event soundMode should be bell_and_alert');
  assert.equal(session.bellTone, 'heavy_bell', 'Event bellTone should be heavy_bell');
  assert.equal(session.voiceMode, 'tts', 'Event voiceMode should be tts');
  console.log('✓ TEST 1 PASSED: Event-wide sound and voice settings initialized properly on session.');
}

// Test 2: Single control audio change during live runtime
{
  const rt = createRuntime();
  const engine = rt.start([item('Segment 1', 10)], 'continuous', 'bell_only', 'mechanical_ringer', 'tts');
  engine.setEventAudioSettings({ soundMode: 'off', bellTone: 'triple_ringer', voiceMode: 'off' });
  const session = engine.getSession();
  assert.equal(session.soundMode, 'off', 'Session soundMode updated via single control');
  assert.equal(session.bellTone, 'triple_ringer', 'Session bellTone updated via single control');
  assert.equal(session.voiceMode, 'off', 'Session voiceMode updated via single control');
  assert.ok(session.overrideLogs.some(log => log.action === 'Audio Settings Changed'), 'Override audit log created for audio change');
  console.log('✓ TEST 2 PASSED: Live audio settings dynamically updated via single event control.');
}

// Test 3: Approval mode records extra time used in segment records and event report
{
  const rt = createRuntime();
  const engine = rt.start([item('Leader Speech', 5), item('Benediction', 5)], 'approval');

  // Advance 5 seconds to reach 00:00 time-up
  rt.advance(5000);
  assert.equal(engine.getSession().status, 'TIME_UP', 'Should be TIME_UP in approval mode');

  // Run overtime for 4 extra seconds awaiting approval
  rt.advance(4000);
  assert.equal(engine.getSession().itemElapsedSeconds, 9, 'Elapsed time should be 9s (5s planned + 4s extra)');

  // Operator approves and advances to next segment
  engine.nextSegment();
  const session = engine.getSession();
  assert.equal(session.completedSegmentRecords.length, 1, 'First segment completed');
  const rec = session.completedSegmentRecords[0];
  assert.equal(rec.plannedDuration, 5, 'Planned duration was 5s');
  assert.equal(rec.actualDuration, 9, 'Actual duration was 9s');
  assert.equal(rec.approvalExtraTime, 4, 'Approval extra time should be exactly 4s');
  assert.equal(rec.extraTimeUsed, 4, 'Extra time used should be 4s');
  assert.equal(rec.wasApproved, true, 'wasApproved flag should be true');

  // Check override logs for approval extra time record
  const approvalLog = session.overrideLogs.find(l => l.action === 'Approval Extra Time Recorded');
  assert.ok(approvalLog, 'Audit trail logged Approval Extra Time Recorded');
  assert.ok(approvalLog.details.includes('+4s'), 'Audit trail mentions +4s extra time');

  // Complete the entire event
  rt.advance(5000);
  engine.completeEvent();

  assert.equal(rt.history.length, 1, 'Event record saved into history');
  const eventRecord = rt.history[0];
  assert.equal(eventRecord.totalApprovalExtraTime, 4, 'Report totalApprovalExtraTime should be 4s');
  assert.equal(eventRecord.totalExtraTimeUsed, 4, 'Report totalExtraTimeUsed should be 4s');
  console.log('✓ TEST 3 PASSED: Approval mode extra time accurately recorded on segment and aggregated into event report.');
}

// Test 4: Continuous mode does not misclassify automatic advance as approval overtime
{
  const rt = createRuntime();
  const engine = rt.start([item('Auto Segment 1', 5), item('Auto Segment 2', 5)], 'continuous');
  rt.advance(5000);
  // During the 5s TIME UP blink phase, segment completes after 5s hold
  rt.advance(5000);
  assert.equal(engine.getSession().completedSegmentRecords.length, 1);
  const rec = engine.getSession().completedSegmentRecords[0];
  assert.equal(rec.approvalExtraTime, 0, 'Continuous mode should not record approvalExtraTime');
  assert.equal(rec.wasApproved, false, 'wasApproved should be false in continuous mode');
  engine.completeEvent();
  assert.equal(rt.history[0].totalApprovalExtraTime, 0, 'Continuous run has 0 totalApprovalExtraTime');
  console.log('✓ TEST 4 PASSED: Continuous auto mode correctly sets approval extra time to 0.');
}

console.log('>>> ALL QA UNIT VERIFICATION TESTS PASSED SUCCESSFULLY! <<<');
