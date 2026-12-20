import { useEffect, useRef, useState } from 'react';
import { DisplaySyncMessage, EventModel, MobileRemoteActionType, ActiveEventSession, ProgrammeItem } from '../../types';
import { remoteRequest, RemoteApiError } from '../../services/remoteApi';
import { formatSeconds } from '../../utils/timeFormatters';
import { LiveActionDialog, LiveDialogMode } from '../live/LiveActionDialog';
import { brandIcon } from '../../assets/branding';
import { reliablePulse } from '../../utils/reliablePulse';
import { UpcomingProgrammeEditor } from '../live/UpcomingProgrammeEditor';
import { MobileProgrammeManager } from './MobileProgrammeManager';
import { MobilePolicyDialog } from './MobilePolicyDialog';
import { ProgrammeExportModal } from '../programme/ProgrammeExportModal';
import { MobileLiveHostView } from './MobileLiveHostView';
import { TimerEngine } from '../../services/timerEngine';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';
import { EmergencyTimerModal } from '../live/EmergencyTimerModal';
import { XenderPhoneConnectCard } from './XenderPhoneConnectCard';

function liveExportEvent(state: DisplaySyncMessage): EventModel {
  const now = new Date().toISOString();
  return {
    id: state.eventId || 'live', name: state.eventTitle, date: state.eventDate || now.slice(0, 10),
    programmeVersionLabel: `LIVE REVISED ORDER · revision ${state.controlRevision || 0} · ${new Date(state.broadcastTimestamp || Date.now()).toLocaleString()}`,
    startTime: state.plannedStartTimestamp ? new Date(state.plannedStartTimestamp).toTimeString().slice(0, 5) : undefined,
    items: state.programmeTree ? structuredClone(state.programmeTree) : (state.programmeDetails || []).map(item => ({ id: item.id, name: item.name, personInCharge: item.personInCharge, type: item.type, plannedDuration: item.duration, isFlexible: item.isFlexible, warningThreshold: 0 })), createdAt: now, updatedAt: now
  };
}

interface RemoteSnapshot { state: DisplaySyncMessage | null; hostOnline: boolean; stateFresh: boolean; serverTime: number; client: { name: string; role: string; pending: boolean }; }
const storageKey = 'timeflow_phone_access_v2';
const proposalStorageKey = 'timeflow_phone_pending_programme_v1';
function newPhoneProgramme(): EventModel {
  const now = new Date();
  return { id: `phone-programme-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: '', date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, runMode: 'continuous', items: [], createdAt: now.toISOString(), updatedAt: now.toISOString() };
}
export function MobileRemoteControllerView({ onBackToStandalone }: { onBackToStandalone?: () => void } = {}) {
  const [token, setToken] = useState(() => sessionStorage.getItem(storageKey) || '');
  const [code] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('code') || '');
  const [snapshot, setSnapshot] = useState<RemoteSnapshot | null>(null); const [receivedAt, setReceivedAt] = useState(0);
  const [clock, setClock] = useState(Date.now()); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(''); const pendingRef = useRef('');
  const sending = useRef(false); const [timerOnly, setTimerOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<'timer' | 'controls' | 'live' | 'programmes'>('timer');
  const proposalRef = useRef(sessionStorage.getItem(proposalStorageKey) || '');
  const [proposalPending, setProposalPending] = useState(Boolean(proposalRef.current));
  const pendingResolve = useRef<(() => void) | null>(null); const pendingReject = useRef<((error: Error) => void) | null>(null);
  const [dialog, setDialog] = useState<{ mode: LiveDialogMode; state: DisplaySyncMessage } | null>(null);
  const [confirm, setConfirm] = useState<{ action: MobileRemoteActionType; state: DisplaySyncMessage } | null>(null);
  const [catalog, setCatalog] = useState<EventModel[]>([]);
  const [editingDraft, setEditingDraft] = useState<EventModel | null>(null);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [editingUpcoming, setEditingUpcoming] = useState<DisplaySyncMessage | null>(null);
  const [exportEvent, setExportEvent] = useState<EventModel | null>(null);
  const [policy, setPolicy] = useState<{ mode: 'shift' | 'rebalance'; state: DisplaySyncMessage } | null>(null);
  const [isLiveHost, setIsLiveHost] = useState(false);
  const [emergencyNextOpen, setEmergencyNextOpen] = useState(false);
  useEffect(() => { const interval = window.setInterval(() => setClock(Date.now()), 250); return () => window.clearInterval(interval); }, []);
  useEffect(() => {
    if (!token) return;
    let active = true, busy = false;
    const poll = async () => {
      if (busy) return; busy = true;
      try {
        const next = await remoteRequest<RemoteSnapshot>('/state', token);
        if (!active) return;
        setSnapshot(next); setReceivedAt(Date.now());
        if (pendingRef.current) {
          const result = await remoteRequest(`/result?id=${encodeURIComponent(pendingRef.current)}`, token);
          if (active && result.status !== 'pending') {
            pendingRef.current = ''; setPending(''); sending.current = false;
            if (result.status === 'applied') { setNotice(result.message || 'Laptop confirmed the change.'); pendingResolve.current?.(); }
            else { const message = result.error || 'Change was not confirmed. Check the timer before trying again.'; setError(message); pendingReject.current?.(new Error(message)); }
            pendingResolve.current = null; pendingReject.current = null;
          }
        }
        if (proposalRef.current) {
          try {
            const proposal = await remoteRequest(`/result?id=${encodeURIComponent(proposalRef.current)}`, token);
            if (active && proposal.status !== 'awaiting_approval' && proposal.status !== 'pending') {
              proposalRef.current = ''; sessionStorage.removeItem(proposalStorageKey); setProposalPending(false);
              if (proposal.status === 'applied') setNotice(proposal.message || 'Laptop approved and saved the programme.');
              else setError(proposal.error || 'Laptop did not accept the programme proposal.');
            }
          } catch (cause) {
            if (cause instanceof RemoteApiError && cause.status === 404) {
              proposalRef.current = ''; sessionStorage.removeItem(proposalStorageKey); setProposalPending(false);
              setError('The previous programme proposal is no longer on the laptop. Review and send it again.');
            } else throw cause;
          }
        }
      } catch (e) {
        if (!active) return;
        setError((e as Error).message);
        if (e instanceof RemoteApiError && e.status === 401) { pendingReject.current?.(new Error('Phone access expired or was revoked.')); pendingResolve.current = null; pendingReject.current = null; sessionStorage.removeItem(storageKey); sessionStorage.removeItem(proposalStorageKey); setToken(''); setSnapshot(null); pendingRef.current = ''; proposalRef.current = ''; setProposalPending(false); setPending(''); sending.current = false; }
      } finally { busy = false; }
    };
    void poll(); const stop = reliablePulse(() => void poll(), 500, 'phone receiver');
    return () => { active = false; stop(); };
  }, [token]);
  useEffect(() => {
    if (!token || snapshot?.client.role !== 'manager') return;
    let active = true;
    const refresh = async () => {
      try { const result = await remoteRequest<{ events: EventModel[] }>('/catalog', token); if (active) setCatalog(result.events); }
      catch (cause) { if (active) setError(`Programme catalog: ${(cause as Error).message}`); }
    };
    void refresh(); const interval = window.setInterval(() => void refresh(), 5000);
    return () => { active = false; window.clearInterval(interval); };
  }, [token, snapshot?.client.role, notice]);
  const connected = Boolean(snapshot?.hostOnline && snapshot.stateFresh && clock - receivedAt < 4000);
  const state = snapshot?.state;
  const canManage = connected && snapshot?.client.role === 'manager';
  const canControl = connected && (snapshot?.client.role === 'controller' || snapshot?.client.role === 'manager') && !!state?.sessionId && state.timerStatus !== 'COMPLETED';
  const send = async (action: MobileRemoteActionType, payload?: any, context = state) => {
    if ((action === 'SAVE_DRAFT' ? !canManage : !canControl || !context) || sending.current) throw new Error('Controls unavailable. Check your connection, permission and pending command.');
    sending.current = true; setError(''); setNotice('');
    try {
      const id = `phone-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const result = await remoteRequest('/command', token, { id, action, payload, sessionId: context?.sessionId, itemId: context?.currentItemId, revision: context?.controlRevision });
      if (result.status === 'failed') throw new Error(result.error);
      pendingRef.current = id; setPending(id);
      await new Promise<void>((resolve, reject) => { pendingResolve.current = resolve; pendingReject.current = reject; });
    } catch (e) { sending.current = false; setError((e as Error).message); throw e; }
  };
  const proposeProgramme = async (event: EventModel) => {
    if (!canManage || proposalRef.current) throw new Error('A programme proposal is already waiting for laptop approval, or manager access is unavailable.');
    setError(''); setNotice('');
    const id = `proposal-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const result = await remoteRequest('/command', token, { id, action: 'CREATE_PROGRAMME', payload: { event } });
    if (result.status !== 'awaiting_approval') throw new Error(result.error || 'Laptop did not queue the programme for approval.');
    proposalRef.current = id; sessionStorage.setItem(proposalStorageKey, id); setProposalPending(true);
    setNotice(`“${event.name}” sent. Waiting for the laptop operator to approve it in Phone Remote.`);
  };
  const run = (action: MobileRemoteActionType, payload?: any) => { void send(action, payload).catch(() => { /* send exposes the exact error in the UI */ }); };
  const showLandscapeTimer = () => {
    setTimerOnly(true);
    if (document.documentElement.requestFullscreen) void document.documentElement.requestFullscreen().then(() => {
      const orientation = window.screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
      return orientation?.lock?.('landscape');
    }).catch(cause => console.info('TIMEFLOW phone timer uses its rotated landscape layout:', cause));
  };
  const closeLandscapeTimer = () => {
    setTimerOnly(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(cause => console.error('TIMEFLOW phone timer could not exit fullscreen:', cause));
  };

  const handleTakeover = async () => {
    if (!state) return;
    try {
      if (token) {
        await remoteRequest('/command', token, {
          id: `takeover-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          action: 'CLAIM_TAKEOVER',
          payload: { reason: 'Host offline failover' },
          sessionId: state.sessionId,
          revision: state.controlRevision
        }).catch(() => { /* relay may be down */ });
      }
    } catch { }

    const liveItems: ProgrammeItem[] = (state.programmeTree && state.programmeTree.length > 0)
      ? structuredClone(state.programmeTree)
      : (state.programmeDetails && state.programmeDetails.length > 0)
        ? state.programmeDetails.map(d => ({
          id: d.id,
          name: d.name,
          type: d.type || 'segment',
          plannedDuration: d.duration,
          personInCharge: d.personInCharge,
          isFlexible: d.isFlexible,
          warningThreshold: 0
        }))
        : [{
          id: state.currentItemId || 'live-item',
          name: state.currentSegmentName || 'Live Activity',
          type: 'segment' as const,
          plannedDuration: state.plannedDurationSeconds || 300,
          isFlexible: false,
          warningThreshold: 0
        }];

    const activeIdx = Math.max(0, liveItems.findIndex(it => it.id === state.currentItemId));

    const takeoverSession: ActiveEventSession = {
      eventId: state.eventId || 'live-takeover',
      eventName: state.eventTitle || 'Recovered Event',
      eventDate: state.eventDate || new Date().toISOString().slice(0, 10),
      items: liveItems,
      activeItemIndex: activeIdx >= 0 ? activeIdx : 0,
      activeItemPath: [activeIdx >= 0 ? activeIdx : 0],
      itemElapsedSeconds: state.elapsedSeconds || 0,
      itemGraceGrantedSeconds: 0,
      itemGraceElapsedSeconds: 0,
      status: state.timerStatus || 'ACTIVE',
      isPaused: Boolean(state.isPaused),
      startedAtTimestamp: state.plannedStartTimestamp || Date.now(),
      totalEventElapsedSeconds: 0,
      lastTickTimestamp: Date.now(),
      runMode: state.runMode || 'continuous',
      soundMode: 'bell_only',
      bellTone: 'timeflow_hand_bell',
      voiceMode: 'tts',
      scheduleMode: state.scheduleMode || 'continue',
      sessionId: state.sessionId || `session-takeover-${Date.now()}`,
      overrideLogs: [],
      completedSegmentRecords: [],
      timeUpAnnounced: false,
      timeUpIncludedNext: false
    };

    TimerEngine.restoreSession(takeoverSession);
    setIsLiveHost(true);
  };

  if (isLiveHost) {
    return (
      <MobileLiveHostView
        onExit={() => setIsLiveHost(false)}
        onHandoffComplete={() => setIsLiveHost(false)}
      />
    );
  }

  if (!token) {
    return (
      <XenderPhoneConnectCard
        initialCode={code}
        onBack={onBackToStandalone}
        onPaired={(newToken) => {
          sessionStorage.setItem(storageKey, newToken);
          setToken(newToken);
          try {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          } catch {}
        }}
      />
    );
  }
  const grace = state?.timerStatus === 'GRACE'; const paused = !!state?.isPaused;
  const base = grace ? state?.graceRemainingSeconds || 0 : state?.remainingSeconds || 0;
  const elapsed = connected && !paused && !['UPCOMING', 'COMPLETED'].includes(state?.timerStatus || '') ? Math.max(0, Math.floor((clock - receivedAt + (snapshot!.serverTime - (state?.broadcastTimestamp || snapshot!.serverTime))) / 1000)) : 0;
  const seconds = state?.runMode === 'continuous' ? Math.max(0, base - elapsed) : base - elapsed;
  const holdElapsed = state?.timerStatus === 'TIME_UP' && state?.runMode === 'continuous'
    ? (state?.timeUpHoldElapsedSeconds || 0) + elapsed
    : (state?.timeUpHoldElapsedSeconds || 0);
  const derived = deriveTimerDisplayPhase({
    timerStatus: state?.timerStatus,
    runMode: state?.runMode,
    remainingSeconds: grace ? (state?.remainingSeconds || 0) : seconds,
    graceRemainingSeconds: grace ? Math.max(0, base - elapsed) : (state?.graceRemainingSeconds || 0),
    plannedDurationSeconds: state?.plannedDurationSeconds || 0,
    overtimeSeconds: !grace && seconds < 0 ? Math.abs(seconds) : (state?.overtimeSeconds || 0),
    timeUpHoldElapsedSeconds: holdElapsed,
    timeUpHoldTargetSeconds: state?.timeUpHoldTargetSeconds ?? 5,
    isPaused: paused,
    eventConcluded: state?.eventConcluded
  });
  const display = `${seconds < 0 ? '-' : ''}${formatSeconds(Math.abs(seconds))}`;
  if (timerOnly) return <main className="tf-phone-landscape-screen bg-[#070d1a] text-white"><div className="tf-phone-landscape-content">
    <div className="flex items-center justify-between gap-4"><span className="text-xs font-bold tracking-widest text-blue-300">TIMEFLOW · {connected ? 'LIVE' : 'CONNECTION LOST'}</span><button className="rounded-xl border border-slate-500 px-4 py-2 text-sm font-bold" onClick={closeLandscapeTimer}>Exit timer</button></div>
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center py-2">
      <p className="text-xs uppercase tracking-[.22em] text-blue-300">{state?.eventTitle || 'Waiting for programme'}</p>
      <h1 className="mt-1 mb-2 max-w-full truncate text-[clamp(1.2rem,3vw,2.5rem)] font-black">{derived.phase === 'END_OF_EVENT' ? 'END OF EVENT' : (state?.currentSegmentName || 'Connecting…')}</h1>
      <CrazeTimerDisplay derived={derived} variant="phone-landscape" />
      <p className="mt-2 text-xs text-slate-400">{paused ? 'PAUSED' : state?.timerStatus || 'STANDBY'} · Local time {new Date(clock).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
    </div>
    {state?.nextSegmentName && derived.phase !== 'END_OF_EVENT' && <p className="text-center text-xs text-slate-400">Next: {state.nextSegmentName}</p>}
  </div></main>;
  return <main className="min-h-screen bg-[#070d1a] text-white p-4 max-w-2xl mx-auto space-y-5 pb-28">
    <header className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><img src={brandIcon} alt="TIMEFLOW" className="h-9 w-9" /><strong>TIMEFLOW REMOTE</strong>{onBackToStandalone && <button type="button" onClick={onBackToStandalone} className="rounded-lg border border-slate-600 px-2.5 py-1 text-[11px] font-bold text-slate-200">← Phone App</button>}</div><span role="status" className={`rounded-full px-3 py-1 text-xs font-bold ${connected ? 'bg-emerald-900 text-emerald-200' : 'bg-red-950 text-red-300'}`}>{connected ? 'LIVE CONNECTED' : 'DISCONNECTED / STALE'}</span></header>
    <div className="flex justify-between items-center gap-3 text-xs text-slate-400"><span>{snapshot?.client.name} · {snapshot?.client.role === 'manager' ? 'Programme manager' : snapshot?.client.role === 'controller' ? 'Controller' : 'View only'}</span><button className="tf-button !bg-blue-700 !text-xs whitespace-nowrap" onClick={showLandscapeTimer}>Show timer ↗</button></div>
    <nav aria-label="Phone remote sections" className="sticky top-0 z-20 grid grid-cols-4 gap-1 rounded-2xl border border-slate-700 bg-[#0d172b] p-1 shadow-xl">{([{ id: 'timer', label: 'Timer' }, { id: 'controls', label: 'Controls' }, { id: 'live', label: 'Live order' }, { id: 'programmes', label: 'Programs' }] as const).map(tab => <button key={tab.id} aria-current={activeTab === tab.id ? 'page' : undefined} className={`rounded-xl px-1 py-3 text-xs font-bold ${activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-slate-300'}`} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>)}</nav>
    {!connected && (
      <div className="space-y-3">
        <p className="text-sm text-amber-200 border border-amber-500/30 rounded-xl p-3">
          Last confirmed time only. Laptop continues independently. Reconnecting automatically; controls are disabled.
        </p>
        {state && state.sessionId && (
          <div className="rounded-2xl border border-rose-500/50 bg-rose-950/40 p-4 space-y-3">
            <div className="flex items-center gap-2 text-rose-300 font-bold">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
              Host Disconnected — Emergency Failover
            </div>
            <p className="text-xs text-rose-200/90 leading-relaxed">
              If the laptop host crashed or went offline, you can take over live hosting on this phone immediately. The event and timer will resume seamlessly with zero loss.
            </p>
            <button
              className="tf-button w-full !bg-rose-600 hover:!bg-rose-500 !text-white !font-bold !py-3 flex items-center justify-center gap-2 shadow-lg"
              onClick={() => void handleTakeover()}
            >
              ⚡ Take Over as Live Host on Phone
            </button>
          </div>
        )}
      </div>
    )}
    {state?.clockAdjustmentWarning && <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-sm text-amber-200">{state.clockAdjustmentWarning}</p>}
    {snapshot?.client.pending && <p className="text-sm text-blue-200">Control requested. You can watch now; ask the laptop operator to approve your phone.</p>}
    {activeTab === 'timer' && <section className="rounded-3xl border border-slate-700 bg-[#0d172b] p-5 text-center space-y-4">
      <p className="text-xs uppercase tracking-widest text-blue-300">{state?.eventTitle || 'Waiting for programme'}</p>
      <h1 className="text-xl sm:text-2xl font-bold break-words">{derived.phase === 'END_OF_EVENT' ? 'END OF EVENT' : (state?.currentSegmentName || 'Connecting…')}</h1>
      <div className="py-3 flex justify-center">
        <CrazeTimerDisplay derived={derived} variant="phone-portrait" />
      </div>
      {canControl && (
        <div className="space-y-3 pt-2 text-left">
          {/* Primary Live Transport Directly Under Timer */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              className={`tf-button !py-3.5 !px-2 !text-xs font-black uppercase ${paused ? '!bg-emerald-700 !text-white' : '!bg-amber-700 !text-white'}`}
              disabled={!canControl || !!pending}
              onClick={() => run(paused ? 'RESUME' : 'PAUSE')}
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              className="tf-button !py-3.5 !px-2 !text-xs font-black uppercase !bg-slate-800 !border-slate-600 !text-slate-100"
              disabled={!canControl || !!pending}
              onClick={() => state && setConfirm({ action: 'RESTART_EVENT', state })}
            >
              Restart
            </button>
            <button
              type="button"
              className={`tf-button !py-3.5 !px-2 !text-xs font-black uppercase ${state?.runMode === 'approval' && state?.timerStatus === 'TIME_UP' ? '!bg-amber-500 !text-black' : '!bg-blue-600 !text-white'}`}
              disabled={!canControl || !!pending}
              onClick={() => {
                if (!state) return;
                if (state.isEmergencyMode && snapshot?.client.role === 'manager') setEmergencyNextOpen(true);
                else if (state.timerStatus === 'TIME_UP' && state.runMode === 'approval') run('NEXT_EVENT');
                else setConfirm({ action: 'NEXT_EVENT', state });
              }}
            >
              {state?.isEmergencyMode ? 'Next (Set)' : state?.runMode === 'approval' && state?.timerStatus === 'TIME_UP' ? 'Approve Next' : 'Next'}
            </button>
          </div>

          {/* Quick + / - Adjust Time Directly Under Timer */}
          <div className="grid grid-cols-6 gap-1.5">
            <button type="button" className="tf-button !py-2.5 !px-1 !text-[11px] !bg-red-950/50 !border-red-800/50 !text-red-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', -300)}>-5m</button>
            <button type="button" className="tf-button !py-2.5 !px-1 !text-[11px] !bg-red-950/50 !border-red-800/50 !text-red-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', -60)}>-1m</button>
            <button type="button" className="tf-button !py-2.5 !px-1 !text-[11px] !bg-red-950/50 !border-red-800/50 !text-red-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', -30)}>-30s</button>
            <button type="button" className="tf-button !py-2.5 !px-1 !text-[11px] !bg-blue-950/50 !border-blue-800/50 !text-blue-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', 30)}>+30s</button>
            <button type="button" className="tf-button !py-2.5 !px-1 !text-[11px] !bg-blue-950/50 !border-blue-800/50 !text-blue-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', 60)}>+1m</button>
            <button type="button" className="tf-button !py-2.5 !px-1 !text-[11px] !bg-blue-950/50 !border-blue-800/50 !text-blue-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', 300)}>+5m</button>
          </div>

          {/* Emergency Loop / Mode Controls Directly Under Timer */}
          {state?.isEmergencyMode ? (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-950/15 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!canControl || !!pending}
                  onClick={() => run('TOGGLE_EMERGENCY_LOOP', { enabled: !state.emergencyLoopEnabled, mode: state.emergencyLoopMode || 'approval' })}
                  className={`rounded-xl px-3 py-1.5 text-[11px] font-black uppercase ${state.emergencyLoopEnabled ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 border border-slate-600'}`}
                >
                  Loop: {state.emergencyLoopEnabled ? `ON (#${state.emergencyLoopTurnNumber || 1})` : 'OFF'}
                </button>
                {state.emergencyLoopEnabled && (
                  <div className="flex rounded-xl border border-slate-700 bg-[#070d1a] p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      disabled={!canControl || !!pending}
                      onClick={() => run('TOGGLE_EMERGENCY_LOOP', { enabled: true, mode: 'approval' })}
                      className={`px-2 py-1 rounded-lg ${state.emergencyLoopMode === 'approval' ? 'bg-amber-500 text-black' : 'text-slate-400'}`}
                    >
                      Approval
                    </button>
                    <button
                      type="button"
                      disabled={!canControl || !!pending}
                      onClick={() => run('TOGGLE_EMERGENCY_LOOP', { enabled: true, mode: 'continuous' })}
                      className={`px-2 py-1 rounded-lg ${state.emergencyLoopMode === 'continuous' ? 'bg-emerald-500 text-black' : 'text-slate-400'}`}
                    >
                      Continuous
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {state.emergencyLoopEnabled && (
                  <button
                    type="button"
                    disabled={!canControl || !!pending}
                    onClick={() => run('ADVANCE_EMERGENCY_LOOP')}
                    className="rounded-xl bg-amber-500 hover:bg-amber-400 px-3 py-2 text-[11px] font-black uppercase text-black"
                  >
                    End Turn &amp; Restart Loop
                  </button>
                )}
                <button
                  type="button"
                  disabled={!canControl || !!pending}
                  onClick={() => state && setConfirm({ action: 'COMPLETE_EVENT', state })}
                  className={`${state.emergencyLoopEnabled ? '' : 'col-span-2'} rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3 py-2 text-[11px] font-black uppercase text-white`}
                >
                  End Event
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className={`rounded-xl py-2 text-xs font-bold uppercase border ${state?.runMode === 'approval' ? 'bg-blue-600/25 border-blue-500 text-blue-200' : 'bg-slate-900 border-slate-700 text-slate-400'}`}
                disabled={!canControl || !!pending}
                onClick={() => run('SET_RUN_MODE', 'approval')}
              >
                Approval Mode
              </button>
              <button
                type="button"
                className={`rounded-xl py-2 text-xs font-bold uppercase border ${state?.runMode === 'continuous' ? 'bg-emerald-600/25 border-emerald-500 text-emerald-200' : 'bg-slate-900 border-slate-700 text-slate-400'}`}
                disabled={!canControl || !!pending}
                onClick={() => run('SET_RUN_MODE', 'continuous')}
              >
                Continuous Auto
              </button>
            </div>
          )}
        </div>
      )}
      <p className="text-xs uppercase tracking-widest text-slate-400">{paused ? 'Paused' : grace ? 'Extra time' : derived.phase === 'END_OF_EVENT' ? 'Event Concluded' : state?.timerStatus === 'TIME_UP' ? 'Time Up' : state?.timerStatus || 'Standby'} · {state?.runMode || '—'} · Local {new Date(clock).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
      {state?.nextSegmentName && derived.phase !== 'END_OF_EVENT' && <p className="text-sm text-slate-400">Next: <strong className="text-white">{state.nextSegmentName}</strong></p>}
    </section>}
    {notice && <p role="status" className="text-emerald-300 text-sm p-3 bg-emerald-950 rounded-xl">{notice}</p>}{error && <p role="alert" className="text-red-300 text-sm p-3 bg-red-950 rounded-xl">{error}</p>}{pending && <p role="status" className="text-blue-200 text-sm">Waiting for laptop confirmation… Do not repeat the action.</p>}
    {activeTab === 'controls' && (snapshot?.client.role === 'controller' || snapshot?.client.role === 'manager') && <section className="space-y-4"><div><h2 className="text-xl font-bold">Live controls</h2><p className="text-sm text-slate-400">{state?.currentSegmentName || 'No active activity'} · {display} remaining</p></div>
      <div className="grid grid-cols-2 gap-3"><button className="tf-button !py-5 !bg-amber-800" disabled={!canControl || !!pending} onClick={() => run(paused ? 'RESUME' : 'PAUSE')}>{paused ? 'Resume' : 'Pause'}</button><button className="tf-button !py-5 !bg-blue-600" disabled={!canControl || !!pending} onClick={() => { if (!state) return; if (state.isEmergencyMode && snapshot?.client.role === 'manager') setEmergencyNextOpen(true); else if (state.timerStatus === 'TIME_UP' && state.runMode === 'approval') run('NEXT_EVENT'); else setConfirm({ action: 'NEXT_EVENT', state }); }}>{state?.isEmergencyMode ? 'Next (Set time)' : state?.runMode === 'approval' && state.timerStatus === 'TIME_UP' ? 'Approve next activity' : 'Next activity'}</button></div>

      {/* Quick Time Adjust (+ / -) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase tracking-wider">
          <span>Adjust Time (+ / −)</span>
          <span className="text-[10px] text-slate-500 font-normal">Removes or adds live duration</span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          <button className="tf-button !py-3 !px-1 !text-xs !bg-red-950/50 hover:!bg-red-900/60 !border-red-800/50 !text-red-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', -10 * 60)}>-10m</button>
          <button className="tf-button !py-3 !px-1 !text-xs !bg-red-950/50 hover:!bg-red-900/60 !border-red-800/50 !text-red-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', -5 * 60)}>-5m</button>
          <button className="tf-button !py-3 !px-1 !text-xs !bg-red-950/50 hover:!bg-red-900/60 !border-red-800/50 !text-red-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', -1 * 60)}>-1m</button>
          <button className="tf-button !py-3 !px-1 !text-xs !bg-blue-950/50 hover:!bg-blue-900/60 !border-blue-800/50 !text-blue-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', 1 * 60)}>+1m</button>
          <button className="tf-button !py-3 !px-1 !text-xs !bg-blue-950/50 hover:!bg-blue-900/60 !border-blue-800/50 !text-blue-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', 5 * 60)}>+5m</button>
          <button className="tf-button !py-3 !px-1 !text-xs !bg-blue-950/50 hover:!bg-blue-900/60 !border-blue-800/50 !text-blue-300 font-mono font-bold" disabled={!canControl || !!pending} onClick={() => run('ADD_TIME', 10 * 60)}>+10m</button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">{([{ mode: 'remaining', label: 'Set remaining time' }, { mode: 'extra', label: 'Custom extra time' }, { mode: 'insert', label: 'Insert activity' }, { mode: 'join', label: 'Start from activity' }] as const).map(item => <button key={item.mode} className="tf-button" disabled={!canControl || !!pending} onClick={() => state && setDialog({ mode: item.mode, state: JSON.parse(JSON.stringify(state)) })}>{item.label}</button>)}<button className="tf-button" disabled={!canControl || !!pending} onClick={() => run('SET_RUN_MODE', state?.runMode === 'approval' ? 'continuous' : 'approval')}>Switch to {state?.runMode === 'approval' ? 'Continuous' : 'Approval'}</button></div>
      <details><summary className="text-xs text-slate-400 cursor-pointer">Restart, skip or emergency stop</summary><div className="flex gap-2 mt-3">{(['RESTART_EVENT', 'SKIP_EVENT', 'STOP'] as const).map(action => <button key={action} className="tf-button !text-red-300" disabled={!canControl || !!pending} onClick={() => state && setConfirm({ action, state })}>{action.replace('_EVENT', '').toLowerCase()}</button>)}</div></details>
    </section>}
    {activeTab === 'live' && canManage && <section className="space-y-4 rounded-2xl border border-violet-500/40 bg-violet-950/10 p-4"><h2 className="text-xl font-bold">Live running order</h2><p className="text-sm text-slate-300">Edit future activities while the timer runs. The current and completed activities stay locked.</p>
      <div className="grid grid-cols-2 gap-2"><button className="tf-button" disabled={!canControl || !!pending} onClick={() => state && setEditingUpcoming(structuredClone(state))}>Edit live upcoming</button><button className="tf-button" disabled={!state?.programmeDetails?.length} onClick={() => state && setExportEvent(liveExportEvent(state))}>Live PDF / image</button><button className="tf-button" disabled={!canControl || !!pending} onClick={() => state && setPolicy({ mode: 'shift', state: structuredClone(state) })}>Shift target</button><button className="tf-button" disabled={!canControl || !!pending} onClick={() => state && setPolicy({ mode: 'rebalance', state: structuredClone(state) })}>Rebalance</button><button className="tf-button" disabled={!canControl || !!pending} onClick={() => run('SET_SCHEDULE_MODE', 'continue')}>Continue unchanged</button></div>
    </section>}
    {activeTab === 'live' && !canManage && <p className="rounded-2xl border border-slate-700 p-4 text-sm text-slate-300">Programme-manager approval on the laptop is needed to change the live order.</p>}
    {activeTab === 'programmes' && <section className="space-y-4"><div><h2 className="text-xl font-bold">Saved programmes</h2><p className="text-sm text-slate-400">Create an order on this phone and send it to the laptop for approval.</p></div>{proposalPending && <p role="status" className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3 text-sm text-amber-200">A new program is waiting for laptop approval. You can keep monitoring the timer while the operator reviews it.</p>}{canManage && <button className="tf-button w-full !bg-blue-600 !py-4" disabled={proposalPending} onClick={() => { setCreatingDraft(true); setEditingDraft(newPhoneProgramme()); }}>+ Create new program</button>}{!canManage && <p className="rounded-xl border border-amber-500/40 p-3 text-sm text-amber-200">Ask the laptop operator for programme-manager access to create or edit programs.</p>}{!catalog.length && <p className="text-sm text-slate-400">No saved programmes received from the laptop yet.</p>}{catalog.map(event => <article key={event.id} className="rounded-2xl border border-slate-700 bg-[#0d172b] p-4 space-y-3"><div><h3 className="font-bold">{event.name}</h3><p className="text-xs text-slate-400">{event.date} · {event.items.length} activities</p></div><div className="flex flex-wrap gap-2"><button className="tf-button" disabled={!canManage} onClick={() => { setCreatingDraft(false); setEditingDraft(event); }}>Edit order</button><button className="tf-button" onClick={() => setExportEvent(event)}>PDF / image</button></div></article>)}</section>}
    {(activeTab === 'timer' || activeTab === 'live') && state?.programme && <details className="rounded-2xl border border-slate-700 p-4" open={activeTab === 'live'}><summary className="cursor-pointer text-sm text-blue-200">Programme running order</summary><ol className="mt-3 space-y-2">{state.programme.map(item => <li key={item.id} className={`flex justify-between gap-3 text-sm ${item.id === state.currentItemId ? 'text-white font-bold' : 'text-slate-400'}`}><span>{item.id === state.currentItemId ? '● ' : ''}{item.name}{item.personInCharge && <small className="block font-normal">{item.personInCharge}</small>}</span><span className="font-mono">{formatSeconds(item.duration)}</span></li>)}</ol></details>}
    {dialog && <LiveActionDialog mode={dialog.mode} state={dialog.state} onApply={(action, payload) => send(action, payload, dialog.state)} onClose={() => setDialog(null)} />}
    {editingUpcoming && <UpcomingProgrammeEditor state={editingUpcoming} onApply={change => send('EDIT_UPCOMING', change, editingUpcoming)} onClose={() => setEditingUpcoming(null)} />}
    <EmergencyTimerModal
      mode="next"
      isOpen={emergencyNextOpen}
      onClose={() => setEmergencyNextOpen(false)}
      onStartNext={(payload) => void send('START_EMERGENCY_NEXT', payload).catch(() => { })}
    />
    {editingDraft && <MobileProgrammeManager source={editingDraft} isNew={creatingDraft} onSave={(event, expectedUpdatedAt) => creatingDraft ? proposeProgramme(event) : send('SAVE_DRAFT', { event, expectedUpdatedAt }, undefined)} onClose={() => { setEditingDraft(null); setCreatingDraft(false); }} />}
    {policy && <MobilePolicyDialog mode={policy.mode} state={policy.state} onApply={(action, payload) => send(action, payload, policy.state)} onClose={() => setPolicy(null)} />}
    {exportEvent && <ProgrammeExportModal event={exportEvent} onClose={() => setExportEvent(null)} />}
    {confirm && <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-4"><div role="dialog" aria-modal="true" aria-label="Confirm remote action" className="max-w-sm rounded-2xl bg-[#15223c] p-6 space-y-4"><h2 className="font-bold">Confirm {confirm.action.replace(/_/g, ' ').toLowerCase()}</h2><p className="text-sm text-slate-300">This changes the live activity “{confirm.state.currentSegmentName}”.</p><div className="flex gap-3"><button className="tf-button" onClick={() => setConfirm(null)}>Cancel</button><button className="tf-button !bg-red-800" disabled={!!pending} onClick={() => { const item = confirm; setConfirm(null); void send(item.action, undefined, item.state).catch(() => { /* error shown above */ }); }}>Confirm action</button></div></div></div>}
  </main>;
}
