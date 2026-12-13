import assert from 'node:assert/strict';
import { createRuntime } from '../verifyRuntime.mjs';
const item = (id, seconds = 1200, extra = {}) => ({ id, name: id, type: 'segment', plannedDuration: seconds, isFlexible: false, warningThreshold: 0, ...extra });
const plain = value => JSON.parse(JSON.stringify(value));
let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log(`✓ ${name}`); } catch (e) { console.error(`FAILED live-session regression: ${name}`); throw e; } }

test('Live edits and recovery snapshots never mutate a supplied preset', () => {
  const r = createRuntime(); const preset = [item('A'), item('B')]; const original = plain(preset);
  const timer = r.start(preset, 'approval'); timer.adjustItemDuration(60);
  assert.deepEqual(preset, original); assert.equal(timer.getSession().items[0].plannedDuration, 1260);
  const restored = r.snapshots.at(-1); timer.restoreSession(restored);
  assert.equal(timer.getCurrentItem().plannedDuration, 1260);
  restored.items[0].name = 'External mutation'; assert.equal(timer.getCurrentItem().name, 'A');
});
test('Late join starts at 18:00, preserves original plan, and records measured time honestly', () => {
  const r = createRuntime(); const timer = r.TimerEngine;
  timer.initEvent('late', 'Bible Study', '2026-10-16', [item('Earlier', 600), item('Study', 1200)], 'continuous');
  timer.startFromActivity(1, 120); timer.startEvent();
  assert.equal(timer.getRemainingSeconds(), 1080); assert.equal(timer.getSession().totalEventElapsedSeconds, 0);
  assert.deepEqual(plain(timer.getSession().preTrackingItemIds), ['Earlier']);
  assert.equal(r.announcements.length, 0); assert.equal(r.alarms.length, 0);
  r.advance(1080000);
  r.advance(5000);
  const record = r.history[0].segmentRecords[0];
  assert.equal(record.actualDuration, 1080); assert.equal(record.preTrackingSeconds, 120); assert.equal(record.accountedDurationSeconds, 1200);
  assert.equal(r.history[0].segmentRecords.length, 1); assert.equal(r.history[0].actualTotalDuration, 1080);
  assert.equal(r.history[0].preTrackingElapsedSeconds, 720); assert.equal(r.history[0].difference, 0);
});
test('Exact remaining time preserves elapsed/paused state and survives restore', () => {
  const r = createRuntime(); const timer = r.start([item('A')], 'approval'); r.advance(10000); timer.pauseTimer();
  timer.setRemainingTime(450); assert.equal(timer.getRemainingSeconds(), 450);
  assert.equal(timer.getSession().itemElapsedSeconds, 10); assert.equal(timer.getSession().status, 'PAUSED');
  assert.equal(timer.getCurrentItem().sourcePlannedDuration, 1200);
  timer.restoreSession(r.snapshots.at(-1)); r.advance(60000); assert.equal(timer.getRemainingSeconds(), 450);
  timer.resumeTimer(); r.advance(1000); assert.equal(timer.getRemainingSeconds(), 449);
});
test('Insert into a running nine-item programme preserves current timer and next order', () => {
  const r = createRuntime(); const source = Array.from({ length: 9 }, (_, i) => item(`Item ${i + 1}`, 60));
  const timer = r.start(source, 'continuous'); r.advance(10000);
  timer.insertLiveActivity({ anchorId: 'Item 1', position: 'after', name: 'Testimony', durationSeconds: 120, personInCharge: 'Pastor Daniel' });
  assert.equal(timer.getFlattenedItems().length, 10); assert.equal(timer.getCurrentItem().id, 'Item 1');
  assert.equal(timer.getSession().itemElapsedSeconds, 10); assert.equal(timer.getNextItem().name, 'Testimony');
  assert.equal(r.broadcasts.at(-1).programme[1].personInCharge, 'Pastor Daniel'); assert.equal(source.length, 9);
  r.advance(50000);
  r.advance(5000);
  assert.equal(timer.getCurrentItem().name, 'Testimony'); assert.equal(timer.getRemainingSeconds(), 120);
});
test('Nested insertion is atomic and requires explicit group extension', () => {
  const r = createRuntime(); const source = [item('Group', 120, { children: [item('A', 60), item('B', 60)] })];
  const timer = r.start(source, 'approval'); const before = plain(timer.getSession());
  const input = { anchorId: 'A', position: 'after', name: 'Extra', durationSeconds: 30 };
  assert.throws(() => timer.insertLiveActivity(input), /Extend group allowance/);
  assert.deepEqual(plain(timer.getSession()), before);
  timer.insertLiveActivity({ ...input, extendGroup: true });
  assert.equal(timer.getSession().items[0].plannedDuration, 150); assert.equal(source[0].plannedDuration, 120);
});
test('Invalid insertion, late join and remaining values fail without changing the preset', () => {
  const r = createRuntime(); const timer = r.start([item('A'), item('B')], 'approval');
  assert.throws(() => timer.insertLiveActivity({ anchorId: 'A', position: 'before', name: 'Past', durationSeconds: 60 }), /after the current/);
  assert.throws(() => timer.joinActivity(1, 1200), /less than/);
  assert.throws(() => timer.setRemainingTime(-1), /whole seconds/);
  assert.throws(() => timer.setRemainingTime(NaN), /whole seconds/);
  assert.equal(timer.getCurrentItem().id, 'A'); assert.equal(timer.getSession().completedSegmentRecords.length, 0);
});
test('Paused insertion stays paused and is restored in the same order', () => {
  const r = createRuntime(); const timer = r.start([item('A'), item('B')], 'approval'); timer.pauseTimer();
  timer.insertLiveActivity({ anchorId: 'B', position: 'before', name: 'Inserted', durationSeconds: 90 });
  timer.restoreSession(r.snapshots.at(-1)); r.advance(60000);
  assert.equal(timer.getSession().status, 'PAUSED'); assert.equal(timer.getSession().itemElapsedSeconds, 0); assert.equal(timer.getNextItem().name, 'Inserted');
});
test('Appearance updates immediately broadcast while paused and idle', () => {
  const r = createRuntime(); const timer = r.start([item('A')], 'approval'); timer.pauseTimer();
  const profiles = r.normalizeAppearance(); profiles.obsLower.timerScale = 1.6;
  timer.updateSettings({ ...r.settings, displayAppearance: profiles, obsLowerThird: { preset: 'modern' } });
  assert.equal(r.broadcasts.at(-1).displayAppearance.obsLower.timerScale, 1.6); assert.equal(r.broadcasts.at(-1).obsLowerThirdConfig.preset, 'modern');
  assert.equal(timer.getSession().status, 'PAUSED');
  timer.discardActiveSession(); timer.updateSettings({ ...r.settings, displayAppearance: profiles });
  assert.equal(r.broadcasts.at(-1).displayAppearance.obsLower.timerScale, 1.6);
});
test('Typography normalization clamps unsafe values and duration input rejects malformed time', () => {
  const r = createRuntime(); const profiles = r.normalizeAppearance({ stage: { timerScale: Infinity, timerWeight: 9999, titleScale: -10 } });
  assert.equal(profiles.stage.timerScale, 1); assert.equal(profiles.stage.titleScale, .5); assert.equal(profiles.stage.timerWeight, 900);
  assert.equal(r.parseDurationInput('07:30'), 450); assert.throws(() => r.parseDurationInput('07:99')); assert.throws(() => r.parseDurationInput('abc'));
});
test('Real phone host applies +5 exactly once per current revision and rejects stale control', () => {
  const r = createRuntime(); const timer = r.start([item('A'), item('B')], 'approval');
  const session = timer.getSession(); const command = { type: 'REMOTE_COMMAND', id: 'phone-command-1', action: 'ADD_TIME', payload: 300, sessionId: session.sessionId, itemId: 'A', revision: session.controlRevision || 0, clientName: 'Pastor Daniel' };
  r.RemoteServer.executeHostCommand(command); assert.equal(timer.getRemainingSeconds(), 1500);
  assert.throws(() => r.RemoteServer.executeHostCommand(command), /controls changed/); assert.equal(timer.getRemainingSeconds(), 1500);
  assert.ok(timer.getSession().overrideLogs.some(log => log.details.includes('Pastor Daniel')));
});
test('Tick updates do not invalidate controls, but a different session/item does', () => {
  const r = createRuntime(); const timer = r.start([item('A', 10), item('B', 60)], 'continuous');
  const revision = timer.getSession().controlRevision || 0; r.advance(1000); assert.equal(timer.getSession().controlRevision || 0, revision);
  assert.throws(() => r.RemoteServer.executeHostCommand({ action: 'NEXT_EVENT', sessionId: 'wrong', itemId: 'A', revision }), /controls changed/);
  const id = timer.getSession().sessionId; r.advance(9000); r.advance(5000);
  assert.throws(() => r.RemoteServer.executeHostCommand({ action: 'NEXT_EVENT', sessionId: id, itemId: 'A', revision }), /controls changed/);
  assert.equal(timer.getCurrentItem().id, 'B');
});
test('Adding time after an overrun is a fresh allowance, without changing tracked elapsed', () => {
  const r = createRuntime(); const timer = r.start([item('A', 60)], 'approval'); r.advance(90000);
  timer.extendCurrentTime(300); assert.equal(timer.getRemainingSeconds(), 300); assert.equal(timer.getSession().itemElapsedSeconds, 90);
  r.advance(1000); assert.equal(timer.getRemainingSeconds(), 299); assert.equal(timer.getSession().status, 'ACTIVE');
});
test('Confirmed overdue late start holds in Approval without replaying earlier alerts', () => {
  const r = createRuntime(); const timer = r.TimerEngine;
  timer.initEvent('overdue', 'Overdue QA', '2026-10-16', [item('A', 300), item('B', 60)], 'approval');
  assert.throws(() => timer.startFromActivity(0, 360), /confirm zero\/overtime/);
  timer.startFromActivity(0, 360, true); timer.startEvent();
  assert.equal(timer.getSession().status, 'TIME_UP'); assert.equal(r.broadcasts.at(-1).remainingSeconds, -60);
  r.advance(10000); assert.equal(timer.getCurrentItem().id, 'A'); assert.equal(r.alarms.length, 0);
  timer.nextSegment(); assert.equal(timer.getCurrentItem().id, 'B'); assert.equal(timer.getSession().completedSegmentRecords[0].actualDuration, 10);
});
test('Confirmed zero late start in Continuous advances after 5s TIME UP hold without importing fake measured time', () => {
  const r = createRuntime(); const timer = r.TimerEngine;
  timer.initEvent('zero', 'Zero QA', '2026-10-16', [item('A', 300), item('B', 60)], 'continuous');
  timer.startFromActivity(0, 300, true); timer.startEvent(); r.advance(6000);
  assert.equal(timer.getCurrentItem().id, 'B'); assert.equal(timer.getRemainingSeconds(), 59);
  assert.equal(timer.getSession().completedSegmentRecords[0].actualDuration, 0); assert.equal(r.alarms.length, 0);
});
console.log(`${passed} additional actual live-session/phone-host regressions passed.`);
