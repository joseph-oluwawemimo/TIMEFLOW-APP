import assert from 'node:assert/strict';
import { build } from 'esbuild';

console.log('>>> RUNNING DURABLE STORAGE & ERROR HARDENING CONTRACT TESTS <<<');

const built = await build({
  stdin: {
    contents: `export { StorageService, defaultAlertSettings, defaultHotkeys } from './src/services/storage';`,
    resolveDir: process.cwd(),
    loader: 'ts'
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  loader: { '.png': 'dataurl', '.mp3': 'dataurl', '.mp4': 'dataurl' }
});

const { StorageService: store } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const memory = new Map();
globalThis.localStorage = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, val) => memory.set(key, String(val)),
  removeItem: key => memory.delete(key),
  clear: () => memory.clear()
};

// 1. Initial storage init
store.init();
assert.equal(store.getEvents().length, 3, 'Default templates should initialize');
assert.equal(store.testStorageIntegrity().ok, true, 'Storage integrity test should pass');
console.log('✓ TEST 1 PASSED: Storage initializes with default events and integrity passes.');

// 2. Storage write errors fail loudly
const badEvent = { id: '', name: 'Nameless' };
assert.throws(() => store.saveEvent(badEvent), /valid ID/, 'Invalid event must throw');

const throwStorage = {
  getItem: () => { throw new Error('Disk full'); },
  setItem: () => { throw new Error('Quota exceeded'); },
  removeItem: () => { throw new Error('Disk error'); }
};

globalThis.localStorage = throwStorage;
assert.throws(() => store.saveEvent({ id: 'valid-id', name: 'Valid', items: [] }), /could not save programme/, 'saveEvent must fail loudly on storage error');
assert.throws(() => store.saveActiveSession({ eventId: 'ev-1' }), /could not save active session snapshot/, 'saveActiveSession must fail loudly on storage error');
assert.throws(() => store.saveHistoryRecord({ id: 'rec-1' }), /could not save history record/, 'saveHistoryRecord must fail loudly on storage error');
assert.throws(() => store.deleteEvent('valid-id'), /could not delete programme/, 'deleteEvent must fail loudly on storage error');
console.log('✓ TEST 2 PASSED: Critical storage write errors throw descriptive exceptions rather than swallowing.');

// Restore memory storage
globalThis.localStorage = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, val) => memory.set(key, String(val)),
  removeItem: key => memory.delete(key),
  clear: () => memory.clear()
};

// 3. Backup export and import round-trip
const exported = store.exportBackup();
assert.ok(exported.includes('Sunday School'), 'Exported backup contains events');
assert.equal(store.importBackup(exported), true, 'Backup import succeeds');

// 4. Corrupted backup rejection
assert.equal(store.importBackup('{not json'), false, 'Corrupted JSON backup fails cleanly');
console.log('✓ TEST 3 PASSED: Backup serialization, verification and corrupt import handling verified.');

// 5. Active session persistence and clearing
const sampleSession = {
  sessionId: 'run-qa-123',
  eventId: 'event-123',
  eventName: 'Sunday QA',
  eventDate: '2026-11-12',
  status: 'ACTIVE',
  items: [],
  activeItemIndex: 0,
  activeItemPath: [0],
  itemElapsedSeconds: 45,
  itemGraceGrantedSeconds: 0,
  itemGraceElapsedSeconds: 0,
  isPaused: false,
  totalEventElapsedSeconds: 45,
  lastTickTimestamp: Date.now(),
  runMode: 'continuous',
  scheduleMode: 'continue',
  overrideLogs: [],
  completedSegmentRecords: []
};

store.saveActiveSession(sampleSession);
assert.equal(store.getActiveSession()?.sessionId, 'run-qa-123', 'Saved active session retrieved accurately');
store.clearActiveSession();
assert.equal(store.getActiveSession(), null, 'Active session cleared cleanly');
console.log('✓ TEST 4 PASSED: Active session persistence and clearing verified.');

console.log('>>> ALL DURABLE STORAGE & ERROR HARDENING CONTRACT TESTS PASSED! <<<');
