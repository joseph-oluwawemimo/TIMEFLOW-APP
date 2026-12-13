import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: `export * from './src/services/offlinePlannerStorage';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false });
const { OfflinePlannerStorage: store } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const memory = new Map();
globalThis.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
const item = (id, seconds, children) => ({ id, name: id, type: 'segment', plannedDuration: seconds, children, isFlexible: true, warningThreshold: 0 });
const now = new Date().toISOString();
const event = { id: 'offline-1', name: 'Sunday programme', date: '2026-11-15', startTime: '09:00', targetEndTime: '11:00', items: [item('Group', 1200, [item('A1', 480), item('A2', 480), item('A3', 240)])], createdAt: now, updatedAt: now };

assert.deepEqual(store.list(), []);
const saved = store.save(event);
assert.equal(store.list()[0].name, 'Sunday programme');
assert.equal(store.list()[0].items[0].children.length, 3);
assert.throws(() => store.save({ ...event, name: 'Stale edit' }, 'wrong-revision'), /changed on this device/);
assert.equal(store.list()[0].name, 'Sunday programme', 'stale save must leave existing data intact');
assert.throws(() => store.save({ ...event, id: 'invalid', items: [item('Group', 1200, [item('A1', 480), item('A2', 480), item('A3', 420)])] }), /over its allowance by 180 seconds/);
assert.equal(store.list().length, 1, 'over-budget save must not persist');
assert.throws(() => store.import('{bad'), /invalid JSON/);
assert.throws(() => store.import(JSON.stringify(event)), /already on this device/);
const imported = store.import(JSON.stringify({ ...event, id: 'offline-2' }));
assert.equal(imported.id, 'offline-2');
assert.equal(store.list().length, 2);
memory.set('timeflow_offline_planner_v1', '{broken');
assert.throws(() => store.list(), /storage is unreadable/);
console.log('✓ Offline planner keeps programs locally, detects conflicts, rejects over-budget and corrupt data, and imports transfer files.');
