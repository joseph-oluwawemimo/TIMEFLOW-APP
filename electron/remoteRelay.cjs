// Shared by Vite and packaged Electron. No cloud service or external account.
const { randomBytes, randomInt } = require('node:crypto');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
let PACKAGE_VERSION = '1.6.0';
try {
  PACKAGE_VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version || '1.6.0';
} catch { }
const PREFIX = '/__timeflow/remote';
const permittedActions = new Set(['PAUSE', 'RESUME', 'NEXT_EVENT', 'SKIP_EVENT', 'RESTART_EVENT', 'STOP', 'SET_RUN_MODE', 'ADD_TIME', 'SET_REMAINING', 'INSERT_ACTIVITY', 'JOIN_ACTIVITY', 'EDIT_UPCOMING', 'APPLY_REBALANCE', 'SHIFT_TARGET', 'SET_SCHEDULE_MODE', 'SAVE_DRAFT', 'CREATE_PROGRAMME', 'PROPOSE_HANDOFF', 'CLAIM_TAKEOVER', 'START_EMERGENCY_NEXT', 'DISMISS_END_HOLD', 'TOGGLE_EMERGENCY_LOOP', 'ADVANCE_EMERGENCY_LOOP', 'COMPLETE_EVENT']);
const managerActions = new Set(['EDIT_UPCOMING', 'APPLY_REBALANCE', 'SHIFT_TARGET', 'SET_SCHEDULE_MODE', 'SAVE_DRAFT', 'CREATE_PROGRAMME', 'PROPOSE_HANDOFF', 'CLAIM_TAKEOVER', 'START_EMERGENCY_NEXT']);
function validateLiveHandoff(session, fail) {
  if (!session || typeof session !== 'object' || typeof session.sessionId !== 'string' || !session.sessionId || typeof session.eventName !== 'string' || !session.eventName.trim() || !Array.isArray(session.items) || !session.items.length) {
    fail(400, 'Live handoff requires an active session with valid activities.');
  }
  if (!Number.isInteger(session.activeItemIndex) || session.activeItemIndex < 0 || session.activeItemIndex >= session.items.length) {
    fail(400, 'Live handoff contains an invalid active activity index.');
  }
  if (!Number.isInteger(session.itemElapsedSeconds) || session.itemElapsedSeconds < 0) {
    fail(400, 'Live handoff contains invalid elapsed seconds.');
  }
}
function validateProgrammeProposal(event, fail) {
  if (!event || typeof event !== 'object' || typeof event.id !== 'string' || !event.id || typeof event.name !== 'string' || !event.name.trim() || event.name.length > 160 || !Array.isArray(event.items) || !event.items.length || event.items.length > 200) fail(400, 'Proposed programme needs a valid ID, title and 1–200 activities.');
  let count = 0;
  const inspect = (items, depth) => {
    if (depth > 8) fail(400, 'Proposed programme has more than eight nested levels.');
    for (const item of items) {
      count++;
      if (count > 500) fail(400, 'Proposed programme exceeds 500 activities.');
      if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' || !item.name.trim() || !Number.isInteger(item.plannedDuration) || item.plannedDuration < 1 || item.plannedDuration > 86400) fail(400, 'Proposed programme contains a malformed activity.');
      if (item.children !== undefined && !Array.isArray(item.children)) fail(400, `Activity “${item.name}” has invalid children.`);
      if (item.children?.length) inspect(item.children, depth + 1);
    }
  };
  inspect(event.items, 0);
}

function createRemoteRelay({ getState, now = Date.now } = {}) {
  let hostToken = '', hostId = '', lastHostSeen = 0, enabled = false, code = '', codeExpiresAt = 0, catalog = [], historyCatalog = [];
  const clients = new Map(), commands = new Map(), attempts = new Map();
  const token = () => randomBytes(24).toString('hex');
  const state = () => { const value = getState?.(); return typeof value === 'string' ? value ? JSON.parse(value) : null : value || null; };
  const loopback = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  const auth = req => String(req.headers.authorization || '').replace(/^Bearer /, '');
  const fail = (status, message) => { const e = new Error(message); e.status = status; throw e; };
  const hostAuth = req => {
    if (!loopback(req)) fail(403, 'Host administration is only available on the laptop.');
    if (!hostToken || auth(req) !== hostToken) fail(401, 'Laptop host authentication required.');
  };
  const clientAuth = req => {
    const client = clients.get(auth(req));
    if (!enabled || !client || client.expiresAt < now()) fail(401, 'Phone access expired or was revoked. Pair again on the laptop.');
    client.lastSeen = now(); return client;
  };
  const publicClient = client => ({ id: client.id, name: client.name, role: client.role, pending: client.pending, lastSeen: client.lastSeen });
  const finish = (res, status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
  const readBody = req => new Promise((resolve, reject) => {
    let body = '', count = 0;
    req.on('data', chunk => { count += chunk.length; if (count <= 262144) body += chunk; });
    req.on('end', () => {
      try { if (count > 262144) fail(413, 'Remote request exceeded 256 KB.'); resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(e.status ? e : Object.assign(new Error('Invalid remote request JSON.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
  const status = () => {
    const current = state();
    const stateFresh = !current || current.isPaused || ['PAUSED', 'UPCOMING', 'HOLD', 'OVERRIDDEN', 'COMPLETED'].includes(current.timerStatus) || now() - (current.broadcastTimestamp || 0) < 5000;
    return { hostOnline: Boolean(hostToken && now() - lastHostSeen < 5000), stateFresh: Boolean(stateFresh), state: current, serverTime: now() };
  };
  const expireCommands = () => {
    for (const command of commands.values()) if (command.status === 'pending' && now() - command.createdAt > 5000) {
      command.status = 'failed'; command.error = 'Command expired before laptop confirmation. Check the current timer before trying again.';
    }
    while (commands.size > 500) {
      const old = [...commands].find(([, command]) => command.status !== 'pending');
      if (!old) break; commands.delete(old[0]);
    }
    for (const [key, client] of clients) if (client.expiresAt < now()) {
      clients.delete(key);
      for (const command of commands.values()) if (command.clientId === client.id && (command.status === 'awaiting_approval' || command.status === 'pending')) { command.status = 'failed'; command.error = 'Phone access expired before laptop confirmation.'; }
    }
    for (const [key, attempt] of attempts) if (now() - attempt.since > 300000) attempts.delete(key);
  };
  const handler = (req, res, next = () => finish(res, 404, { error: 'Not found' })) => {
    const pathname = req.url.split('?')[0];
    if (!pathname.startsWith(PREFIX + '/')) { next(); return; }
    res.removeHeader('Access-Control-Allow-Origin');
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    void (async () => {
      try {
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) fail(403, 'Cross-origin remote commands are not allowed.');
        if (!['GET', 'POST'].includes(req.method)) fail(405, 'Remote API accepts GET or POST.');
        if (req.method === 'POST' && !String(req.headers['content-type']).startsWith('application/json')) fail(415, 'Remote API requires application/json.');
        expireCommands();
        const body = req.method === 'POST' ? await readBody(req) : {};
        const route = pathname.slice(PREFIX.length);
        if (route === '/version' && req.method === 'GET') {
          return finish(res, 200, {
            appVersion: PACKAGE_VERSION,
            githubRepo: 'joseph-oluwawemimo/TIMEFLOW-APP',
            releasesUrl: 'https://github.com/joseph-oluwawemimo/TIMEFLOW-APP/releases/latest'
          });
        }
        if (route === '/host/register' && req.method === 'POST') {
          if (!loopback(req) || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(`http://${req.headers.host}`).hostname)) fail(403, 'Open the controller using localhost on the laptop.');
          if (typeof body.instanceId !== 'string' || body.instanceId.length < 8 || body.instanceId.length > 100) fail(400, 'A valid laptop instance ID is required.');
          if (hostToken && hostId !== body.instanceId && now() - lastHostSeen < 5000) fail(409, 'Another laptop tab is the active remote host. Use that tab or close it first.');
          if (hostId !== body.instanceId) {
            hostToken = token(); hostId = body.instanceId; catalog = [];
            for (const command of commands.values()) if (command.status === 'pending' || command.status === 'awaiting_approval') { command.status = 'failed'; command.error = 'Laptop host changed. Command was not replayed.'; }
          }
          lastHostSeen = now(); return finish(res, 200, { token: hostToken });
        }
        if (route.startsWith('/host/')) {
          hostAuth(req);
          if (route === '/host/poll' && req.method === 'POST') {
            lastHostSeen = now();
            if (Array.isArray(body.results)) for (const result of body.results.slice(0, 32)) {
              const command = commands.get(result.id);
              if (command?.status === 'pending' && command.delivered) {
                command.status = result.ok ? 'applied' : 'failed'; command.message = String(result.message || '').slice(0, 250); command.error = result.ok ? undefined : String(result.error || 'Laptop rejected the command.').slice(0, 250);
              }
            }
            const pending = [...commands.values()].filter(command => command.status === 'pending' && !command.delivered && now() - command.createdAt < 5000);
            const deliver = pending.slice(0, 1); // One at a time. Host checks its latest revision before execution.
            deliver.forEach(command => { command.delivered = true; });
            return finish(res, 200, { commands: deliver, pendingProposals: [...commands.values()].filter(command => command.status === 'awaiting_approval').length, ...status() });
          }
          if (route === '/host/info' && req.method === 'GET') {
            const port = req.socket.localPort;
            const addresses = Object.values(os.networkInterfaces()).flat().filter(iface => iface && (iface.family === 'IPv4' || iface.family === 4) && !iface.internal).map(iface => `http://${iface.address}:${port}/?remote=1`);
            const proposals = [...commands.values()].filter(command => command.status === 'awaiting_approval' && command.action === 'CREATE_PROGRAMME').map(command => ({ id: command.id, clientName: command.clientName, event: command.payload?.event, createdAt: command.createdAt }));
            const proposalResults = [...commands.values()].filter(command => command.action === 'CREATE_PROGRAMME' && (command.status === 'applied' || command.status === 'failed')).slice(-10).reverse().map(command => ({ id: command.id, clientName: command.clientName, programmeName: command.payload?.event?.name || 'Untitled programme', status: command.status, decision: command.decision, message: command.message, error: command.error }));
            const handoffs = [...commands.values()].filter(command => command.status === 'awaiting_approval' && command.action === 'PROPOSE_HANDOFF').map(command => ({ id: command.id, clientName: command.clientName, session: command.payload?.liveSession, createdAt: command.createdAt }));
            const handoffResults = [...commands.values()].filter(command => command.action === 'PROPOSE_HANDOFF' && (command.status === 'applied' || command.status === 'failed')).slice(-10).reverse().map(command => ({ id: command.id, clientName: command.clientName, sessionName: command.payload?.liveSession?.eventName || 'Live event', status: command.status, decision: command.decision, message: command.message, error: command.error }));
            return finish(res, 200, { enabled, code: now() < codeExpiresAt ? code : '', codeExpiresAt, addresses, clients: [...clients.values()].map(publicClient), proposals, proposalResults, handoffs, handoffResults, history: historyCatalog, ...status() });
          }
          if (route === '/host/proposal' && req.method === 'POST') {
            const command = commands.get(body.id);
            if (!command || command.action !== 'CREATE_PROGRAMME' || command.status !== 'awaiting_approval') fail(404, 'Programme proposal is no longer waiting for approval.');
            if (body.action === 'approve') { command.status = 'pending'; command.decision = 'approved'; command.createdAt = now(); command.delivered = false; }
            else if (body.action === 'reject') { command.status = 'failed'; command.decision = 'rejected'; command.error = 'Laptop operator declined this programme proposal.'; }
            else fail(400, 'Choose approve or reject for the programme proposal.');
            return finish(res, 200, { status: command.status });
          }
          if (route === '/host/handoff' && req.method === 'POST') {
            const command = commands.get(body.id);
            if (!command || command.action !== 'PROPOSE_HANDOFF' || command.status !== 'awaiting_approval') fail(404, 'Handoff proposal is no longer waiting for approval.');
            if (body.action === 'approve') { command.status = 'pending'; command.decision = 'approved'; command.createdAt = now(); command.delivered = false; }
            else if (body.action === 'reject') { command.status = 'failed'; command.decision = 'rejected'; command.error = String(body.reason || 'Laptop operator declined live event handoff.').slice(0, 250); }
            else fail(400, 'Choose approve or reject for the live handoff.');
            return finish(res, 200, { status: command.status });
          }
          if (route === '/host/catalog' && req.method === 'POST') {
            if (!Array.isArray(body.events) || body.events.length > 100) fail(400, 'Programme catalog is invalid or too large.');
            catalog = body.events;
            return finish(res, 200, { count: catalog.length });
          }
          if (route === '/host/history' && req.method === 'POST') {
            if (!Array.isArray(body.history)) fail(400, 'History payload must be an array.');
            historyCatalog = body.history.slice(0, 50);
            return finish(res, 200, { count: historyCatalog.length });
          }
          if (route === '/host/config' && req.method === 'POST') {
            if (typeof body.enabled !== 'boolean') fail(400, 'Specify whether phone access is enabled.');
            enabled = body.enabled;
            if (enabled) { code = String(randomInt(100000, 1000000)); codeExpiresAt = now() + 15 * 60000; }
            else {
              code = ''; codeExpiresAt = 0; clients.clear();
              for (const command of commands.values()) if (command.status === 'pending' || command.status === 'awaiting_approval') { command.status = 'failed'; command.error = 'Phone access was disabled.'; }
            }
            return finish(res, 200, { enabled });
          }
          if (route === '/host/client' && req.method === 'POST') {
            const entry = [...clients].find(([, client]) => client.id === body.id);
            if (!entry) fail(404, 'This phone is no longer paired.');
            const [key, client] = entry;
            if (body.action === 'approve') { client.role = 'controller'; client.pending = false; }
            else if (body.action === 'manager') { client.role = 'manager'; client.pending = false; }
            else if (body.action === 'display') { client.role = 'display'; client.pending = false; }
            else if (body.action === 'view') { client.role = 'viewer'; client.pending = false; }
            else if (body.action === 'revoke') clients.delete(key);
            else fail(400, 'Unknown phone access action.');
            for (const command of commands.values()) if (command.clientId === client.id && (command.status === 'pending' || command.status === 'awaiting_approval')) { command.status = 'failed'; command.error = 'Phone permissions changed. Command cancelled.'; }
            return finish(res, 200, { ok: true });
          }
          fail(404, 'Unknown host operation.');
        }
        if (route === '/pair' && req.method === 'POST') {
          if (!enabled || now() >= codeExpiresAt) fail(403, 'Pairing is disabled or the code expired. Ask the laptop operator for a new code.');
          const ip = req.socket.remoteAddress;
          const attempt = attempts.get(ip) || { count: 0, since: now() };
          attempt.count++; attempts.set(ip, attempt);
          if (attempt.count > 12) fail(429, 'Too many pairing attempts. Wait five minutes.');
          if (String(body.code) !== code) fail(403, 'Incorrect pairing code.');
          if (clients.size >= 30) fail(429, 'Thirty phones are already paired. Ask the laptop operator to remove unused phones.');
          const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
          if (!name) fail(400, 'Enter a name for this phone.');
          const accessToken = token(); const client = { id: token().slice(0, 12), name, role: body.requestDisplay ? 'display' : 'viewer', pending: body.requestControl === true, lastSeen: now(), expiresAt: now() + 8 * 3600000 };
          clients.set(accessToken, client); return finish(res, 200, { token: accessToken, ...publicClient(client) });
        }
        const client = clientAuth(req);
        if (route === '/state' && req.method === 'GET') return finish(res, 200, { ...status(), client: publicClient(client) });
        if (route === '/history' && req.method === 'GET') return finish(res, 200, { history: historyCatalog });
        if (route === '/catalog' && req.method === 'GET') {
          if (client.role !== 'manager') fail(403, 'Programme-manager approval is required.');
          if (!status().hostOnline) fail(409, 'Laptop host is offline. Saved programmes cannot be loaded.');
          return finish(res, 200, { events: catalog });
        }
        if (route === '/command' && req.method === 'POST') {
          if (client.role !== 'controller' && client.role !== 'manager') fail(403, 'View-only phone. Ask the laptop operator to approve control.');
          if (!permittedActions.has(body.action)) fail(400, 'Unsupported phone command.');
          if (managerActions.has(body.action) && client.role !== 'manager') fail(403, 'Programme-manager approval is required for this action.');
          if (typeof body.id !== 'string' || !/^[a-zA-Z0-9:-]{8,100}$/.test(body.id)) fail(400, 'A valid unique command ID is required.');
          const existing = commands.get(body.id);
          if (existing) {
            if (existing.clientId !== client.id) fail(409, 'Command ID already belongs to another phone.');
            return finish(res, 200, existing);
          }
          if (body.action === 'CLAIM_TAKEOVER') {
            if (status().hostOnline) fail(409, 'Laptop host is currently online. Cannot take over an active host.');
            const takeoverCommand = { id: body.id, action: body.action, payload: body.payload, clientId: client.id, clientName: client.name, createdAt: now(), status: 'applied', message: 'Takeover acknowledged. Device is active host.' };
            commands.set(takeoverCommand.id, takeoverCommand);
            return finish(res, 200, takeoverCommand);
          }
          if (!status().hostOnline || !status().stateFresh) fail(409, 'Laptop timer is offline or stale. Command was not sent.');
          const current = state();
          if (body.action !== 'SAVE_DRAFT' && body.action !== 'CREATE_PROGRAMME' && body.action !== 'PROPOSE_HANDOFF' && body.action !== 'START_EMERGENCY_NEXT' && body.action !== 'DISMISS_END_HOLD') {
            if (!current?.sessionId || current.timerStatus === 'COMPLETED') fail(409, 'There is no running programme to control.');
            if (body.sessionId !== current.sessionId || body.itemId !== current.currentItemId || body.revision !== current.controlRevision) fail(409, 'The activity or controls changed. Check the refreshed timer and try again.');
          }
          if (body.action === 'START_EMERGENCY_NEXT' || body.action === 'DISMISS_END_HOLD') {
            if (!current?.sessionId || body.sessionId !== current.sessionId) fail(409, 'The emergency session changed. Refresh before trying again.');
          }
          if ([...commands.values()].some(command => command.clientId === client.id && command.status === 'pending')) fail(409, 'Wait for confirmation of the previous command.');
          if ([...commands.values()].filter(command => command.status === 'pending').length >= 30) fail(429, 'Remote command queue is full.');
          if (body.action === 'CREATE_PROGRAMME') validateProgrammeProposal(body.payload?.event, fail);
          if (body.action === 'PROPOSE_HANDOFF') validateLiveHandoff(body.payload?.liveSession, fail);
          const command = { id: body.id, action: body.action, payload: body.payload, sessionId: body.sessionId, itemId: body.itemId, revision: body.revision, clientId: client.id, clientName: client.name, createdAt: now(), status: (body.action === 'CREATE_PROGRAMME' || body.action === 'PROPOSE_HANDOFF') ? 'awaiting_approval' : 'pending', delivered: false };
          commands.set(command.id, command); return finish(res, 202, command);
        }
        if (route === '/result' && req.method === 'GET') {
          const id = new URL(req.url, 'http://local').searchParams.get('id'); const command = commands.get(id);
          if (!command || command.clientId !== client.id) fail(404, 'Command result not found. Do not retry blindly; check the timer.');
          return finish(res, 200, command);
        }
        fail(404, 'Unknown remote operation.');
      } catch (error) {
        if (!error.status || error.status >= 500) console.error('TIMEFLOW remote relay failed:', req.method, pathname, error);
        finish(res, error.status || 500, { error: error.message || 'Remote relay failed.' });
      }
    })();
  };
  return handler;
}
module.exports = { createRemoteRelay };
