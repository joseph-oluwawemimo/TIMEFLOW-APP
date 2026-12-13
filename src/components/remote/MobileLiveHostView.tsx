import { useState, useEffect } from 'react';
import { ActiveEventSession, EventModel, UpcomingProgrammeChange } from '../../types';
import { TimerEngine } from '../../services/timerEngine';
import { formatSeconds } from '../../utils/timeFormatters';
import { ProgrammeExportModal } from '../programme/ProgrammeExportModal';
import { UpcomingProgrammeEditor } from '../live/UpcomingProgrammeEditor';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';
import { EmergencyTimerModal } from '../live/EmergencyTimerModal';

interface MobileLiveHostViewProps {
  onHandoffComplete?: (laptopAddress: string, token: string) => void;
  onExit?: () => void;
}

const LAST_LAPTOP_ADDR_KEY = 'timeflow_last_laptop_address';
const LAST_LAPTOP_CODE_KEY = 'timeflow_last_laptop_code';

export function MobileLiveHostView({ onHandoffComplete, onExit }: MobileLiveHostViewProps) {
  const [session, setSession] = useState<ActiveEventSession | null>(() => TimerEngine.getSession());
  const [clock, setClock] = useState(Date.now());
  const [isHandoffModalOpen, setIsHandoffModalOpen] = useState(false);
  const [isUpcomingEditorOpen, setIsUpcomingEditorOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [showEmergencyNext, setShowEmergencyNext] = useState(false);
  const [laptopAddress, setLaptopAddress] = useState(() => localStorage.getItem(LAST_LAPTOP_ADDR_KEY) || '');
  const [pairingCode, setPairingCode] = useState(() => localStorage.getItem(LAST_LAPTOP_CODE_KEY) || '');
  const [handoffStatus, setHandoffStatus] = useState<'idle' | 'pairing' | 'sending' | 'waiting' | 'failed' | 'applied'>('idle');
  const [handoffMessage, setHandoffMessage] = useState('');
  const [handoffError, setHandoffError] = useState('');

  useEffect(() => {
    const unsub = TimerEngine.subscribe(s => setSession(s ? { ...s } : null));
    const interval = window.setInterval(() => setClock(Date.now()), 250);
    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, []);

  if (!session) {
    return (
      <main className="min-h-screen bg-[#070e1c] p-6 text-white flex flex-col items-center justify-center space-y-4">
        <h2 className="text-2xl font-bold">No Live Event Active on Phone</h2>
        <p className="text-sm text-slate-400">The session has ended or was cleared.</p>
        <button className="tf-button !bg-blue-600" onClick={onExit}>
          Return to Planner
        </button>
      </main>
    );
  }

  const currentItem = TimerEngine.getCurrentItem();
  const nextItem = TimerEngine.getNextItem();
  const planned = currentItem ? currentItem.plannedDuration : 0;
  const elapsed = session.itemElapsedSeconds;
  const rawRemaining = planned - elapsed;
  const remaining = Math.max(0, rawRemaining);
  const isOvertime = elapsed > planned;
  const overtimeSeconds = isOvertime ? elapsed - planned : 0;
  const graceRemaining = Math.max(0, session.itemGraceGrantedSeconds - session.itemGraceElapsedSeconds);
  const isFinalHold = Boolean(session.isFinalHold || session.status === 'COMPLETED');

  const derived = deriveTimerDisplayPhase({
    timerStatus: session.status,
    runMode: session.runMode,
    remainingSeconds: rawRemaining,
    graceRemainingSeconds: graceRemaining,
    plannedDurationSeconds: planned,
    overtimeSeconds,
    timeUpHoldElapsedSeconds: session.timeUpHoldElapsedSeconds || 0,
    timeUpHoldTargetSeconds: session.timeUpHoldTargetSeconds ?? 5,
    isPaused: session.isPaused,
    eventConcluded: isFinalHold
  });

  const initiateHandoff = async () => {
    if (!laptopAddress.trim()) { setHandoffError('Enter the laptop network address.'); return; }
    if (!pairingCode.trim()) { setHandoffError('Enter the 6-digit pairing code shown on the laptop.'); return; }
    setHandoffError('');
    setHandoffStatus('pairing');
    setHandoffMessage('Connecting to laptop...');

    let cleanAddr = laptopAddress.trim();
    if (!cleanAddr.startsWith('http://') && !cleanAddr.startsWith('https://')) {
      cleanAddr = `http://${cleanAddr}`;
    }
    cleanAddr = cleanAddr.split('?')[0].replace(/\/+$/, '');

    try {
      localStorage.setItem(LAST_LAPTOP_ADDR_KEY, cleanAddr);
      localStorage.setItem(LAST_LAPTOP_CODE_KEY, pairingCode.trim());

      // 1. Pair with laptop
      const pairRes = await fetch(`${cleanAddr}/__timeflow/remote/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: pairingCode.trim(), name: 'Manager Phone (Live Host)', requestControl: true })
      });
      if (!pairRes.ok) {
        const errJson = await pairRes.json().catch(() => ({}));
        throw new Error(errJson.error || `Pairing failed with status ${pairRes.status}`);
      }
      const pairData = await pairRes.json();
      const token = pairData.token;

      // 2. Propose Live Handoff
      setHandoffStatus('sending');
      setHandoffMessage('Transferring live session to laptop...');

      TimerEngine.synchronizeNow();
      const currentLiveSession = TimerEngine.getSession();
      const handoffId = `handoff-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const handoffRes = await fetch(`${cleanAddr}/__timeflow/remote/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          id: handoffId,
          action: 'PROPOSE_HANDOFF',
          payload: { liveSession: currentLiveSession }
        })
      });

      if (!handoffRes.ok) {
        const errJson = await handoffRes.json().catch(() => ({}));
        throw new Error(errJson.error || `Handoff request rejected (HTTP ${handoffRes.status})`);
      }

      setHandoffStatus('waiting');
      setHandoffMessage('Waiting for laptop operator to accept live handoff in Phone Remote...');

      // 3. Poll for handoff decision
      const pollStart = Date.now();
      const pollInterval = window.setInterval(async () => {
        try {
          if (Date.now() - pollStart > 120000) {
            window.clearInterval(pollInterval);
            setHandoffStatus('failed');
            setHandoffError('Handoff timed out. The phone remains the active live host.');
            return;
          }
          const res = await fetch(`${cleanAddr}/__timeflow/remote/result?id=${encodeURIComponent(handoffId)}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.status === 'applied') {
              window.clearInterval(pollInterval);
              setHandoffStatus('applied');
              setHandoffMessage('Laptop accepted live host! Stepping down local timer...');
              // Stop local ticker and hand off
              TimerEngine.dispose();
              setTimeout(() => {
                onHandoffComplete?.(cleanAddr, token);
              }, 1200);
            } else if (data.status === 'failed') {
              window.clearInterval(pollInterval);
              setHandoffStatus('failed');
              setHandoffError(data.error || 'The laptop operator declined live handoff. The phone remains host.');
            }
          }
        } catch (e) {
          // network retry
        }
      }, 1000);

    } catch (err) {
      setHandoffStatus('failed');
      setHandoffError((err as Error).message);
    }
  };

  const currentEventModel: EventModel = {
    id: session.eventId,
    name: session.eventName,
    date: session.eventDate,
    runMode: session.runMode,
    items: session.items,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  return (
    <main className="min-h-screen bg-[#060D1A] text-white flex flex-col justify-between p-4 max-w-lg mx-auto select-none">
      {/* Top Bar: Authority Badge & Navigation */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <span className="text-xs font-black uppercase tracking-wider text-emerald-400 bg-emerald-950/50 px-2.5 py-1 rounded-full border border-emerald-500/30">
            Phone Live Host
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs px-2 py-0.5 rounded font-bold uppercase ${session.runMode === 'continuous' ? 'bg-blue-900/60 text-blue-300' : 'bg-amber-900/60 text-amber-300'}`}>
            {session.runMode}
          </span>
          <button
            onClick={() => setIsHandoffModalOpen(true)}
            className="tf-button !py-1 !px-2.5 !text-xs !bg-indigo-600 font-bold"
          >
            Hand off to Laptop
          </button>
        </div>
      </div>

      {/* Main Timer Display (Craze Bold Font) */}
      <div className="my-auto text-center space-y-3 py-6">
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
          {session.eventName}
        </p>
        <h1 className="text-2xl sm:text-3xl font-black text-white leading-tight">
          {isFinalHold ? 'END OF EVENT' : (currentItem?.name || 'Active Item')}
        </h1>
        {!isFinalHold && currentItem?.personInCharge && (
          <p className="text-sm text-blue-300 font-semibold">
            {currentItem.personInCharge}
          </p>
        )}

        <div className="py-3 flex justify-center">
          <CrazeTimerDisplay derived={derived} variant="phone-portrait" />
        </div>

        <p className="text-xs font-bold tracking-widest uppercase text-slate-400">
          {isFinalHold ? 'EVENT CONCLUDED' : session.isPaused ? 'PAUSED' : isOvertime ? 'OVERTIME' : 'REMAINING'} · {new Date(clock).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </p>

        {/* Next Item Preview */}
        {!isFinalHold && nextItem && (
          <div className="rounded-2xl border border-slate-800 bg-[#0c1524] p-3 text-left">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Next Activity</span>
            <div className="flex justify-between items-center mt-0.5">
              <span className="text-sm font-bold text-slate-200">{nextItem.name}</span>
              <span className="font-mono text-xs text-slate-400">{formatSeconds(nextItem.plannedDuration)}</span>
            </div>
          </div>
        )}
      </div>

      {isFinalHold ? (
        <div className="space-y-3 pt-3 border-t border-slate-800">
          <button
            onClick={() => {
              TimerEngine.dismissEndHold();
              onExit?.();
            }}
            className="tf-button w-full !py-4 !text-base font-black !bg-blue-600 text-white"
          >
            Finish & View Reports
          </button>
        </div>
      ) : (
        /* Primary Action Controls */
        <div className="space-y-3 pt-3 border-t border-slate-800">
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => session.isPaused ? TimerEngine.resumeTimer() : TimerEngine.pauseTimer()}
              className={`tf-button !py-3.5 !text-base font-black ${session.isPaused ? '!bg-emerald-600 text-white' : '!bg-amber-600 text-white'}`}
            >
              {session.isPaused ? '▶ Resume' : '⏸ Pause'}
            </button>
            {session.isEmergencyMode ? (
              <button
                onClick={() => setShowEmergencyNext(true)}
                className="tf-button !py-3.5 !text-sm font-black !bg-amber-500 !text-black"
              >
                ⚡ Next (Set Time)
              </button>
            ) : (
              <button
                onClick={() => TimerEngine.nextSegment()}
                className="tf-button !py-3.5 !text-base font-black !bg-blue-600 text-white"
              >
                Next Activity ⏭
              </button>
            )}
          </div>
          {session.isEmergencyMode && (
            <button
              onClick={() => TimerEngine.completeEvent()}
              className="tf-button w-full !py-2.5 !text-xs font-black !bg-emerald-700 text-white"
            >
              Finish & End Emergency Event
            </button>
          )}

          {/* Remove and Add Time Buttons */}
          <div className="grid grid-cols-4 gap-2">
            <button
              onClick={() => TimerEngine.extendCurrentTime(-60)}
              className="tf-button !py-2 !text-xs !bg-slate-800 font-bold !text-rose-400 hover:!text-rose-300"
              title="Remove 1 minute"
            >
              −1 Min
            </button>
            <button
              onClick={() => TimerEngine.extendCurrentTime(60)}
              className="tf-button !py-2 !text-xs !bg-slate-800 font-bold !text-blue-300 hover:!text-blue-200"
              title="Add 1 minute"
            >
              +1 Min
            </button>
            <button
              onClick={() => TimerEngine.extendCurrentTime(-300)}
              className="tf-button !py-2 !text-xs !bg-slate-800 font-bold !text-rose-400 hover:!text-rose-300"
              title="Remove 5 minutes"
            >
              −5 Min
            </button>
            <button
              onClick={() => TimerEngine.extendCurrentTime(300)}
              className="tf-button !py-2 !text-xs !bg-slate-800 font-bold !text-blue-300 hover:!text-blue-200"
              title="Add 5 minutes"
            >
              +5 Min
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => TimerEngine.restartCurrentSegment()}
              className="tf-button !py-2 !text-xs !bg-slate-800 font-bold"
            >
              Restart
            </button>
            <button
              onClick={() => TimerEngine.skipCurrentSegment()}
              className="tf-button !py-2 !text-xs !bg-slate-800 font-bold !text-amber-300"
            >
              Skip
            </button>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              onClick={() => setIsUpcomingEditorOpen(true)}
              className="tf-button flex-1 !text-xs !bg-slate-800"
            >
              Edit Order
            </button>
            <button
              onClick={() => TimerEngine.setRunMode(session.runMode === 'continuous' ? 'approval' : 'continuous')}
              className="tf-button flex-1 !text-xs !bg-slate-800"
            >
              Mode: {session.runMode}
            </button>
            <button
              onClick={() => setIsExportModalOpen(true)}
              className="tf-button flex-1 !text-xs !bg-slate-800"
            >
              PDF / Share
            </button>
            <button
              onClick={() => {
                if (window.confirm('Emergency stop this live programme?')) {
                  TimerEngine.emergencyStop();
                  onExit?.();
                }
              }}
              className="tf-button !text-xs !bg-red-950 !text-red-300"
            >
              Stop
            </button>
          </div>
        </div>
      )}

      {/* Handoff Modal */}
      {isHandoffModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-md rounded-3xl border border-indigo-500/40 bg-[#0d1627] p-6 text-white space-y-4 shadow-2xl">
            <header>
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Live Authority Transfer</p>
              <h2 className="text-xl font-black mt-1">Transfer Live Host to Laptop</h2>
              <p className="text-xs text-slate-300 mt-1">
                Hand off <strong>“{session.eventName}”</strong> at activity <strong>“{currentItem?.name}”</strong> ({formatSeconds(remaining)} left) to the projection laptop without any timer jump.
              </p>
            </header>

            {handoffError && (
              <div role="alert" className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
                {handoffError}
              </div>
            )}

            {handoffMessage && (
              <div role="status" className={`rounded-xl border p-3 text-xs ${handoffStatus === 'applied' ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' : 'border-indigo-500/40 bg-indigo-950/30 text-indigo-200'}`}>
                {handoffStatus === 'waiting' && <span className="inline-block animate-pulse mr-2">⏳</span>}
                {handoffMessage}
              </div>
            )}

            {handoffStatus !== 'applied' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    Laptop Network Address
                  </label>
                  <input
                    type="text"
                    placeholder="http://192.168.1.50:5173"
                    value={laptopAddress}
                    onChange={e => setLaptopAddress(e.target.value)}
                    disabled={handoffStatus === 'waiting' || handoffStatus === 'sending'}
                    className="tf-input mt-1 w-full"
                  />
                  <p className="text-[11px] text-slate-400 mt-0.5">Found in TIMEFLOW &gt; Phone Remote on the laptop.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    Pairing Code
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="6-digit code"
                    value={pairingCode}
                    onChange={e => setPairingCode(e.target.value)}
                    disabled={handoffStatus === 'waiting' || handoffStatus === 'sending'}
                    className="tf-input mt-1 w-full font-mono text-center text-xl tracking-widest"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={initiateHandoff}
                    disabled={handoffStatus === 'waiting' || handoffStatus === 'sending'}
                    className="tf-button flex-1 !bg-indigo-600 font-bold"
                  >
                    {handoffStatus === 'waiting' ? 'Waiting for Approval...' : 'Transfer to Laptop'}
                  </button>
                  <button
                    onClick={() => setIsHandoffModalOpen(false)}
                    className="tf-button !text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Upcoming Activities Editor */}
      {isUpcomingEditorOpen && (
        <UpcomingProgrammeEditor
          state={{
            currentItemId: currentItem?.id,
            controlRevision: session.controlRevision || 0,
            timerStatus: session.status,
            remainingSeconds: remaining,
            graceRemainingSeconds: Math.max(0, session.itemGraceGrantedSeconds - session.itemGraceElapsedSeconds),
            targetEndTimestamp: session.targetEndTimestamp,
            programme: TimerEngine.getFlattenedItems().map(item => ({
              id: item.id,
              name: item.name,
              duration: item.plannedDuration,
              personInCharge: item.personInCharge
            })),
            programmeDetails: TimerEngine.getFlattenedItems().map(item => ({
              id: item.id,
              name: item.name,
              duration: item.plannedDuration,
              personInCharge: item.personInCharge,
              isFlexible: item.isFlexible,
              parentIds: item.parentIds,
              type: item.type
            }))
          }}
          onApply={(change: UpcomingProgrammeChange) => {
            TimerEngine.editUpcomingProgramme(change);
            setIsUpcomingEditorOpen(false);
          }}
          onClose={() => setIsUpcomingEditorOpen(false)}
        />
      )}

      {/* PDF / Share Export Modal */}
      {isExportModalOpen && (
        <ProgrammeExportModal
          event={currentEventModel}
          onClose={() => setIsExportModalOpen(false)}
        />
      )}

      <EmergencyTimerModal
        mode="next"
        isOpen={showEmergencyNext}
        onClose={() => setShowEmergencyNext(false)}
        queuedItems={session.emergencyQueuedItems || []}
        onStartNext={(payload) => TimerEngine.startNextEmergencyActivity(payload)}
      />
    </main>
  );
}
