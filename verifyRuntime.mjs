// Exercise the real TypeScript services with isolated I/O and a controlled clock.
// No test touches the user's browser data or starts a real event.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';

const result = await build({
  stdin: {
    contents: `export { TimerEngine } from './src/services/timerEngine';
      export { TimeAllocationCalculatorService } from './src/services/allocationCalculator';
      export { flattenProgrammeTree, calculateTotalPlannedSeconds } from './src/utils/treeFlattener';
      export { formatSeconds } from './src/utils/timeFormatters';
      export { SpeechEngine } from './src/services/speechEngine';
      export { RemoteServer } from './src/services/remoteServerService';
      export { normalizeAppearance } from './src/services/displayAppearance';
      export { parseDurationInput } from './src/utils/timeInput';
      export { localDateKey, normalizeClock, resolveClockWindow, summarizeBudget, suggestClockPosition, proposeDeadlineRebalance } from './src/services/clockSchedule';
      export { createRevisedPreset } from './src/services/revisedPreset';`,
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, platform: 'node', format: 'cjs', write: false,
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
const code = result.outputFiles[0].text;

export function createRuntime(voices = []) {
  let clock = 1_000_000;
  let monotonicClock = 1_000_000;
  let nextInterval = 1;
  const intervals = new Map();
  const history = [];
  const alarms = [];
  const broadcasts = [];
  const utterances = [];
  const announcements = [];
  const snapshots = [];
  const stored = new Map([['timeflow_init_flag_v1', 'true']]);
  const settings = {
    defaultRunMode: 'continuous', soundMode: 'silent', voiceVolume: 1,
    voiceRate: 1, voicePitch: 1, voiceProfile: 'nigerian_commanding',
    voiceAnnounceTitles: false, voiceAnnounceTimeUp: false,
    timeUpSound: true, graceSound: false, transitionSound: false,
    repeatTimeUpInterval: 30, escalateIntervals: false, bellTone: 'chime',
    alarmIntensity: 'medium'
  };
  const noop = () => {};
  const context = vm.createContext({
    console, module: { exports: {} },
    performance: { now: () => monotonicClock },
    Event: class { constructor(type) { this.type = type; } },
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: key => stored.delete(key) },
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [clock])); }
      static now() { return clock; }
    },
    window: {
      location: { search: '' },
      dispatchEvent: noop,
      speechSynthesis: {
        getVoices: () => voices, cancel: noop, resume: noop,
        speak: utterance => utterances.push(utterance)
      },
      setInterval(cb) { const id = nextInterval++; intervals.set(id, cb); return id; }
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    clearInterval(id) { intervals.delete(id); },
    testIO: {
      StorageService: {
        getSettings: () => settings, saveActiveSession: session => snapshots.push(structuredClone(session)), clearActiveSession: noop,
        saveHistoryRecord: record => history.push(record), getRecordingById: () => null
      },
      AudioEngine: {
        setMuted: noop, setIntensity: noop, setVolume: noop, stopAllRecordedAudio: noop,
        playGraceGrantedSound: noop, playTone: noop, playTransitionChime: noop,
        playAudioDataUri: noop, playTimeUpAlarm: () => alarms.push(clock)
      },
      SpeechEngine: { setConfig: noop, stop: noop, speak: noop, announceTimeUp: phrase => announcements.push(phrase), announceSegmentStart: name => announcements.push(`${name}. Time is starting.`) },
      DisplaySync: { broadcast: msg => broadcasts.push(structuredClone(msg)), clearRelayState: noop }
    }
  });
  vm.runInContext(code, context, { filename: 'timeflow-runtime-tests.cjs' });
  const services = context.module.exports;
  return {
    ...services, history, alarms, broadcasts, utterances, announcements, settings, snapshots,
    setStoredEvents: events => stored.set('timeflow_events_v1', JSON.stringify(events)),
    getStoredEvents: () => JSON.parse(stored.get('timeflow_events_v1') || '[]'),
    advance(ms) { clock += ms; monotonicClock += ms; [...intervals.values()].forEach(cb => cb()); },
    adjustWall(ms) { clock += ms; },
    intervalCount: () => intervals.size,
    start(items, mode) {
      services.TimerEngine.initEvent('qa', 'Runtime QA', '2026-10-11', items, mode);
      services.TimerEngine.startEvent();
      return services.TimerEngine;
    }
  };
}

const item = (id, seconds = 60, extra = {}) => ({ id, type: 'segment', name: id,
  plannedDuration: seconds, isFlexible: false, ...extra });
let passed = 0;
function test(name, run) {
  try { run(); passed++; console.log(`✓ ${name}`); }
  catch (error) { console.error(`FAILED: ${name}`); throw error; }
}

test('Real timer advances at every whole second and never at a subsecond pulse', () => {
  const r = createRuntime(); const timer = r.start([item('A', 600)], 'approval');
  r.advance(250); assert.equal(timer.getSession().itemElapsedSeconds, 0);
  r.advance(750); assert.equal(timer.getSession().itemElapsedSeconds, 1);
  r.advance(1000); assert.equal(timer.getSession().itemElapsedSeconds, 2);
  r.advance(1000); assert.equal(timer.getSession().itemElapsedSeconds, 3);
});
test('Default Continuous completes A to Z (with 5s TIME UP blink hold per item) and writes history once', () => {
  const r = createRuntime(); const timer = r.start([item('A', 2), item('Z', 2)]);
  assert.equal(timer.getSession().runMode, 'continuous');
  r.advance(2000); assert.equal(timer.getCurrentItem().name, 'A'); assert.equal(timer.getSession().status, 'TIME_UP');
  r.advance(5000); assert.equal(timer.getCurrentItem().name, 'Z');
  r.advance(2000); assert.equal(timer.getSession().status, 'TIME_UP');
  r.advance(5000); assert.equal(timer.getSession().status, 'COMPLETED');
  assert.equal(r.history.length, 1); assert.equal(r.intervalCount(), 0);
  assert.equal(r.history[0].actualTotalDuration, 4);
});
test('A delayed pulse catches up across several items (including 5s TIME UP blink holds) with correct remaining time', () => {
  const r = createRuntime(); const timer = r.start([item('A', 10), item('B', 10), item('Z', 60)]);
  // A: 10s + 5s blink = 15s; B: 10s + 5s blink = 15s -> 30s spent on A+B -> 31s into Z (29s left)
  r.advance(61000); assert.equal(timer.getCurrentItem().name, 'Z');
  assert.equal(timer.getSession().itemElapsedSeconds, 31);
  assert.equal(timer.getSession().totalEventElapsedSeconds, 61);
  r.advance(1000); assert.equal(timer.getSession().itemElapsedSeconds, 32);
});
test('Approval waits at time-up and switching to Continuous advances', () => {
  const r = createRuntime(); const timer = r.start([item('A', 2), item('Z', 60)], 'approval');
  r.advance(3000); assert.equal(timer.getCurrentItem().name, 'A');
  assert.equal(timer.getSession().status, 'TIME_UP');
  timer.setRunMode('continuous'); assert.equal(timer.getCurrentItem().name, 'Z');
  r.advance(1000); assert.equal(timer.getSession().itemElapsedSeconds, 1);
});
test('Switching to Approval while running prevents the next automatic transition', () => {
  const r = createRuntime(); const timer = r.start([item('A', 2), item('Z', 60)]);
  timer.setRunMode('approval'); r.advance(3000);
  assert.equal(timer.getCurrentItem().name, 'A'); assert.equal(timer.getSession().status, 'TIME_UP');
});
test('Pause freezes elapsed time and resume excludes time spent paused', () => {
  const r = createRuntime(); const timer = r.start([item('A', 60)]);
  r.advance(1000); timer.pauseTimer(); r.advance(61000);
  assert.equal(timer.getSession().itemElapsedSeconds, 1);
  timer.resumeTimer(); r.advance(1000); assert.equal(timer.getSession().itemElapsedSeconds, 2);
});
test('Continuous respects the full grace allowance without changing planned duration', () => {
  const r = createRuntime(); const timer = r.start([item('A', 2), item('Z', 60)]);
  timer.grantGrace(3); r.advance(2000); assert.equal(timer.getSession().status, 'GRACE');
  r.advance(2000); assert.equal(timer.getCurrentItem().name, 'A');
  r.advance(1000); assert.equal(timer.getCurrentItem().name, 'A'); assert.equal(timer.getSession().status, 'TIME_UP');
  r.advance(5000); assert.equal(timer.getCurrentItem().name, 'Z');
  assert.equal(timer.getSession().completedSegmentRecords[0].plannedDuration, 2);
  assert.equal(timer.getSession().completedSegmentRecords[0].actualDuration, 5);
});
test('Grace granted after overtime survives a switch to Continuous with its full new allowance', () => {
  const r = createRuntime(); const timer = r.start([item('A', 2), item('Z', 60)], 'approval');
  r.advance(30000); timer.grantGrace(3); timer.setRunMode('continuous');
  r.advance(2000); assert.equal(timer.getCurrentItem().name, 'A');
  assert.equal(timer.getSession().itemGraceElapsedSeconds, 2);
  r.advance(1000); assert.equal(timer.getSession().status, 'TIME_UP');
  r.advance(5000); assert.equal(timer.getCurrentItem().name, 'Z');
});
test('Continuous fires the time-up alert exactly at the planned boundary', () => {
  const r = createRuntime(); r.start([item('A', 2), item('Z', 60)]);
  r.advance(1000); assert.equal(r.alarms.length, 0);
  r.advance(1000); assert.equal(r.alarms.length, 1);
});
test('Restoring a paused session stops an existing interval and resumes safely', () => {
  const r = createRuntime(); const timer = r.start([item('A', 60)]);
  r.advance(1000); const saved = structuredClone(timer.getSession());
  saved.isPaused = true; saved.status = 'PAUSED'; timer.restoreSession(saved);
  assert.equal(r.intervalCount(), 0); r.advance(61000);
  assert.equal(timer.getSession().itemElapsedSeconds, 1);
  timer.resumeTimer(); r.advance(1000); assert.equal(timer.getSession().itemElapsedSeconds, 2);
});
test('Real allocation calculator assigns exactly ten minutes and preserves a fixed four-minute item', () => {
  const { TimeAllocationCalculatorService: calculator } = createRuntime();
  const allocation = calculator.calculate(600, [
    { id: 'A', name: 'Fixed', isFixed: true, durationSeconds: 240 },
    { id: 'B', name: 'Flexible', isFixed: false, durationSeconds: 0 },
    { id: 'Z', name: 'Flexible', isFixed: false, durationSeconds: 0 }
  ]);
  assert.equal(allocation.items[0].assignedSeconds, 240);
  assert.equal(allocation.items[1].assignedSeconds, 180);
  assert.equal(allocation.items[2].assignedSeconds, 180);
});
test('Proportional allocation preserves every second after rounding', () => {
  const { TimeAllocationCalculatorService: calculator } = createRuntime();
  const allocation = calculator.calculate(601, ['A', 'B', 'Z'].map(id => ({ id, name: id,
    isFixed: false, durationSeconds: 0, weight: 1 })), 'proportional');
  assert.equal(allocation.items.reduce((sum, i) => sum + i.assignedSeconds, 0), 601);
});
test('Microsoft Nigerian voice is selected when the laptop exposes it', () => {
  const r = createRuntime([
    { name: 'Microsoft David', lang: 'en-US' },
    { name: 'Microsoft Abeo Natural', lang: 'en-NG' }
  ]);
  assert.equal(r.SpeechEngine.getSelectedVoiceName(), 'Microsoft Abeo Natural');
});
test('Missing Nigerian voice falls back to an available natural Microsoft English voice', () => {
  const r = createRuntime([
    { name: 'Other English Voice', lang: 'en-US' },
    { name: 'Microsoft Sonia Natural', lang: 'en-GB' }
  ]);
  assert.equal(r.SpeechEngine.getSelectedVoiceName(), 'Microsoft Sonia Natural');
});
test('Voice playback completion and failure are exposed to the UI', () => {
  const r = createRuntime([{ name: 'Microsoft David', lang: 'en-US' }]);
  let status; r.SpeechEngine.subscribe(next => { status = next; });
  r.SpeechEngine.testVoice('Time is up.');
  const utterance = r.utterances[0];
  assert.equal(utterance.voice.name, 'Microsoft David');
  utterance.onstart(); assert.equal(status.state, 'speaking');
  utterance.onend(); assert.equal(status.state, 'finished');
  // The deliberately failed request must retain its actual platform error.
  const originalError = console.error;
  console.error = () => {};
  try { utterance.onerror({ error: 'audio-busy' }); }
  finally { console.error = originalError; }
  assert.equal(status.state, 'error'); assert.match(status.message, /audio-busy/);
});
test('Continuous speaks only the ending and next names once, and broadcasts the transition after 5s blink hold', () => {
  const r = createRuntime(); r.settings.voiceAnnounceTimeUp = true; r.settings.voiceAnnounceTitles = true;
  const timer = r.start([item('Praise and worship', 2), item('Hymn', 60)]);
  assert.equal(r.announcements.length, 0, 'No opening or countdown chatter');
  r.advance(1000); assert.equal(r.announcements.length, 0);
  r.advance(1000); assert.equal(r.announcements[0], 'Praise and worship. Time is over. Hymn. Time is starting.');
  assert.equal(r.announcements.length, 1);
  r.advance(5000);
  assert.equal(timer.getSession().lastTransition.fromName, 'Praise and worship');
  assert.equal(r.broadcasts.at(-1).transition.toName, 'Hymn');
});
test('Approval announces time-up once, then the next name on approval or switching mode', () => {
  const r = createRuntime(); r.settings.voiceAnnounceTimeUp = true;
  const timer = r.start([item('Praise and worship', 2), item('Hymn', 60)], 'approval');
  r.advance(3000); r.advance(30000);
  assert.equal(r.announcements.length, 1); assert.equal(r.announcements[0], 'Praise and worship. Time is over.');
  timer.setRunMode('continuous');
  assert.equal(r.announcements[1], 'Hymn. Time is starting.');
});
test('Grace delays the ending announcement until the full allowance has finished', () => {
  const r = createRuntime(); r.settings.voiceAnnounceTimeUp = true;
  const timer = r.start([item('Prayer', 2), item('Hymn', 60)]);
  timer.grantGrace(3); r.advance(2000); assert.equal(r.announcements.length, 0);
  r.advance(3000); assert.equal(r.announcements[0], 'Prayer. Time is over. Hymn. Time is starting.');
});
test('The video transition signal does not lose fractional timer time', () => {
  const r = createRuntime(); const timer = r.start([item('A', 2), item('B', 2), item('Z', 60)]);
  // A: 2s + 5s blink = 7s. Advance 7.25s -> switches to B cleanly preserving 0.25s fractional offset!
  r.advance(7250); assert.equal(timer.getCurrentItem().name, 'B');
  r.advance(750); assert.equal(timer.getSession().itemElapsedSeconds, 1);
  r.advance(6000); assert.equal(timer.getCurrentItem().name, 'Z');
  assert.equal(timer.getSession().totalEventElapsedSeconds, 14);
});
test('A restored time-up session does not repeat the announcement', () => {
  const r = createRuntime(); r.settings.voiceAnnounceTimeUp = true;
  const timer = r.start([item('Prayer', 2)], 'approval'); r.advance(3000);
  const snapshot = structuredClone(timer.getSession()); timer.restoreSession(snapshot); r.advance(5000);
  assert.equal(r.announcements.length, 1);
});
test('Explicit laptop voice choice keeps natural pitch', () => {
  const r = createRuntime([{ name: 'Microsoft David', voiceURI: 'david', lang: 'en-US' }, { name: 'Microsoft Zira', voiceURI: 'zira', lang: 'en-US' }]);
  r.SpeechEngine.setConfig(true, 1, 0.95, 1, 'commanding_male', 'zira'); r.SpeechEngine.testVoice('Hymn. Time is starting.');
  assert.equal(r.utterances[0].voice.name, 'Microsoft Zira'); assert.equal(r.utterances[0].pitch, 1); assert.equal(r.utterances[0].rate, 0.95);
});
console.log(`\n${passed} production-service regression tests passed.`);
