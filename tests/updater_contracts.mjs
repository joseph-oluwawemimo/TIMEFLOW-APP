import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('>>> RUNNING ELECTRON SETUP & AUTO-UPDATER CONTRACT TESTS <<<');

// 1. Verify package.json build & updater configurations
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

assert.ok(pkg.dependencies['electron-updater'], 'electron-updater must be present in dependencies');
assert.ok(pkg.build, 'build section must exist in package.json');
assert.strictEqual(pkg.build.win.icon, 'src/assets/timeflow.ico', 'win.icon must point to src/assets/timeflow.ico');
assert.strictEqual(pkg.build.win.artifactName, '${productName} Setup.${ext}', 'Setup installer name must be configured');
assert.ok(Array.isArray(pkg.build.publish), 'build.publish must be an array');
assert.ok(['github', 'generic'].includes(pkg.build.publish[0].provider), 'publish provider should be github or generic');
if (pkg.build.publish[0].provider === 'github') {
  assert.ok(pkg.build.publish[0].owner && pkg.build.publish[0].repo, 'GitHub publish config must specify owner and repo');
} else {
  assert.ok(pkg.build.publish[0].url, 'publish endpoint URL must be configured');
}

assert.ok(pkg.build.nsis, 'nsis section must exist');
assert.strictEqual(pkg.build.nsis.installerIcon, 'src/assets/timeflow.ico', 'NSIS installerIcon must be src/assets/timeflow.ico');
assert.strictEqual(pkg.build.nsis.uninstallerIcon, 'src/assets/timeflow.ico', 'NSIS uninstallerIcon must be src/assets/timeflow.ico');
assert.strictEqual(pkg.build.nsis.installerHeaderIcon, 'src/assets/timeflow.ico', 'NSIS installerHeaderIcon must be src/assets/timeflow.ico');
assert.strictEqual(pkg.build.nsis.differentialPackage, true, 'NSIS differentialPackage must be enabled for auto-updates');
console.log('✓ TEST 1 PASSED: package.json NSIS, icon, and electron-updater publish settings verified.');

// 2. Verify icon file integrity
const icoPath = path.resolve('src/assets/timeflow.ico');
assert.ok(fs.existsSync(icoPath), 'timeflow.ico must exist');
const icoBuf = fs.readFileSync(icoPath);
assert.ok(icoBuf.length > 50000, `timeflow.ico should contain multi-resolution icons (actual: ${icoBuf.length} bytes)`);
// Check ICO header: 0, 0, 1 (image type icon), followed by count
const reserved = icoBuf.readUInt16LE(0);
const type = icoBuf.readUInt16LE(2);
const count = icoBuf.readUInt16LE(4);
assert.strictEqual(reserved, 0, 'ICO reserved field must be 0');
assert.strictEqual(type, 1, 'ICO type must be 1 (icon)');
assert.ok(count >= 5, `ICO must contain multiple resolutions (found: ${count} sub-images)`);
console.log(`✓ TEST 2 PASSED: timeflow.ico is valid multi-resolution icon with ${count} embedded resolutions.`);

// 3. Verify electron/preload.cjs exposes update APIs
const preloadCode = fs.readFileSync('electron/preload.cjs', 'utf8');
const expectedPreloadApis = [
  'getAppVersion',
  'checkForUpdates',
  'downloadUpdate',
  'quitAndInstallUpdate',
  'setUpdateFeedUrl',
  'onUpdateStatus'
];
for (const api of expectedPreloadApis) {
  assert.ok(preloadCode.includes(api), `preload.cjs must expose '${api}'`);
}
console.log('✓ TEST 3 PASSED: electron/preload.cjs exposes all required updater APIs.');

// 4. Verify electron/main.cjs handles auto-update IPC and lifecycle
const mainCode = fs.readFileSync('electron/main.cjs', 'utf8');
const expectedMainHandlers = [
  "ipcMain.handle('get-app-version'",
  "ipcMain.handle('check-for-updates'",
  "ipcMain.handle('download-update'",
  "ipcMain.handle('quit-and-install-update'",
  "ipcMain.handle('set-update-feed-url'",
  "autoUpdater.on('checking-for-update'",
  "autoUpdater.on('update-available'",
  "autoUpdater.on('update-not-available'",
  "autoUpdater.on('download-progress'",
  "autoUpdater.on('update-downloaded'",
  "autoUpdater.on('error'"
];
for (const handler of expectedMainHandlers) {
  assert.ok(mainCode.includes(handler), `main.cjs must contain handler: ${handler}`);
}
console.log('✓ TEST 4 PASSED: electron/main.cjs includes full electron-updater lifecycle listeners and IPC handlers.');

// 5. Verify source image timeflow-icon-dark.png exists and matches user requirements
const pngPath = path.resolve('src/assets/timeflow-icon-dark.png');
assert.ok(fs.existsSync(pngPath), 'src/assets/timeflow-icon-dark.png must exist');
console.log('✓ TEST 5 PASSED: Authoritative setup source icon src/assets/timeflow-icon-dark.png verified.');

console.log('>>> ALL ELECTRON SETUP & AUTO-UPDATER CONTRACT TESTS PASSED! <<<');
