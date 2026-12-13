import assert from 'node:assert/strict';
import { createRuntime } from '../verifyRuntime.mjs';

const make = (id, seconds, flexible = false, extra = {}) => ({ id, name: id, type: 'segment', plannedDuration: seconds, isFlexible: flexible, warningThreshold: 0, ...extra });
const plain = value => JSON.parse(JSON.stringify(value));
let count = 0;
function test(name, run) { try { run(); count++; console.log(`✓ ${name}`); } catch (error) { console.error(`FAILED clock/manager: ${name}`); throw error; } }

test('Local clock window, old AM/PM value and explicit overnight end', () => {
  const r = createRuntime();
  assert.equal(r.localDateKey(new Date(2026, 10, 10, 23, 59)), '2026-11-10');
  assert.equal(r.normalizeClock('9:00 AM'), '09:00');
  assert.equal(r.normalizeClock('11:00 PM'), '23:00');
  const twoHours = r.resolveClockWindow({ date: '2026-10-19', startTime: '09:00', targetEndTime: '11:00' });
  assert.equal(twoHours.budgetSeconds, 7200);
  const overnight = r.resolveClockWindow({ date: '2026-10-19', startTime: '23:30', targetEndTime: '01:00', targetEndNextDay: true });
  assert.equal(overnight.budgetSeconds, 5400);
  assert.throws(() => r.resolveClockWindow({ date: '2026-10-19', startTime: '23:30', targetEndTime: '01:00' }), /after/);
  assert.throws(() => r.resolveClockWindow({ date: '2026-10-19', startTime: '09:00', targetEndTime: '11:00', latestEndTime: '10:50' }), /Latest/);
});

test('Nested groups count leaf time once and report fixed-time overflow', () => {
  const r = createRuntime();
  const items = [make('Group', 3600, false, { children: [make('Prayer', 1800), make('Song', 1800, true)] }), make('Sermon', 4200)];
  const budget = r.summarizeBudget(items, 7200);
  assert.equal(budget.fixedSeconds, 6000); assert.equal(budget.flexibleSeconds, 1800);
  assert.equal(budget.assignedSeconds, 7800); assert.equal(budget.unallocatedSeconds, -600);
});

test('Clock join suggestion is an estimate, identifies current stage and early start', () => {
  const r = createRuntime(); const start = new Date(2026, 9, 19, 9, 0);
  const items = [make('Prayer', 300), make('Praise', 1200), make('Hymn', 600)];
  const suggested = r.suggestClockPosition(items, start, new Date(start.getTime() + 15 * 60000));
  assert.equal(suggested.index, 1); assert.equal(suggested.elapsedSeconds, 600);
  const early = r.suggestClockPosition(items, start, new Date(start.getTime() - 60000));
  assert.equal(early.index, 0); assert.equal(early.beforeStart, true);
});

test('Rebalance cuts upcoming flexible items exactly, never the current or fixed item', () => {
  const r = createRuntime(); const now = new Date(2026, 9, 19, 9, 40);
  const items = [make('Current', 600), make('Fixed', 3000), make('Flex A', 1200, true), make('Flex B', 1200, true)];
  const proposal = r.proposeDeadlineRebalance(items, 0, 600, new Date(2026, 9, 19, 11, 0), now);
  assert.equal(proposal.requiredSeconds, 1200); assert.equal(proposal.recoveredSeconds, 1200); assert.equal(proposal.shortfallSeconds, 0);
  assert.equal(proposal.changes.reduce((sum, change) => sum + change.oldSeconds - change.newSeconds, 0), 1200);
  assert.ok(proposal.changes.every(change => change.itemId.startsWith('Flex')));
  const impossible = r.proposeDeadlineRebalance(items, 0, 600, new Date(2026, 9, 19, 10, 20), now);
  assert.ok(impossible.shortfallSeconds > 0);
});

test('Future-only edit preserves active and completed state, preset, and rejects stale revision', () => {
  const r = createRuntime(); const preset = [make('A', 120), make('B', 120, true), make('C', 120, true)];
  const timer = r.start(preset, 'approval'); r.advance(10000);
  const beforeElapsed = timer.getSession().itemElapsedSeconds;
  const change = { currentItemId: 'A', expectedRevision: timer.getSession().controlRevision || 0,
    rows: [{ id: 'C', name: 'Hymn', durationSeconds: 150, isFlexible: true, personInCharge: 'Choir' }, { id: 'B', name: 'B', durationSeconds: 90, isFlexible: false, personInCharge: '' }] };
  timer.editUpcomingProgramme(change);
  assert.deepEqual(plain(timer.getFlattenedItems().map(item => item.id)), ['A', 'C', 'B']);
  assert.equal(timer.getFlattenedItems()[1].name, 'Hymn'); assert.equal(timer.getFlattenedItems()[1].personInCharge, 'Choir');
  assert.equal(timer.getSession().itemElapsedSeconds, beforeElapsed); assert.equal(timer.getCurrentItem().plannedDuration, 120);
  assert.equal(preset[2].name, 'C');
  assert.throws(() => timer.editUpcomingProgramme(change), /changed/);
});

test('Invalid nested group edit is atomic and says which group overflowed', () => {
  const r = createRuntime(); const timer = r.start([make('Group', 120, false, { children: [make('A', 60), make('B', 60, true)] }), make('C', 60)], 'approval');
  const before = plain(timer.getSession());
  assert.throws(() => timer.editUpcomingProgramme({ currentItemId: 'A', expectedRevision: before.controlRevision || 0,
    rows: [{ id: 'B', name: 'B', durationSeconds: 90, isFlexible: true }, { id: 'C', name: 'C', durationSeconds: 60, isFlexible: false }] }), /Group.*exceed/);
  assert.deepEqual(plain(timer.getSession()), before);
});

test('Phone future edit is applied once, audited after validation and rejects a stale replay', () => {
  const r = createRuntime(); const timer = r.start([make('A', 120), make('B', 120, true)], 'approval');
  const session = timer.getSession();
  const command = { action: 'EDIT_UPCOMING', sessionId: session.sessionId, itemId: 'A', revision: session.controlRevision || 0,
    clientName: 'Pastor', payload: { currentItemId: 'A', expectedRevision: session.controlRevision || 0,
      rows: [{ id: 'B', name: 'Revised hymn', durationSeconds: 180, isFlexible: true }] } };
  r.RemoteServer.executeHostCommand(command);
  assert.equal(timer.getNextItem().name, 'Revised hymn');
  assert.ok(timer.getSession().overrideLogs.some(log => log.details.includes('Pastor')));
  assert.throws(() => r.RemoteServer.executeHostCommand(command), /controls changed/);
});

test('Shift keeps allowances and rebalance fits target without changing source preset', () => {
  const r = createRuntime(); const preset = [make('A', 600), make('B', 600, true), make('C', 600, true)];
  const timer = r.TimerEngine; timer.initEvent('qa', 'Clock QA', '1970-01-01', preset, 'approval', undefined, undefined, undefined,
    { startTime: '00:00', targetEndTime: '00:30', latestEndTime: '00:35' }); timer.startEvent();
  const firstTarget = timer.getSession().targetEndTimestamp;
  assert.throws(() => timer.shiftTarget(firstTarget), /later/);
  timer.shiftTarget(firstTarget + 120000);
  assert.equal(timer.getSession().scheduleMode, 'shift'); assert.equal(timer.getNextItem().plannedDuration, 600);
  assert.throws(() => timer.shiftTarget(firstTarget + 360000), /latest/);
  const revision = timer.getSession().controlRevision || 0;
  timer.applyDeadlineRebalance(false, 'A', revision);
  assert.equal(timer.getSession().scheduleMode, 'rebalance'); assert.equal(timer.getCurrentItem().plannedDuration, 600);
  assert.equal(preset[1].plannedDuration, 600);
  assert.ok(timer.getNextItem().plannedDuration < 600);
  assert.throws(() => timer.applyDeadlineRebalance(false, 'A', revision), /changed/);
});

test('Completed live order can become a separate template without rewriting the source', () => {
  const r = createRuntime(); const source = { id: 'saved', name: 'Service', date: '2026-10-19', items: [make('Prayer', 60)], createdAt: 'old', updatedAt: 'old' };
  const timer = r.TimerEngine; timer.initEvent('saved', 'Service', '2026-10-19', source.items, 'approval');
  timer.startEvent(); timer.insertLiveActivity({ anchorId: 'Prayer', position: 'after', name: 'Hymn', durationSeconds: 90 });
  timer.completeEvent();
  const revised = r.createRevisedPreset(timer.getSession(), source, new Date(2026, 9, 19, 12, 0));
  assert.notEqual(revised.id, source.id); assert.equal(revised.isTemplate, true); assert.equal(revised.templateSourceId, source.id);
  assert.equal(revised.items.length, 2); assert.equal(source.items.length, 1);
});

test('Laptop clock corrections warn and do not jump the running countdown', () => {
  const r = createRuntime(); const timer = r.start([make('Sermon', 600)], 'approval');
  r.advance(1000); assert.equal(timer.getSession().itemElapsedSeconds, 1);
  r.adjustWall(600000); r.advance(1000);
  assert.equal(timer.getSession().itemElapsedSeconds, 2);
  assert.match(timer.getSession().clockAdjustmentWarning, /Countdown was preserved/);
  assert.ok(timer.getSession().overrideLogs.some(log => log.action === 'Laptop Clock Changed'));
  const before = timer.getSession().itemElapsedSeconds;
  r.advance(61000); assert.equal(timer.getSession().itemElapsedSeconds, before + 61);
  const backwards = createRuntime(); const second = backwards.start([make('Sermon', 600)], 'approval');
  backwards.advance(1000); backwards.adjustWall(-600000); backwards.advance(1000);
  assert.equal(second.getSession().itemElapsedSeconds, 2);
  assert.match(second.getSession().clockAdjustmentWarning, /-600 seconds/);
});

console.log(`${count} clock and programme-manager regressions passed.`);
