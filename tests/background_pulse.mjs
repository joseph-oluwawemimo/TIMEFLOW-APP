import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';
const bundle = await build({ entryPoints: ['src/utils/reliablePulse.ts'], bundle: true, platform: 'node', format: 'cjs', write: false });
const workers = [], revoked = [], intervals = new Map(), errors = [];
let intervalId = 0;
const context = vm.createContext({ module: { exports: {} }, Blob,
  console: { error: (...args) => errors.push(args) },
  URL: { createObjectURL: () => 'blob:qa-worker', revokeObjectURL: value => revoked.push(value) },
  Worker: class {
    constructor(url) { this.url = url; workers.push(this); }
    terminate() { this.terminated = true; }
  },
  window: { setInterval: callback => { intervals.set(++intervalId, callback); return intervalId; }, clearInterval: id => intervals.delete(id) }
});
vm.runInContext(bundle.outputFiles[0].text, context);
let count = 0;
const stop = context.module.exports.reliablePulse(() => count++, 250, 'QA remote host');
assert.equal(workers.length, 1); assert.equal(intervals.size, 0, 'A healthy host must not depend on throttled window intervals');
workers[0].onmessage(); workers[0].onmessage(); assert.equal(count, 2, 'Worker pulses reach the host without a window timer firing');
workers[0].onerror({ message: 'Simulated worker failure' });
assert.equal(errors.length, 1); assert.equal(workers[0].terminated, true); assert.equal(intervals.size, 1);
[...intervals.values()][0](); assert.equal(count, 3);
stop(); assert.equal(intervals.size, 0); assert.equal(revoked.length, 1);
console.log('✓ Actual background pulse: worker delivery independent of window timers, explicit fallback errors, worker termination and interval/URL cleanup passed.');
