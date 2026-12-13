import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';

console.log('>>> RUNNING VERIFICATION FOR FLIP CLOCK DURATION & TIME SUBTRACTION <<<');

const result = await build({
  stdin: {
    contents: `
      export { TimerEngine } from './src/services/timerEngine';
      export { parseDurationInput, durationInput } from './src/utils/timeInput';
      export { RemoteServer } from './src/services/remoteServerService';
    `,
    resolveDir: process.cwd(),
    loader: 'ts'
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  loader: { '.png': 'text', '.mp3': 'text', '.mp4': 'text' },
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

const storageMap = new Map();
const context = vm.createContext({
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  Date,
  Math,
  window: {
    setInterval: (...args) => setInterval(...args),
    clearInterval: (...args) => clearInterval(...args),
    location: { search: '' },
    speechSynthesis: { getVoices: () => [], cancel: () => {}, resume: () => {}, speak: () => {} }
  },
  testIO: {
    StorageService: {
      getActiveSession: () => null,
      saveActiveSession: () => {},
      clearActiveSession: () => {},
      getEvents: () => [],
      getHistory: () => [],
      saveHistory: () => {},
      getSettings: () => ({ sound: { enabled: true }, display: { mode: 'modern' } }),
      saveSettings: () => {},
      getHotkeys: () => ({}),
      saveHotkeys: () => {}
    },
    AudioEngine: {
      setMuted: () => {},
      setIntensity: () => {},
      setVolume: () => {},
      stopAllRecordedAudio: () => {},
      playTone: () => {},
      playWarningBeep: () => {},
      playChime: () => {},
      playGraceBeep: () => {},
      playGraceGrantedSound: () => {},
      playTransitionChime: () => {},
      playAudioDataUri: () => {},
      playTimeUpAlarm: () => {},
      playCustomRingtone: () => {}
    },
    SpeechEngine: {
      setConfig: () => {},
      speak: () => {},
      cancel: () => {},
      stop: () => {},
      announceTimeUp: () => {},
      announceSegmentStart: () => {},
      setVoice: () => {},
      getAvailableVoices: () => []
    },
    DisplaySync: {
      broadcast: () => {},
      init: () => {},
      destroy: () => {}
    }
  },
  localStorage: {
    getItem: (k) => storageMap.get(k) || null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear()
  },
  module: { exports: {} },
  exports: {}
});

vm.runInContext(result.outputFiles[0].text, context);
const { TimerEngine, parseDurationInput, durationInput, RemoteServer } = context.module.exports;

// 1. Duration input parser assertions (supports + and -)
assert.equal(parseDurationInput('05:00'), 300, '05:00 should parse to 300s');
assert.equal(parseDurationInput('+05:00'), 300, '+05:00 should parse to 300s');
assert.equal(parseDurationInput('-05:00'), -300, '-05:00 should parse to -300s');
assert.equal(parseDurationInput('-01:00'), -60, '-01:00 should parse to -60s');
assert.equal(parseDurationInput('-00:30'), -30, '-00:30 should parse to -30s');
assert.equal(parseDurationInput('+10:00'), 600, '+10:00 should parse to 600s');
assert.equal(parseDurationInput('-10:00'), -600, '-10:00 should parse to -600s');
console.log('✓ TEST 1 PASSED: Signed duration inputs (+ / -) parse accurately.');

// 2. Format duration input assertions
assert.equal(durationInput(300), '05:00');
console.log('✓ TEST 2 PASSED: durationInput works as expected.');

// 3. TimerEngine extendCurrentTime with negative seconds
const sampleItems = [
  {
    id: 'item-1',
    name: 'Keynote Address',
    plannedDuration: 600, // 10 minutes
    warningThresholds: [60],
    isLocked: false
  }
];

TimerEngine.initEvent('evt-1', 'Subtraction QA Event', '2026-11-13', sampleItems, 'continuous');
TimerEngine.startEvent();
const initialRemaining = TimerEngine.getRemainingSeconds();
assert.equal(initialRemaining, 600, 'Initial remaining should be 600s');

// Subtract 1 minute (-60s)
TimerEngine.extendCurrentTime(-60);
const afterMinus1m = TimerEngine.getRemainingSeconds();
assert.equal(afterMinus1m, 540, 'Remaining after -60s should be 540s (9 minutes)');

// Subtract 5 minutes (-300s)
TimerEngine.extendCurrentTime(-300);
const afterMinus5m = TimerEngine.getRemainingSeconds();
assert.equal(afterMinus5m, 240, 'Remaining after -300s should be 240s (4 minutes)');

// Add 5 minutes (+300s) back
TimerEngine.extendCurrentTime(300);
const afterPlus5m = TimerEngine.getRemainingSeconds();
assert.equal(afterPlus5m, 540, 'Remaining after +300s should be 540s (9 minutes)');

// Test clamping when subtracting more than remaining
TimerEngine.extendCurrentTime(-1000);
const clampedRemaining = TimerEngine.getRemainingSeconds();
assert.equal(clampedRemaining, 0, 'Remaining should clamp to 0 without throwing error');

console.log('✓ TEST 3 PASSED: TimerEngine.extendCurrentTime correctly subtracts time and clamps at 0.');

// 4. RemoteServerService ADD_TIME action execution with negative payload
TimerEngine.initEvent('evt-2', 'Subtraction QA Event 2', '2026-11-13', sampleItems, 'continuous');
TimerEngine.startEvent();
const activeSession = TimerEngine.getSession();
const currentItem = TimerEngine.getCurrentItem();

const removeCommand = {
  id: 'cmd-1',
  clientName: 'Director Phone',
  action: 'ADD_TIME',
  sessionId: activeSession.sessionId,
  itemId: currentItem.id,
  revision: activeSession.controlRevision || 0,
  payload: -300
};

const removeMsg = RemoteServer.executeHostCommand(removeCommand);
assert.match(removeMsg, /5 minute\(s\) removed from Keynote Address/i, 'Success message must state removed from');
assert.equal(TimerEngine.getRemainingSeconds(), 300, 'Remaining should now be 300s (5 minutes)');

const addCommand = {
  id: 'cmd-2',
  clientName: 'Director Phone',
  action: 'ADD_TIME',
  sessionId: activeSession.sessionId,
  itemId: currentItem.id,
  revision: TimerEngine.getSession().controlRevision || 0,
  payload: 60
};

const addMsg = RemoteServer.executeHostCommand(addCommand);
assert.match(addMsg, /1 minute\(s\) added to Keynote Address/i, 'Success message must state added to');
assert.equal(TimerEngine.getRemainingSeconds(), 360, 'Remaining should now be 360s (6 minutes)');

console.log('✓ TEST 4 PASSED: RemoteServer correctly handles signed ADD_TIME actions from phone/remote.');

TimerEngine.emergencyStop();
console.log('>>> ALL FLIP CLOCK AND TIME SUBTRACTION TESTS PASSED! <<<');
