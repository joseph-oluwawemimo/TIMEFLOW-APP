import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { createRuntime } from '../verifyRuntime.mjs';
const require = createRequire(import.meta.url);
const { createRemoteRelay } = require('../electron/remoteRelay.cjs');
const r = createRuntime();
const timer = r.start([{ id: 'A', name: 'Sermon', type: 'segment', plannedDuration: 1200, isFlexible: false }, { id: 'B', name: 'Hymn', type: 'segment', plannedDuration: 60, isFlexible: false }], 'approval');
let clock = 1_000_000, latest = r.broadcasts.at(-1);
const relay = createRemoteRelay({ getState: () => latest, now: () => clock });
const server = http.createServer((req, res) => relay(req, res));
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/__timeflow/remote`;
const request = async (route, token, body, expected = 200, extraHeaders = {}) => {
  const response = await fetch(base + route, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extraHeaders }, body: body === undefined ? undefined : JSON.stringify(body) });
  const result = await response.json(); assert.equal(response.status, expected, `${route}: ${JSON.stringify(result)}`); return result;
};
try {
  await request('/host/info', undefined, undefined, 401);
  await request('/host/register', undefined, { instanceId: 'host-laptop-test' }, 403, { Origin: 'http://malicious.example' });
  const host = (await request('/host/register', undefined, { instanceId: 'host-laptop-test' })).token;
  await request('/host/register', undefined, { instanceId: 'competing-host-tab' }, 409);
  await request('/host/config', host, { enabled: true });
  let info = await request('/host/info', host); assert.match(info.code, /^\d{6}$/);
  await request('/pair', undefined, { code: 'wrong', name: 'Stranger' }, 403);
  const viewer = (await request('/pair', undefined, { code: info.code, name: 'Minister Viewer' })).token;
  const a = await request('/pair', undefined, { code: info.code, name: 'Pastor A', requestControl: true });
  const b = await request('/pair', undefined, { code: info.code, name: 'Pastor B', requestControl: true });
  const manager = await request('/pair', undefined, { code: info.code, name: 'Event manager' });
  const draft = { id: 'draft', name: 'Sunday Service', date: '2026-10-19', items: [{ id: 'hymn', name: 'Hymn', type: 'segment', plannedDuration: 300, isFlexible: true }], createdAt: 'old', updatedAt: 'v1' };
  r.setStoredEvents([draft]);
  await request('/host/catalog', host, { events: [draft] });
  await request('/catalog', viewer, undefined, 403);
  await request('/catalog', manager.token, undefined, 403);
  await request('/host/client', host, { id: manager.id, action: 'manager' });
  assert.equal((await request('/catalog', manager.token)).events[0].id, 'draft');
  assert.equal((await request('/state', a.token)).client.role, 'viewer');
  const command = id => ({ id, action: 'ADD_TIME', payload: 300, sessionId: latest.sessionId, itemId: latest.currentItemId, revision: latest.controlRevision });
  await request('/command', viewer, command('viewer-cannot-change'), 403);
  await request('/command', a.token, command('pending-cannot-change'), 403);
  await request('/host/client', host, { id: a.id, action: 'approve' });
  await request('/host/client', host, { id: b.id, action: 'approve' });
  await request('/catalog', a.token, undefined, 403);
  await request('/command', a.token, { id: 'controller-draft-denied', action: 'SAVE_DRAFT', payload: { event: draft, expectedUpdatedAt: 'v1' } }, 403);
  const proposed = { ...draft, id: 'phone-created-programme', name: 'Phone Created Service', updatedAt: 'phone-v1' };
  await request('/command', a.token, { id: 'controller-create-denied', action: 'CREATE_PROGRAMME', payload: { event: proposed } }, 403);
  await request('/command', manager.token, { id: 'malformed-create-null', action: 'CREATE_PROGRAMME', payload: { event: { ...proposed, items: [null] } } }, 400);
  await request('/command', manager.token, { id: 'malformed-create-child', action: 'CREATE_PROGRAMME', payload: { event: { ...proposed, items: [{ ...proposed.items[0], children: 'bad' }] } } }, 400);
  const rejectedProposal = await request('/command', manager.token, { id: 'proposal-reject-001', action: 'CREATE_PROGRAMME', payload: { event: proposed } }, 202);
  assert.equal(rejectedProposal.status, 'awaiting_approval');
  const waitingPoll = await request('/host/poll', host, { results: [] });
  assert.equal(waitingPoll.commands.length, 0, 'Unapproved phone programme must never be saved');
  assert.equal(waitingPoll.pendingProposals, 1, 'Laptop must be notified of the waiting phone proposal');
  assert.equal((await request('/host/info', host)).proposals[0].event.name, proposed.name);
  await request('/host/proposal', host, { id: rejectedProposal.id, action: 'reject' });
  assert.equal((await request('/result?id=' + rejectedProposal.id, manager.token)).status, 'failed');
  assert.equal(r.getStoredEvents().length, 1, 'Rejected proposal must leave laptop programmes unchanged');
  const approvedProposal = await request('/command', manager.token, { id: 'proposal-approve-001', action: 'CREATE_PROGRAMME', payload: { event: proposed } }, 202);
  await request('/host/proposal', host, { id: approvedProposal.id, action: 'approve' });
  let createPoll = await request('/host/poll', host, { results: [] });
  assert.equal(createPoll.commands[0].action, 'CREATE_PROGRAMME');
  const createMessage = r.RemoteServer.executeHostCommand(createPoll.commands[0]);
  await request('/host/poll', host, { results: [{ id: approvedProposal.id, ok: true, message: createMessage }] });
  assert.equal((await request('/result?id=' + approvedProposal.id, manager.token)).status, 'applied');
  assert.equal(r.getStoredEvents().find(event => event.id === proposed.id)?.name, proposed.name);
  assert.equal((await request('/host/info', host)).proposalResults[0].status, 'applied', 'Laptop must display final save confirmation');
  const duplicateProposal = await request('/command', manager.token, { id: 'proposal-duplicate-001', action: 'CREATE_PROGRAMME', payload: { event: proposed } }, 202);
  await request('/host/proposal', host, { id: duplicateProposal.id, action: 'approve' });
  const duplicatePoll = await request('/host/poll', host, { results: [] });
  assert.throws(() => r.RemoteServer.executeHostCommand(duplicatePoll.commands[0]), /already exists/);
  await request('/host/poll', host, { results: [{ id: duplicateProposal.id, ok: false, error: 'A programme with this ID already exists on the laptop.' }] });
  assert.equal((await request('/host/info', host)).proposalResults[0].status, 'failed', 'Laptop must display a failed save after approval');
  const changedDraft = { ...draft, name: 'Revised Sunday Service' };
  const runningSnapshot = latest; latest = null; // A manager can prepare the saved programme before the live timer starts.
  await request('/command', manager.token, { id: 'manager-draft-save', action: 'SAVE_DRAFT', payload: { event: changedDraft, expectedUpdatedAt: 'v1' } }, 202);
  let draftPoll = await request('/host/poll', host, { results: [] });
  assert.equal(draftPoll.commands.length, 1);
  const draftMessage = r.RemoteServer.executeHostCommand(draftPoll.commands[0]);
  await request('/host/poll', host, { results: [{ id: draftPoll.commands[0].id, ok: true, message: draftMessage }] });
  assert.equal((await request('/result?id=manager-draft-save', manager.token)).status, 'applied');
  assert.equal(r.getStoredEvents()[0].name, 'Revised Sunday Service');
  await request('/command', manager.token, { id: 'manager-stale-save', action: 'SAVE_DRAFT', payload: { event: changedDraft, expectedUpdatedAt: 'v1' } }, 202);
  draftPoll = await request('/host/poll', host, { results: [] });
  assert.throws(() => r.RemoteServer.executeHostCommand(draftPoll.commands[0]), /changed/);
  await request('/host/poll', host, { results: [{ id: draftPoll.commands[0].id, ok: false, error: 'Saved programme changed on laptop.' }] });
  assert.equal((await request('/result?id=manager-stale-save', manager.token)).status, 'failed');
  latest = runningSnapshot;
  const first = command('command-pastor-A'); const second = command('command-pastor-B');
  await request('/command', a.token, first, 202);
  await request('/command', a.token, first, 200); // Retry is the same intent, not another +5.
  await request('/command', b.token, second, 202);
  let poll = await request('/host/poll', host, { results: [] }); assert.equal(poll.commands.length, 1);
  const result = { id: poll.commands[0].id, ok: true, message: r.RemoteServer.executeHostCommand(poll.commands[0]) };
  latest = r.broadcasts.at(-1);
  poll = await request('/host/poll', host, { results: [result] }); assert.equal(poll.commands.length, 1);
  let rejected; try { r.RemoteServer.executeHostCommand(poll.commands[0]); } catch (error) { rejected = error.message; }
  assert.match(rejected, /controls changed/);
  await request('/host/poll', host, { results: [{ id: poll.commands[0].id, ok: false, error: rejected }] });
  assert.equal(timer.getRemainingSeconds(), 1500, 'Two concurrent pastors must not add +10 by accident');
  assert.equal((await request('/result?id=' + first.id, a.token)).status, 'applied');
  assert.equal((await request('/result?id=' + second.id, b.token)).status, 'failed');
  await request('/command', a.token, first); assert.equal((await request('/host/poll', host, { results: [] })).commands.length, 0);
  assert.equal((await request('/state', viewer)).state.remainingSeconds, 1500, 'View-only sees the new timer');
  await request('/command', a.token, { ...command('wrong-session-command'), sessionId: 'old-event' }, 409);
  await request('/command', a.token, command('cross-origin-command'), 403, { Origin: 'http://evil.example' });
  await request('/command', a.token, { ...command('unsupported-command'), action: 'RUN_SHELL' }, 400);
  await request('/command', a.token, command('revoked-pending-command'), 202);
  await request('/host/client', host, { id: a.id, action: 'revoke' });
  await request('/state', a.token, undefined, 401); assert.equal((await request('/host/poll', host, { results: [] })).commands.length, 0);
  const late = command('command-expiration'); await request('/command', b.token, late, 202);
  clock += 6000;
  assert.equal((await request('/state', viewer)).hostOnline, false);
  assert.equal((await request('/result?id=' + late.id, b.token)).status, 'failed');
  await request('/command', b.token, command('offline-command'), 409);
  assert.equal((await request('/host/poll', host, { results: [] })).commands.length, 0, 'Expired commands never replay on reconnect');
  latest = { ...latest, broadcastTimestamp: clock };
  assert.equal((await request('/state', viewer)).hostOnline, true);
  await request('/host/client', host, { id: b.id, action: 'view' });
  await request('/command', b.token, command('demoted-command'), 403);
  clock += 15 * 60000;
  await request('/pair', undefined, { code: info.code, name: 'Expired' }, 403);
  latest = null;
  await request('/host/poll', host, { results: [] });
  const expiringProposal = await request('/command', manager.token, { id: 'proposal-expire-001', action: 'CREATE_PROGRAMME', payload: { event: { ...proposed, id: 'expiring-proposal' } } }, 202);
  clock += 8 * 3600000 + 1;
  const expiredInfo = await request('/host/info', host);
  assert.equal(expiredInfo.proposals.length, 0, 'Expired phone proposal must be removed from laptop approval queue');
  assert.equal(expiredInfo.proposalResults.find(result => result.id === expiringProposal.id)?.status, 'failed');

  // Test display node pairing and state feed
  latest = { ...latest, broadcastTimestamp: clock };
  await request('/host/poll', host, { results: [] });
  await request('/host/config', host, { enabled: true });
  info = await request('/host/info', host);
  const displayNode = await request('/pair', undefined, { code: info.code, name: 'Production Laptop 2 (Display Node)', requestDisplay: true });
  assert.equal(displayNode.role, 'display');
  const displayState = await request('/state', displayNode.token);
  assert.ok(displayState, 'Display node receives live state');

  // Pair fresh manager phone for live handoff & history test (old token expired after 8h test)
  const activeManager = await request('/pair', undefined, { code: info.code, name: 'Active Manager Phone' });
  await request('/host/client', host, { id: activeManager.id, action: 'manager' });

  // Test history publication from laptop host and retrieval on phone planner
  const sampleHistory = [{ id: 'hist-1', eventId: 'e-1', eventName: 'Sunday Service', plannedTotalDuration: 3600, actualTotalDuration: 3650, difference: 50, segmentRecords: [] }];
  await request('/host/history', host, { history: sampleHistory });
  const fetchedHistory = await request('/history', activeManager.token);
  assert.equal(fetchedHistory.history[0].eventName, 'Sunday Service');

  // Test live handoff from phone to laptop host
  const phoneLiveSession = {
    sessionId: 'phone-live-101',
    eventId: 'ev-phone-1',
    eventName: 'Morning Assembly',
    eventDate: '2026-11-12',
    items: [{ id: 'p1', name: 'Opening Prayer', type: 'segment', plannedDuration: 300, isFlexible: false }],
    activeItemIndex: 0,
    itemElapsedSeconds: 120,
    status: 'ACTIVE',
    isPaused: false,
    runMode: 'continuous',
    scheduleMode: 'continue',
    controlRevision: 1
  };
  const rejectedHandoff = await request('/command', activeManager.token, { id: 'handoff-reject-001', action: 'PROPOSE_HANDOFF', payload: { liveSession: phoneLiveSession } }, 202);
  assert.equal(rejectedHandoff.status, 'awaiting_approval');
  assert.equal((await request('/host/info', host)).handoffs[0].session.eventName, 'Morning Assembly');
  await request('/host/handoff', host, { id: rejectedHandoff.id, action: 'reject', reason: 'Wait 5 mins' });
  assert.equal((await request('/result?id=' + rejectedHandoff.id, activeManager.token)).status, 'failed');

  const approvedHandoff = await request('/command', activeManager.token, { id: 'handoff-approve-001', action: 'PROPOSE_HANDOFF', payload: { liveSession: phoneLiveSession } }, 202);
  await request('/host/handoff', host, { id: approvedHandoff.id, action: 'approve' });
  let handoffPoll = await request('/host/poll', host, { results: [] });
  assert.equal(handoffPoll.commands[0].action, 'PROPOSE_HANDOFF');
  const handoffMsg = r.RemoteServer.executeHostCommand(handoffPoll.commands[0]);
  assert.match(handoffMsg, /accepted live handoff/);
  await request('/host/poll', host, { results: [{ id: approvedHandoff.id, ok: true, message: handoffMsg }] });
  assert.equal((await request('/result?id=' + approvedHandoff.id, activeManager.token)).status, 'applied');
  assert.equal(timer.getSession().sessionId, 'phone-live-101');
  assert.equal(timer.getSession().itemElapsedSeconds, 120);

  // Test offline takeover
  clock += 6000;
  const takeover = await request('/command', activeManager.token, { id: 'takeover-001', action: 'CLAIM_TAKEOVER' }, 200);
  assert.equal(takeover.status, 'applied');

  await request('/host/config', host, { enabled: false });
  await request('/state', viewer, undefined, 401);
  assert.equal(timer.getCurrentItem().id, 'p1');
  console.log('✓ Actual HTTP phone relay + real timer: proposal approve/reject, manager catalog/draft permissions and stale rejection, pairing, view-only denial, two-phone concurrency, acknowledgements, session binding, origin denial, expiry and revocation passed.');
  console.log('✓ Live handoff, display node subscription, host history sync, and offline takeover passed.');
} finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); timer.dispose(); }
