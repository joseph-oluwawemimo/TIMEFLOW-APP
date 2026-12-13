// Test the actual packaged HTTP relay without opening Electron or user data.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const reportedErrors = [];
const electronStub = {
  app: { requestSingleInstanceLock: () => false, quit() {}, on() {},
    whenReady: () => ({ then() {} }) },
  BrowserWindow: {}, ipcMain: {}, dialog: {}
};
const context = vm.createContext({
  URL,
  require: name => name === 'electron' ? electronStub : name.startsWith('./') ? require(path.join(process.cwd(), 'electron', name)) : require(name),
  __dirname: path.join(process.cwd(), 'electron'), process,
  console: { log() {}, warn() {}, error: (...args) => reportedErrors.push(args) }
});
const source = await fs.readFile('electron/main.cjs', 'utf8');
vm.runInContext(`${source}\nglobalThis.testStartServer = startLocalHttpServer;`, context);
const assetDirectory = path.join(process.cwd(), 'src', 'assets');
const server = await context.testStartServer(assetDirectory, 0);
let fallbackServer;
try {
  const base = `http://127.0.0.1:${server.address().port}/__timeflow/display-sync`;
  assert.equal((await fetch(base)).status, 204, 'Empty relay is a valid standby response');
  const payload = { type: 'SYNC_STATE', eventTitle: 'OBS Regression', remainingSeconds: 90 };
  assert.equal((await fetch(base, { method: 'POST', body: JSON.stringify(payload) })).status, 204);
  const stateResponse = await fetch(base);
  assert.deepEqual(await stateResponse.json(), payload, 'OBS receives the exact controller state');
  assert.equal(stateResponse.headers.get('cache-control'), 'no-store');
  assert.equal((await fetch(base, { method: 'POST', body: '{broken' })).status, 400);
  assert.equal((await fetch(base, { method: 'POST', body: 'x'.repeat(1_000_001) })).status, 413);
  assert.equal((await fetch(base, { method: 'PUT' })).status, 405);
  assert.equal((await fetch(base, { method: 'OPTIONS' })).status, 204);
  assert.deepEqual(await (await fetch(base)).json(), payload, 'Rejected data must not replace the last good state');
  assert.equal(reportedErrors.length, 2, 'Invalid and oversized payloads report their failures');
  const mediaBase = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${mediaBase}/..%5c..%5cpackage.json`)).status, 403, 'LAN media server must not expose files outside its asset directory');
  assert.equal((await fetch(base, { headers: { Origin: 'http://untrusted.example' } })).status, 403, 'Display relay is not a public cross-origin API');
  assert.equal((await fetch(`${mediaBase}/__timeflow/remote/state`)).status, 401, 'Packaged phone API requires pairing');
  const movie = await fs.readFile(path.join(assetDirectory, 'timeflow-transition.mp4'));
  const movieRange = await fetch(`${mediaBase}/timeflow-transition.mp4`, { headers: { Range: 'bytes=0-99' } });
  assert.equal(movieRange.status, 206);
  assert.equal(movieRange.headers.get('content-type'), 'video/mp4');
  assert.equal(movieRange.headers.get('content-range'), `bytes 0-99/${movie.length}`);
  assert.deepEqual(Buffer.from(await movieRange.arrayBuffer()), movie.subarray(0, 100));
  const movieHead = await fetch(`${mediaBase}/timeflow-transition.mp4`, { method: 'HEAD' });
  assert.equal(movieHead.headers.get('content-length'), String(movie.length));
  assert.equal((await fetch(`${mediaBase}/timeflow-transition.mp4`, { headers: { Range: `bytes=${movie.length}-` } })).status, 416);
  const bell = await fetch(`${mediaBase}/timeflow-hand-bell.mp3`, { method: 'HEAD' });
  assert.equal(bell.headers.get('content-type'), 'audio/mpeg');
  fallbackServer = await context.testStartServer(assetDirectory, server.address().port);
  assert.notEqual(fallbackServer.address().port, server.address().port, 'A busy port uses a new working origin');
  assert.equal((await fetch(`http://127.0.0.1:${fallbackServer.address().port}/__timeflow/display-sync`)).status, 204);
  console.log('✓ Production OBS relay and media: sync, validation, busy-port fallback, audio/video MIME, HEAD, byte ranges, and invalid ranges passed.');
} finally {
  await Promise.all([server, fallbackServer].filter(Boolean).map(listener =>
    new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()))));
}
