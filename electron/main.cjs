const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const os = require('os');
const http = require('http');
const fs = require('fs');
const { createRemoteRelay } = require('./remoteRelay.cjs');

let mainWindow = null;
let localServer = null;
const SERVER_PORT = 5173;

// Prevent multiple instances
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
  if (autoUpdater) {
    autoUpdater.logger = console;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
  }
} catch (err) {
  console.warn('TIMEFLOW updater not available in current environment:', err.message);
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', payload);
  }
}

if (autoUpdater) {
  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ status: 'checking', message: 'Checking for TIMEFLOW updates...' });
  });

  autoUpdater.on('update-available', (info) => {
    sendUpdateStatus({
      status: 'available',
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: info.releaseNotes,
      message: `TIMEFLOW v${info.version} is available!`
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    sendUpdateStatus({
      status: 'not-available',
      version: info ? info.version : app.getVersion(),
      message: 'You have the latest version of TIMEFLOW.'
    });
  });

  autoUpdater.on('error', (err) => {
    sendUpdateStatus({
      status: 'error',
      error: err ? (err.message || String(err)) : 'Unknown update error',
      message: 'Could not complete update check.'
    });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    sendUpdateStatus({
      status: 'downloading',
      percent: progressObj.percent,
      bytesPerSecond: progressObj.bytesPerSecond,
      transferred: progressObj.transferred,
      total: progressObj.total,
      message: `Downloading update: ${Math.round(progressObj.percent)}%`
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({
      status: 'downloaded',
      version: info.version,
      releaseNotes: info.releaseNotes,
      message: `TIMEFLOW v${info.version} downloaded. Restart to apply update.`
    });
  });
}

// Durable native storage independent of HTTP origin or port fallback
const userDataDir = (app && typeof app.getPath === 'function') ? app.getPath('userData') : path.join(os.homedir(), '.timeflow');
if (!fs.existsSync(userDataDir)) {
  try { fs.mkdirSync(userDataDir, { recursive: true }); } catch {}
}
const dataFilePath = path.join(userDataDir, 'timeflow_storage.json');
const backupFilePath = path.join(userDataDir, 'timeflow_storage.json.bak');

function readDurableStorage() {
  try {
    if (fs.existsSync(dataFilePath)) {
      return JSON.parse(fs.readFileSync(dataFilePath, 'utf8'));
    }
    if (fs.existsSync(backupFilePath)) {
      return JSON.parse(fs.readFileSync(backupFilePath, 'utf8'));
    }
  } catch (err) {
    console.error('Failed to read durable storage:', err);
    if (fs.existsSync(backupFilePath)) {
      try {
        return JSON.parse(fs.readFileSync(backupFilePath, 'utf8'));
      } catch (e) {
        console.error('Failed to read backup storage:', e);
      }
    }
  }
  return null;
}

function writeDurableStorage(data) {
  try {
    if (!data || typeof data !== 'object') throw new Error('Storage payload must be an object');
    const serialized = JSON.stringify(data, null, 2);
    const tmpPath = dataFilePath + '.tmp';
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    if (fs.existsSync(dataFilePath)) {
      try { fs.copyFileSync(dataFilePath, backupFilePath); } catch (e) { console.warn('Could not create storage backup:', e); }
    }
    fs.renameSync(tmpPath, dataFilePath);
    return true;
  } catch (err) {
    console.error('Failed to write durable storage:', err);
    throw err;
  }
}

// Minimal local static HTTP server for OBS Browser Sources & offline network access in production
function startLocalHttpServer(staticDir, port = SERVER_PORT) {
  let latestDisplayState = '';
  const remoteRelay = createRemoteRelay({ getState: () => latestDisplayState });
  const displayRelayPath = '/__timeflow/display-sync';
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg',
    '.mpeg': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.woff2': 'font/woff2'
  };

  const server = http.createServer((req, res) => {
    let requestHostname;
    try { requestHostname = new URL(`http://${req.headers.host}`).hostname; }
    catch { res.writeHead(400); res.end('Invalid request host.'); return; }
    if (req.url.startsWith('/__timeflow/remote/')) { remoteRelay(req, res); return; }
    // Enable CORS for broadcast clients
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    const urlPath = req.url.split('?')[0];
    if (urlPath === '/__timeflow/storage') {
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) || !['localhost', '127.0.0.1', '[::1]'].includes(requestHostname)) {
        res.writeHead(403); res.end('Storage endpoint is restricted to localhost.'); return;
      }
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'OPTIONS') {
        res.writeHead(204); res.end(); return;
      }
      if (req.method === 'GET') {
        const data = readDurableStorage();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data || {}));
        return;
      }
      if (req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            writeDurableStorage(parsed);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
          } catch (err) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
          }
        });
        return;
      }
      res.writeHead(405); res.end('Method not allowed'); return;
    }
    if (urlPath === displayRelayPath) {
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) || !['localhost', '127.0.0.1', '[::1]'].includes(requestHostname) || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) {
        res.writeHead(403); res.end('Use a paired phone remote for LAN access. Display relay is laptop-local.'); return;
      }
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === 'DELETE') {
        latestDisplayState = '';
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === 'GET') {
        if (!latestDisplayState) {
          res.writeHead(204);
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(latestDisplayState);
        return;
      }
      if (req.method === 'POST') {
        let body = '';
        let tooLarge = false;
        req.on('data', (chunk) => {
          if (tooLarge) return;
          body += chunk.toString();
          if (body.length > 1_000_000) {
            tooLarge = true;
            console.error('TIMEFLOW display relay rejected a payload larger than 1 MB.');
            res.writeHead(413);
            res.end('TIMEFLOW display state exceeded 1 MB');
          }
        });
        req.on('end', () => {
          if (tooLarge) return;
          try {
            const parsed = JSON.parse(body);
            if (parsed?.type !== 'SYNC_STATE') throw new Error('Expected a SYNC_STATE payload');
            if (latestDisplayState && (parsed.broadcastTimestamp || 0) < (JSON.parse(latestDisplayState).broadcastTimestamp || 0)) { res.writeHead(204); res.end(); return; }
            latestDisplayState = JSON.stringify(parsed);
            res.writeHead(204);
            res.end();
          } catch (error) {
            console.error('TIMEFLOW display relay rejected a payload:', error);
            res.writeHead(400);
            res.end('Invalid TIMEFLOW display state');
          }
        });
        req.on('error', error => console.error('TIMEFLOW display relay request failed:', error));
        return;
      }
      res.writeHead(405);
      res.end('Method not allowed');
      return;
    }

    let filePath;
    try {
      const root = path.resolve(staticDir);
      filePath = path.resolve(root, '.' + decodeURIComponent(urlPath));
      if (filePath.toLowerCase() !== root.toLowerCase() && !filePath.toLowerCase().startsWith((root + path.sep).toLowerCase())) {
        res.writeHead(403); res.end('Requested path is outside TIMEFLOW assets.'); return;
      }
      if (filePath.includes('\0')) throw new Error('Null byte in asset path');
    } catch (error) {
      console.error('TIMEFLOW rejected an invalid asset path:', error.message);
      res.writeHead(400); res.end('Invalid TIMEFLOW asset path'); return;
    }

    // If file doesn't exist, fallback to index.html (SPA routing for /obs/timer etc.)
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(staticDir, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(500);
        res.end(`Server Error: ${err.code}`);
      } else {
        res.setHeader('Content-Type', contentType);
        res.setHeader('Accept-Ranges', 'bytes');
        const range = req.headers.range;
        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range);
          const start = match && match[1] ? Number(match[1]) : match && match[2] ? Math.max(0, content.length - Number(match[2])) : NaN;
          const end = match && match[1] && match[2] ? Math.min(content.length - 1, Number(match[2])) : content.length - 1;
          if (!Number.isInteger(start) || start < 0 || start >= content.length || end < start) {
            res.writeHead(416, { 'Content-Range': 'bytes */' + content.length });
            res.end();
            return;
          }
          res.writeHead(206, { 'Content-Range': 'bytes ' + start + '-' + end + '/' + content.length, 'Content-Length': end - start + 1 });
          res.end(req.method === 'HEAD' ? undefined : content.subarray(start, end + 1));
          return;
        }
        res.writeHead(200, { 'Content-Length': content.length });
        res.end(req.method === 'HEAD' ? undefined : content);
      }
    });
  });

  return new Promise((resolve, reject) => {
    let requestedPort = port;
    const onStartupError = (error) => {
      if (error.code === 'EADDRINUSE' && requestedPort !== 0) {
        console.warn(`TIMEFLOW port ${requestedPort} is busy; choosing an available port for the app and OBS.`);
        requestedPort = 0;
        server.listen(0);
      } else {
        console.error('TIMEFLOW could not start its local app and OBS server:', error);
        reject(error);
      }
    };
    server.on('error', onStartupError);
    server.once('listening', () => {
      server.off('error', onStartupError);
      server.on('error', error => console.error('TIMEFLOW local app and OBS server failed:', error));
      console.log(`TIMEFLOW local production server running at http://localhost:${server.address().port}`);
      resolve(server);
    });
    server.listen(requestedPort);
  });
}

async function createWindow() {
  const icoPath = path.join(__dirname, '..', 'src', 'assets', 'timeflow.ico');
  const pngPath = path.join(__dirname, '..', 'src', 'assets', 'timeflow-icon-dark.png');
  const appIcon = fs.existsSync(icoPath) ? icoPath : (fs.existsSync(pngPath) ? pngPath : undefined);

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1024,
    minHeight: 640,
    title: 'TIMEFLOW — Control The Flow Of Time',
    backgroundColor: '#0B1220',
    icon: appIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false
    }
  });

  // Handle window controls via IPC
  ipcMain.on('window-minimize', () => {
    if (mainWindow) mainWindow.minimize();
  });

  ipcMain.on('window-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.on('window-close', () => {
    if (mainWindow) mainWindow.close();
  });

  ipcMain.on('window-fullscreen', () => {
    if (mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  ipcMain.handle('get-local-ips', () => {
    const interfaces = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if ('IPv4' === iface.family && !iface.internal) {
          ips.push(iface.address);
        }
      }
    }
    return ips.length > 0 ? ips : ['127.0.0.1'];
  });

  // Auto-updater IPC handlers
  ipcMain.handle('get-app-version', () => {
    return app.getVersion();
  });

  ipcMain.handle('check-for-updates', async () => {
    if (!app.isPackaged) {
      const devPayload = {
        status: 'not-available',
        version: app.getVersion(),
        message: `TIMEFLOW v${app.getVersion()} (dev mode: up to date)`
      };
      sendUpdateStatus(devPayload);
      return { success: true, isDev: true, message: devPayload.message };
    }
    if (!autoUpdater) {
      return { success: false, message: 'Auto-updater not loaded' };
    }
    try {
      const result = await autoUpdater.checkForUpdates();
      return { success: true, updateInfo: result?.updateInfo };
    } catch (err) {
      const errMsg = err?.message || String(err);
      sendUpdateStatus({ status: 'error', error: errMsg, message: `Check failed: ${errMsg}` });
      return { success: false, error: errMsg };
    }
  });

  ipcMain.handle('download-update', async () => {
    if (!app.isPackaged) {
      sendUpdateStatus({ status: 'not-available', message: 'Update downloads are only active in packaged desktop build.' });
      return { success: false, message: 'Packaged app required.' };
    }
    if (!autoUpdater) return { success: false, message: 'Auto-updater not loaded' };
    try {
      await autoUpdater.downloadUpdate();
      return { success: true };
    } catch (err) {
      const errMsg = err?.message || String(err);
      sendUpdateStatus({ status: 'error', error: errMsg, message: `Download failed: ${errMsg}` });
      return { success: false, error: errMsg };
    }
  });

  ipcMain.handle('quit-and-install-update', () => {
    if (autoUpdater && app.isPackaged) {
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
      return { success: true };
    }
    return { success: false, message: 'Quit & install only works in packaged desktop build.' };
  });

  ipcMain.handle('set-update-feed-url', (_event, customUrl) => {
    if (!customUrl || typeof customUrl !== 'string') return { success: false, message: 'Invalid URL' };
    try {
      if (autoUpdater) {
        autoUpdater.setFeedURL({
          provider: 'generic',
          url: customUrl.trim()
        });
        return { success: true };
      }
      return { success: false, message: 'Auto-updater not loaded' };
    } catch (err) {
      return { success: false, error: err?.message || String(err) };
    }
  });

  ipcMain.handle('storage-get', () => {
    return readDurableStorage();
  });

  ipcMain.handle('storage-set', (_event, data) => {
    return writeDurableStorage(data);
  });

  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  try {
    if (isDev) {
      await mainWindow.loadURL('http://localhost:5173');
    } else {
      // Wait for the relay to listen before loading the controller. Every
      // output URL is derived from this same actual origin, even on port fallback.
      const distPath = path.join(__dirname, '..', 'dist');
      localServer = await startLocalHttpServer(distPath, SERVER_PORT);
      await mainWindow.loadURL(`http://localhost:${localServer.address().port}`);
    }
  } catch (error) {
    console.error('TIMEFLOW failed to launch the app and OBS browser sources:', error);
    dialog.showErrorBox('TIMEFLOW could not start',
      `The local app/OBS server could not open. ${error.message}\n${isDev ? 'Start npm run dev, then launch TIMEFLOW again.' : 'Close TIMEFLOW and try launching again.'}`);
    app.quit();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  if (app.isPackaged && autoUpdater) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(err => {
        console.warn('Initial background update check encountered:', err?.message || err);
      });
    }, 8000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
