import React, { useState, useEffect } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  FastForward,
  Clock,
  Tv,
  ShieldAlert,
  Sparkles,
  Sliders,
  Volume2,
  CheckCircle2,
  Zap,
  BookmarkPlus,
  Flag,
  Lock,
  Plus,
  Edit3,
  Trash2,
  GripVertical,
  Repeat,
  Check
} from 'lucide-react';
import { TimerEngine } from '../../services/timerEngine';
import { ActiveEventSession, ScheduleMode, EventModel } from '../../types';
import { formatSeconds, formatDurationHuman } from '../../utils/timeFormatters';
import { parseDurationInput, durationInput } from '../../utils/timeInput';
import { useHotkeys } from '../../hooks/useHotkeys';
import { DisplaySync } from '../../services/displaySync';
import { RecoveryAdvisorModal } from './RecoveryAdvisorModal';
import { RingingTonePicker } from '../common/RingingTonePicker';
import { LiveProgrammeTools } from './LiveProgrammeTools';
import { UpcomingProgrammeEditor } from './UpcomingProgrammeEditor';
import { SchedulePolicyDialog } from './SchedulePolicyDialog';
import { StorageService } from '../../services/storage';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';
import { EmergencyTimerModal } from './EmergencyTimerModal';
import { InstantEmergencyView } from './InstantEmergencyView';

interface LiveControlRoomProps {
  onCompleteEvent: () => void;
  onDiscardEvent: () => void;
  onOpenSettings: () => void;
}

export const LiveControlRoom: React.FC<LiveControlRoomProps> = ({
  onCompleteEvent,
  onDiscardEvent,
  onOpenSettings
}) => {
  const [session, setSession] = useState<ActiveEventSession | null>(TimerEngine.getSession());
  const [showAdminDrawer, setShowAdminDrawer] = useState<boolean>(false);
  const [showRecoveryModal, setShowRecoveryModal] = useState<boolean>(false);
  const [showUpcomingEditor, setShowUpcomingEditor] = useState(false);
  const [policyDialog, setPolicyDialog] = useState<'shift' | 'rebalance' | null>(null);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [customGraceMinutes, setCustomGraceMinutes] = useState<string>('5');
  const [showCustomGraceInput, setShowCustomGraceInput] = useState<boolean>(false);
  const [showEmergencyNextModal, setShowEmergencyNextModal] = useState<boolean>(false);
  const [savedAsProgramme, setSavedAsProgramme] = useState<boolean>(false);
  const [quickAddTitle, setQuickAddTitle] = useState<string>('');
  const [quickAddDuration, setQuickAddDuration] = useState<string>('10:00');
  const [quickAddAnchor, setQuickAddAnchor] = useState<string>('');
  const [quickAddAfterId, setQuickAddAfterId] = useState<string | null>(null);
  const [quickAddError, setQuickAddError] = useState<string>('');
  const [editingUpcomingId, setEditingUpcomingId] = useState<string | null>(null);
  const [editingUpcomingTitle, setEditingUpcomingTitle] = useState<string>('');
  const [editingUpcomingDuration, setEditingUpcomingDuration] = useState<string>('');
  const [editingUpcomingAnchor, setEditingUpcomingAnchor] = useState<string>('');
  const [draggedUpcomingId, setDraggedUpcomingId] = useState<string | null>(null);

  useEffect(() => {
    const current = TimerEngine.getSession();
    setSession(current ? { ...current } : null);
    const unsub = TimerEngine.subscribe((newSession) => {
      setSession(newSession ? { ...newSession } : null);
    });

    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (session?.status === 'COMPLETED' && !session?.isFinalHold) {
      onCompleteEvent();
    }
  }, [session?.status, session?.isFinalHold, onCompleteEvent]);

  // Hook up hotkeys
  useHotkeys({
    onPauseResume: () => {
      if (!session) return;
      if (session.isPaused) TimerEngine.resumeTimer();
      else TimerEngine.pauseTimer();
    },
    onNext: () => {
      if (session?.isEmergencyMode) setShowEmergencyNextModal(true);
      else TimerEngine.nextSegment();
    },
    onGrantGrace: () => TimerEngine.grantGrace(300), // +5 min default
    onAddMinute: () => TimerEngine.adjustItemDuration(60),
    onReduceMinute: () => TimerEngine.adjustItemDuration(-60),
    onEndEarly: () => TimerEngine.endEarlyCurrentSegment(),
    onRestart: () => TimerEngine.restartCurrentSegment(),
    onToggleFullscreen: () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => { });
      } else {
        document.exitFullscreen().catch(() => { });
      }
    },
    onEmergencyStop: () => TimerEngine.emergencyStop()
  }, Boolean(session) && !session?.isEmergencyMode);

  if (!session) {
    const recoverable = StorageService.getActiveSession();
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <Clock className="w-12 h-12 text-slate-600 mx-auto animate-pulse" />
        <h2 className="text-xl font-bold text-white font-condensed tracking-wider uppercase">No Event Currently Active</h2>
        <p className="text-sm text-slate-400">
          Select an event from the Dashboard or create a new event programme to begin live timing.
        </p>
        {recoverable && <div role="alert" className="mx-auto max-w-lg rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-sm text-amber-200">A saved live run exists, but this screen is not attached to its timer. Reload the page to review and restore it. Do not assume the displayed countdown is live.<div><button className="tf-button mt-3" onClick={() => window.location.reload()}>Reload to restore</button></div></div>}
      </div>
    );
  }

  const flattenedItems = TimerEngine.getFlattenedItems();
  const currentItem = TimerEngine.getCurrentItem();

  // Time calculations
  const plannedSeconds = currentItem?.plannedDuration || 0;
  const elapsedSeconds = session.itemElapsedSeconds;
  const remainingSeconds = plannedSeconds - elapsedSeconds;
  const graceRemaining = Math.max(0, session.itemGraceGrantedSeconds - session.itemGraceElapsedSeconds);

  // Segment Progress Percentage (0 - 100%)
  const segmentProgressPercent = plannedSeconds > 0
    ? Math.min(100, Math.max(0, Math.round((elapsedSeconds / plannedSeconds) * 100)))
    : 0;

  // Total Event Progress Calculations
  const totalPlannedEventSeconds = flattenedItems.reduce((acc, it) => acc + (it.plannedDuration || 0), 0);
  const totalElapsedEventSeconds = session.totalEventElapsedSeconds;
  const totalRemainingEventSeconds = TimerEngine.getRemainingSeconds() + flattenedItems.slice(session.activeItemIndex + 1).reduce((sum, item) => sum + item.plannedDuration, 0);
  const eventProgressPercent = totalPlannedEventSeconds > 0
    ? Math.min(100, Math.max(0, Math.round((totalElapsedEventSeconds / totalPlannedEventSeconds) * 100)))
    : 0;

  // Schedule Health
  const health = TimerEngine.calculateScheduleHealth();
  const recoveryProposal = TimerEngine.getRecoveryProposal();

  // Timer States
  const isTimeUp = session.status !== 'GRACE' && (session.status === 'TIME_UP' || remainingSeconds < 0);
  const isGrace = session.status === 'GRACE';
  const isPaused = session.isPaused;
  const isFinalHold = Boolean(session.isFinalHold || session.status === 'COMPLETED');

  const derived = deriveTimerDisplayPhase({
    timerStatus: session.status,
    runMode: session.runMode,
    remainingSeconds,
    graceRemainingSeconds: graceRemaining,
    plannedDurationSeconds: plannedSeconds,
    overtimeSeconds: remainingSeconds < 0 ? Math.abs(remainingSeconds) : 0,
    timeUpHoldElapsedSeconds: session.timeUpHoldElapsedSeconds || 0,
    timeUpHoldTargetSeconds: session.timeUpHoldTargetSeconds ?? 5,
    isPaused,
    eventConcluded: isFinalHold
  });

  const handleSaveRunAsProgramme = () => {
    const now = new Date().toISOString();
    const newEvt: EventModel = {
      id: `saved-run-${Date.now()}`,
      name: `${session.eventName} (Recorded Order)`,
      date: session.eventDate || now.slice(0, 10),
      runMode: session.runMode || 'approval',
      items: flattenedItems.map((it, idx) => ({
        id: `item-${Date.now()}-${idx}`,
        type: it.type || 'segment',
        name: it.name,
        plannedDuration: it.sourcePlannedDuration ?? it.plannedDuration,
        personInCharge: it.personInCharge,
        isFlexible: it.isFlexible ?? true,
        warningThreshold: it.warningThreshold ?? 0
      })),
      createdAt: now,
      updatedAt: now
    };
    StorageService.saveEvent(newEvt);
    setSavedAsProgramme(true);
  };

  if (isFinalHold) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-6 animate-fadeIn">
        <div className="rounded-[28px] border-2 border-red-500/50 bg-[#0A101D] p-8 sm:p-12 shadow-2xl text-center space-y-8">
          <div className="text-xs font-black uppercase tracking-[0.25em] text-amber-400">
            {session.eventName}
          </div>

          <CrazeTimerDisplay derived={derived} variant="control" />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-xs font-mono">
            <div className="rounded-2xl bg-[#111C31] border border-[#1E2E4A] p-3.5">
              <div className="text-slate-400 uppercase text-[10px]">Activities</div>
              <div className="text-xl font-black text-white mt-0.5">{session.completedSegmentRecords.length}</div>
            </div>
            <div className="rounded-2xl bg-[#111C31] border border-[#1E2E4A] p-3.5">
              <div className="text-slate-400 uppercase text-[10px]">Total Elapsed</div>
              <div className="text-xl font-black text-blue-300 mt-0.5">{formatDurationHuman(session.totalEventElapsedSeconds)}</div>
            </div>
            <div className="rounded-2xl bg-[#111C31] border border-[#1E2E4A] p-3.5">
              <div className="text-slate-400 uppercase text-[10px]">Mode</div>
              <div className="text-xl font-black text-emerald-300 mt-0.5 uppercase">{session.isEmergencyMode ? 'Emergency' : session.runMode}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={handleSaveRunAsProgramme}
              disabled={savedAsProgramme}
              className="tf-button !px-5 !py-3 !bg-[#111C31] hover:!bg-[#182742] !border-blue-500/40 text-blue-200 flex items-center gap-2"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>{savedAsProgramme ? 'Saved to Events!' : 'Save Order as Programme'}</span>
            </button>

            <button
              onClick={() => TimerEngine.dismissEndHold()}
              className="tf-button !px-7 !py-3 !bg-blue-600 hover:!bg-blue-500 text-white font-black flex items-center gap-2 shadow-[0_0_25px_rgba(37,99,235,0.45)]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>View Event Report & Exit</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (session.isEmergencyMode && session.emergencyAwaitingSetup && !isFinalHold) {
    return (
      <div className="w-full max-w-[1600px] mx-auto px-2 sm:px-6 py-3 sm:py-5 animate-fadeIn font-sans">
        <InstantEmergencyView
          session={session}
          onRequestDiscard={() => setShowDiscardDialog(true)}
        />
        {showDiscardDialog && <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/80 p-4"><div role="dialog" aria-modal="true" aria-label="Discard live event" className="w-full max-w-md space-y-4 rounded-2xl border border-red-500/40 bg-[#10203a] p-6"><h2 className="text-xl font-bold">Discard this live event?</h2><p className="text-sm text-slate-300">This clears the running timer for “{session.eventName}”. The saved program stays available. This action cannot restore the current run.</p><div className="flex justify-end gap-2"><button className="tf-button" onClick={() => setShowDiscardDialog(false)}>Keep running</button><button className="tf-button !bg-red-700" onClick={() => { TimerEngine.discardActiveSession(); setShowDiscardDialog(false); onDiscardEvent(); }}>Discard event</button></div></div></div>}
      </div>
    );
  }

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQuickAddError('');
    try {
      const secs = parseDurationInput(quickAddDuration);
      if (secs <= 0) throw new Error('Enter duration > 00:00.');
      const lastItem = flattenedItems[flattenedItems.length - 1];
      TimerEngine.addUpcomingActivityInline({
        afterItemId: quickAddAfterId || lastItem?.id,
        name: quickAddTitle.trim() || 'Next Activity',
        durationSeconds: secs,
        personInCharge: quickAddAnchor.trim() || undefined
      });
      setQuickAddTitle('');
      setQuickAddAnchor('');
      setQuickAddAfterId(null);
    } catch (err) {
      setQuickAddError((err as Error).message);
    }
  };

  const hasUpcomingActivities = session.activeItemIndex + 1 < flattenedItems.length;

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5 animate-fadeIn font-sans">
      <LiveProgrammeTools />
      {session.clockAdjustmentWarning && <div role="alert" className="rounded-xl border border-amber-500/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">{session.clockAdjustmentWarning}</div>}
      {session.isEmergencyMode && (
        <div className="rounded-2xl border border-amber-500/40 bg-[#0d172b] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 px-3 py-1 text-xs font-black uppercase text-amber-300">
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>Emergency Live</span>
            </span>
            <input
              type="text"
              aria-label="Emergency whole event name"
              value={session.eventName}
              onChange={e => TimerEngine.updateEmergencyMetadata({ eventName: e.target.value })}
              placeholder="Whole Event Name (optional)"
              className="rounded-xl border border-[#1E2E4A] bg-[#060A14] px-3 py-1.5 text-xs font-bold text-white focus:border-blue-500 focus:outline-none min-w-[190px]"
            />
            <input
              type="text"
              aria-label="Current live session label"
              value={currentItem?.name || ''}
              onChange={e => TimerEngine.updateEmergencyMetadata({ segmentName: e.target.value })}
              placeholder="Live Session Label (optional)"
              className="rounded-xl border border-[#1E2E4A] bg-[#060A14] px-3 py-1.5 text-xs font-bold text-slate-200 focus:border-blue-500 focus:outline-none min-w-[190px]"
            />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Timer, Loop & Turn controls arranged below countdown
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-500/20 bg-[#0d172b] px-4 py-3 text-sm">
        <button className="tf-button !bg-blue-700" onClick={() => setShowUpcomingEditor(true)}>Edit upcoming activities</button>
        {session.targetEndTimestamp && <><span>Target {new Date(session.targetEndTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><span>Projected {TimerEngine.getDeadlineStatus() ? new Date(TimerEngine.getDeadlineStatus()!.projectedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</span></>}
      </div>

      {/* SECONDARY OPERATIONAL SUB-HEADER (Run Mode, Recovery, Tools) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#0D1527] border border-[#1C2B48] text-xs">
        <div className="flex w-full min-w-0 flex-wrap items-center gap-3 xl:w-auto">
          {/* Mode Switcher */}
          {session.isEmergencyMode ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 font-extrabold text-amber-300">
              <Zap className="w-3.5 h-3.5" />
              <span>EMERGENCY LIVE MODE (MANUAL NEXT)</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 bg-[#070D1A] p-1 rounded-xl border border-[#1E2E4A]">
              <button
                onClick={() => TimerEngine.setRunMode('approval')}
                className={`px-3 py-1 rounded-lg font-bold transition-all ${session.runMode === 'approval'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                  }`}
              >
                Approval Mode
              </button>
              <button
                onClick={() => TimerEngine.setRunMode('continuous')}
                className={`px-3 py-1 rounded-lg font-bold transition-all ${session.runMode === 'continuous'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                  }`}
              >
                Continuous Auto
              </button>
            </div>
          )}

          {/* Schedule Policy */}
          <div className="flex items-center gap-1.5 text-slate-400 font-medium">
            <span className="text-[11px] uppercase tracking-wider text-slate-500">Policy:</span>
            {(['shift', 'continue', 'rebalance'] as ScheduleMode[]).map(mode => (
              <button
                key={mode}
                onClick={() => mode === 'continue' ? TimerEngine.setScheduleMode(mode) : setPolicyDialog(mode)}
                className={`px-2 py-0.5 rounded capitalize text-[11px] font-semibold transition-colors ${session.scheduleMode === mode
                    ? 'bg-[#1E2E4A] text-blue-400 border border-blue-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Master Event Audio Control: Ringtone Only, Voice Only, Both, None */}
          {(() => {
            const isSoundOn = session.soundMode !== 'off';
            const isVoiceOn = session.voiceMode !== 'off';
            const currentMode = (isSoundOn && isVoiceOn)
              ? 'both'
              : (isSoundOn && !isVoiceOn)
                ? 'ringtone_only'
                : (!isSoundOn && isVoiceOn)
                  ? 'voice_only'
                  : 'none';

            return (
              <div className="flex items-center gap-1.5 bg-[#070D1A] px-2 py-1 rounded-xl border border-[#1E2E4A]">
                <div className="flex items-center gap-1 text-slate-400">
                  <Volume2 className={`w-3.5 h-3.5 ${currentMode === 'none' ? 'text-slate-500' : 'text-amber-400'}`} />
                  <span className="text-[10px] uppercase font-bold text-slate-400 hidden xl:inline">Alert:</span>
                </div>
                <select
                  value={currentMode}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'ringtone_only') {
                      TimerEngine.setEventAudioSettings({ soundMode: 'bell_only', voiceMode: 'off' });
                    } else if (val === 'voice_only') {
                      TimerEngine.setEventAudioSettings({ soundMode: 'off', voiceMode: 'tts' });
                    } else if (val === 'both') {
                      TimerEngine.setEventAudioSettings({ soundMode: 'bell_only', voiceMode: 'tts' });
                    } else {
                      TimerEngine.setEventAudioSettings({ soundMode: 'off', voiceMode: 'off' });
                    }
                  }}
                  className="bg-[#0B1328] text-white border border-[#1C2B48] rounded-lg px-2 py-1 text-xs font-semibold focus:outline-none focus:border-blue-500"
                  title="Choose alert audio mode: Ringtone Only, Voice Only, Both, or None"
                >
                  <option value="ringtone_only">Ringtone Only</option>
                  <option value="voice_only">Voice Only</option>
                  <option value="both">Both (Tone & Voice)</option>
                  <option value="none">None (Silent)</option>
                </select>
                {(currentMode === 'ringtone_only' || currentMode === 'both') && (
                  <RingingTonePicker
                    compact
                    value={session.bellTone}
                    onChange={bellTone => TimerEngine.setEventAudioSettings({ bellTone })}
                  />
                )}
              </div>
            );
          })()}
        </div>

        {/* Right Tools & Recovery Actions */}
        <div className="flex items-center gap-2">
          {recoveryProposal && (
            <button
              onClick={() => setShowRecoveryModal(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg font-bold text-xs bg-[#F5B034]/20 hover:bg-[#F5B034]/30 text-[#F5B034] border border-[#F5B034]/50 animate-pulse"
              title="Click to view automated schedule recovery suggestions"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Recover {formatDurationHuman(recoveryProposal.recoverableSeconds)}</span>
            </button>
          )}

          <button
            onClick={() => DisplaySync.openDisplayWindow()}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold text-slate-300 hover:text-white bg-[#111C31] hover:bg-[#152238] border border-[#1E2E4A] transition-colors"
          >
            <Tv className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">Stage Display</span>
          </button>

          <button
            onClick={() => setShowAdminDrawer(!showAdminDrawer)}
            className={`p-1.5 rounded-lg border transition-colors ${showAdminDrawer ? 'bg-red-500/20 text-red-300 border-red-500/40' : 'bg-[#111C31] text-slate-400 border-[#1E2E4A] hover:text-white'
              }`}
            title="Admin Emergency Halt / Overrides"
          >
            <ShieldAlert className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded-lg bg-[#111C31] text-slate-400 border border-[#1E2E4A] hover:text-white transition-colors"
            title="Settings"
          >
            <Sliders className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MAIN TWO-COLUMN WORKSPACE (Exact Layout from Reference Image 2) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* ======================================================== */}
        {/* LEFT / CENTER STAGE COLUMN (cols 1 to 8)                 */}
        {/* ======================================================== */}
        <div className="lg:col-span-8 space-y-5">
          {/* Main Pro Stage Card */}
          <div className={`relative overflow-hidden rounded-[26px] border border-[#1C2B48] p-5 sm:p-7 shadow-2xl flex flex-col justify-between min-h-[360px] transition-colors duration-300 ${
            derived.phase === 'TIME_UP_BLINK' || derived.phase === 'EXTRA_TIME_BLINK'
              ? 'bg-[#1A0404]'
              : derived.phase === 'COUNTDOWN' && !session.isPaused
              ? 'bg-[#021A42]'
              : 'bg-black'
          }`}>
            {/* Top row: CURRENTLY (left) + ON TIME status pill (right) */}
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-extrabold uppercase tracking-[0.25em] text-slate-400">
                CURRENTLY
              </span>

              {/* Status Pill Badge */}
              <div className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-xs font-extrabold uppercase tracking-wider ${
                isTimeUp
                  ? 'bg-red-950/60 border-red-500/50 text-red-400 shadow-[0_0_12px_rgba(239,68,68,0.25)]'
                  : isGrace || isPaused
                  ? 'bg-amber-950/50 border-amber-500/40 text-amber-300'
                  : 'bg-[#051E17] border-[#10B981]/40 text-[#22C55E] shadow-[0_0_12px_rgba(34,197,94,0.2)]'
              }`}>
                <span className={`w-2 h-2 rounded-full animate-pulse ${
                  isTimeUp ? 'bg-red-500' : isGrace || isPaused ? 'bg-amber-400' : 'bg-[#22C55E]'
                }`} />
                <span>
                  {isTimeUp
                    ? 'OVERTIME'
                    : isGrace
                      ? 'GRACE ACTIVE'
                      : isPaused
                        ? 'PAUSED'
                        : health.status === 'behind'
                          ? `${formatDurationHuman(health.diffSeconds)} BEHIND`
                          : 'ON TIME'}
                </span>
              </div>
            </div>

            {/* Middle Center Content: Title + Giant Numerals + Subtitle */}
            <div className="my-auto text-center py-3">
              {/* Segment Title in Condensed Bold Typography */}
              <h1 className="text-3xl sm:text-5xl md:text-6xl font-black uppercase tracking-tight text-white font-condensed leading-none">
                {currentItem?.name || 'Programme Ended'}
              </h1>

              {/* COUNTDOWN TIMER: Tall Commanding Bold Stage Display */}
              <div className="my-2 sm:my-4 flex justify-center w-full">
                <CrazeTimerDisplay derived={derived} variant="control" />
              </div>

              {/* Subtitle: "OF 15:00 ALLOCATED" */}
              <div className="text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-slate-400">
                {isGrace
                  ? `AUTHORIZED GRACE REMAINING · OF ${formatSeconds(plannedSeconds)} ALLOCATED`
                  : isTimeUp
                    ? `OVERTIME +${formatSeconds(Math.abs(remainingSeconds))} · OF ${formatSeconds(plannedSeconds)} ALLOCATED`
                    : `OF ${formatSeconds(plannedSeconds)} ALLOCATED`}
              </div>
            </div>

            {/* Progress Bar (Sleek dark track with bright blue fill) */}
            <div className="w-full space-y-2 mt-4">
              <div className="h-1.5 w-full bg-[#141F33] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${isTimeUp ? 'bg-red-500 shadow-[0_0_10px_#EF4444]' : 'bg-[#2563EB] shadow-[0_0_10px_#2563EB]'
                    }`}
                  style={{ width: `${segmentProgressPercent}%` }}
                />
              </div>
            </div>

            {/* QUICK ADJUST TIME (+ / -) Section */}
            <div className="mt-5 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-slate-400">
                  TIMER CONTROLS &amp; TIME ADJUSTMENT (+ / −)
                </div>
                {!session.isEmergencyMode && (
                  <div className="flex items-center gap-1 bg-[#0b1220] p-1 rounded-xl border border-[#1e2e4a]">
                    <button
                      type="button"
                      onClick={() => TimerEngine.setRunMode('approval')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase transition-colors ${session.runMode === 'approval' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Approval Mode
                    </button>
                    <button
                      type="button"
                      onClick={() => TimerEngine.setRunMode('continuous')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase transition-colors ${session.runMode === 'continuous' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      Continuous Auto
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Remove time buttons */}
                <button
                  onClick={() => TimerEngine.extendCurrentTime(-300)}
                  className="px-4 py-2.5 rounded-xl bg-[#1c1218] hover:bg-[#2c1522] border border-red-900/50 hover:border-red-500/60 text-xs font-extrabold font-mono text-red-300 hover:text-red-200 transition-all shadow-sm active:scale-95"
                  title="Remove 5 minutes from live timer"
                >
                  −5 MIN
                </button>
                <button
                  onClick={() => TimerEngine.extendCurrentTime(-60)}
                  className="px-4 py-2.5 rounded-xl bg-[#1c1218] hover:bg-[#2c1522] border border-red-900/50 hover:border-red-500/60 text-xs font-extrabold font-mono text-red-300 hover:text-red-200 transition-all shadow-sm active:scale-95"
                  title="Remove 1 minute from live timer"
                >
                  −1 MIN
                </button>
                <button
                  onClick={() => TimerEngine.extendCurrentTime(-30)}
                  className="px-3 py-2.5 rounded-xl bg-[#1c1218] hover:bg-[#2c1522] border border-red-900/50 hover:border-red-500/60 text-xs font-extrabold font-mono text-red-300 hover:text-red-200 transition-all shadow-sm active:scale-95"
                  title="Remove 30 seconds from live timer"
                >
                  −30 SEC
                </button>

                <span className="w-px h-6 bg-slate-800 mx-1 hidden sm:inline-block" />

                {/* Add time buttons */}
                <button
                  onClick={() => TimerEngine.extendCurrentTime(30)}
                  className="px-3 py-2.5 rounded-xl bg-[#111C31] hover:bg-[#1A2A47] border border-[#1E2E4A] hover:border-blue-500/50 text-xs font-extrabold font-mono text-slate-200 hover:text-white transition-all shadow-sm active:scale-95"
                  title="Add 30 seconds to live timer"
                >
                  +30 SEC
                </button>
                <button
                  onClick={() => TimerEngine.extendCurrentTime(60)}
                  className="px-4 py-2.5 rounded-xl bg-[#111C31] hover:bg-[#1A2A47] border border-[#1E2E4A] hover:border-blue-500/50 text-xs font-extrabold font-mono text-slate-200 hover:text-white transition-all shadow-sm active:scale-95"
                  title="Add 1 minute to live timer"
                >
                  +1 MIN
                </button>
                <button
                  onClick={() => TimerEngine.extendCurrentTime(300)}
                  className="px-4 py-2.5 rounded-xl bg-[#111C31] hover:bg-[#1A2A47] border border-[#1E2E4A] hover:border-blue-500/50 text-xs font-extrabold font-mono text-slate-200 hover:text-white transition-all shadow-sm active:scale-95"
                  title="Add 5 minutes to live timer"
                >
                  +5 MIN
                </button>

                {/* Custom Button / Input */}
                {!showCustomGraceInput ? (
                  <button
                    onClick={() => setShowCustomGraceInput(true)}
                    className="px-4 py-2.5 rounded-xl bg-[#111C31] hover:bg-[#1A2A47] border border-[#1E2E4A] hover:border-blue-500/50 text-xs font-extrabold uppercase tracking-wider text-slate-200 hover:text-white transition-all"
                  >
                    CUSTOM
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 bg-[#111C31] border border-blue-500/50 rounded-xl px-3 py-1.5">
                    <input
                      type="number"
                      min="-120"
                      max="120"
                      value={customGraceMinutes}
                      onChange={(e) => setCustomGraceMinutes(e.target.value)}
                      className="w-14 bg-transparent text-center font-mono text-xs font-bold text-white focus:outline-none"
                      autoFocus
                      placeholder="+/- min"
                    />
                    <span className="text-[10px] text-slate-400">MIN</span>
                    <button
                      onClick={() => {
                        const m = parseInt(customGraceMinutes) || 0;
                        if (m !== 0) TimerEngine.extendCurrentTime(m * 60);
                        setShowCustomGraceInput(false);
                      }}
                      className="text-xs font-bold text-blue-400 hover:text-blue-300 ml-1"
                    >
                      Apply
                    </button>
                    <button
                      onClick={() => setShowCustomGraceInput(false)}
                      className="text-xs text-slate-500 hover:text-slate-300 ml-1"
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* PRIMARY ACTION BUTTONS (PAUSE / RESTART / NEXT / LOOP UNDER TIMER) */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-6">
              {/* RESUME / PAUSE BUTTON */}
              <button
                type="button"
                onClick={() => {
                  if (session.isPaused) TimerEngine.resumeTimer();
                  else TimerEngine.pauseTimer();
                }}
                className={`py-4 px-5 rounded-2xl text-sm font-extrabold tracking-wider uppercase transition-all flex items-center justify-center gap-2 border shadow-lg ${session.isPaused
                    ? 'bg-[#111C31] hover:bg-[#182642] text-emerald-400 border-emerald-500/40'
                    : 'bg-[#111C31] hover:bg-[#182642] text-slate-200 hover:text-white border-[#1E2E4A]'
                  }`}
              >
                {session.isPaused ? (
                  <>
                    <Play className="w-4 h-4 fill-current text-emerald-400" />
                    <span>RESUME</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-4 h-4 fill-current text-amber-400" />
                    <span>PAUSE</span>
                  </>
                )}
              </button>

              {/* RESTART ACTIVITY TIMER */}
              <button
                type="button"
                onClick={() => TimerEngine.restartCurrentSegment()}
                className="py-4 px-4 rounded-2xl text-xs sm:text-sm font-extrabold tracking-wider uppercase transition-all flex items-center justify-center gap-2 bg-[#111C31] hover:bg-[#182642] text-slate-200 hover:text-white border border-[#1E2E4A] shadow-lg"
                title="Restart the current timer from its full allocated time"
              >
                <RotateCcw className="w-4 h-4 text-blue-400" />
                <span>Restart</span>
              </button>

              {/* NEXT ACTIVITY / EMERGENCY ACTION BUTTONS */}
              {session.isEmergencyMode ? (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {hasUpcomingActivities ? (
                    <button
                      type="button"
                      onClick={() => TimerEngine.nextSegment()}
                      className="sm:col-span-1 py-4 px-3 rounded-2xl text-xs font-black tracking-wider uppercase transition-all bg-[#2563EB] hover:bg-blue-500 text-white flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(37,99,235,0.4)]"
                    >
                      <FastForward className="w-4 h-4 fill-current" />
                      <span>Next Queued</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => TimerEngine.prepareNextEmergencySetup()}
                    className={`${hasUpcomingActivities ? 'sm:col-span-1' : 'sm:col-span-2'} py-4 px-3 rounded-2xl text-xs sm:text-sm font-black tracking-wider uppercase transition-all bg-amber-500 hover:bg-amber-400 text-black flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(245,158,11,0.45)]`}
                  >
                    <Zap className="w-4 h-4 fill-current" />
                    <span>Next at 00:00</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => TimerEngine.completeEvent()}
                    className="py-4 px-3 rounded-2xl text-xs font-black tracking-wider uppercase transition-all bg-emerald-700 hover:bg-emerald-600 text-white flex items-center justify-center gap-1.5"
                    title="Conclude Emergency Event and show END OF EVENT screen"
                  >
                    <Flag className="w-4 h-4" />
                    <span>End Event</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => TimerEngine.nextSegment()}
                  className={`sm:col-span-2 py-4 px-6 rounded-2xl text-sm font-black tracking-wider uppercase transition-all transform hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-3 ${session.runMode === 'approval' && isTimeUp
                      ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-[0_0_30px_rgba(217,119,6,0.6)]'
                      : 'bg-[#2563EB] hover:bg-blue-600 text-white shadow-[0_0_30px_rgba(37,99,235,0.4)]'
                    }`}
                >
                  {session.runMode === 'approval' && isTimeUp ? (
                    <>
                      <span>APPROVE &amp; ADVANCE (-{formatSeconds(Math.abs(remainingSeconds))} EXTRA)</span>
                      <CheckCircle2 className="w-5 h-5 fill-current" />
                    </>
                  ) : session.runMode === 'approval' ? (
                    <>
                      <span>NEXT ACTIVITY (APPROVAL)</span>
                      <FastForward className="w-4 h-4 fill-current" />
                    </>
                  ) : (
                    <>
                      <span>NEXT ACTIVITY</span>
                      <FastForward className="w-4 h-4 fill-current" />
                    </>
                  )}
                </button>
              )}
            </div>

            {/* UNIFIED EMERGENCY LOOP & SECONDARY TIMER ACTIONS UNDER TIMER */}
            {session.isEmergencyMode && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-500/30 bg-[#080F1F]/90 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => TimerEngine.configureEmergencyLoop({ enabled: !session.emergencyLoopEnabled, mode: session.emergencyLoopMode || 'approval' })}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black uppercase transition-colors ${
                      session.emergencyLoopEnabled ? 'bg-blue-600 text-white shadow-md' : 'bg-[#111C31] border border-[#1E2E4A] text-slate-300 hover:text-white'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>Loop: {session.emergencyLoopEnabled ? `ON (#${session.emergencyLoopTurnNumber || 1})` : 'OFF'}</span>
                  </button>
                  {session.emergencyLoopEnabled && (
                    <div className="flex rounded-xl border border-[#1E2E4A] bg-[#060A14] p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => TimerEngine.configureEmergencyLoop({ enabled: true, mode: 'approval' })}
                        className={`px-2.5 py-1 rounded-lg ${session.emergencyLoopMode === 'approval' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'}`}
                      >
                        Approval
                      </button>
                      <button
                        type="button"
                        onClick={() => TimerEngine.configureEmergencyLoop({ enabled: true, mode: 'continuous' })}
                        className={`px-2.5 py-1 rounded-lg ${session.emergencyLoopMode === 'continuous' ? 'bg-emerald-500 text-black' : 'text-slate-400 hover:text-white'}`}
                      >
                        Continuous
                      </button>
                    </div>
                  )}
                </div>

                {session.emergencyLoopEnabled && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => TimerEngine.advanceEmergencyLoopTurn()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-black uppercase text-black shadow-md"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>End Turn &amp; Restart Loop</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => TimerEngine.configureEmergencyLoop({ enabled: false, mode: session.emergencyLoopMode || 'approval' })}
                      className="rounded-xl border border-slate-700 bg-[#111C31] hover:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300"
                    >
                      Reset Loop
                    </button>
                  </div>
                )}
              </div>
            )}

            <button className="mt-3 w-full rounded-xl border border-red-500/40 px-4 py-3 text-sm font-bold text-red-300 hover:bg-red-950/30" onClick={() => setShowDiscardDialog(true)}>Discard live event</button>
          </div>

          {/* BOTTOM COMMAND BAR (Exact layout from Image 2) */}
          <div className="rounded-2xl bg-[#0A101D] border border-[#1C2B48] p-4 flex flex-wrap items-center justify-between gap-4 shadow-lg">
            {/* Left: Indicator box + COMMAND BAR label + Message */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#051E17] border border-[#10B981]/40 flex items-center justify-center">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E] animate-pulse" />
              </div>
              <div>
                <div className="text-[9px] font-black uppercase tracking-[0.22em] text-slate-400">
                  COMMAND BAR
                </div>
                <div className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-white">
                  {session.isPaused
                    ? 'PAUSED — WAITING FOR OPERATOR'
                    : session.runMode === 'approval' && isTimeUp
                      ? `APPROVAL REQUIRED — EXTRA TIME (+${formatSeconds(Math.abs(remainingSeconds))}) RECORDED IN REPORT`
                      : isTimeUp
                        ? 'ATTENTION — RUNNING OVERTIME'
                        : session.runMode === 'approval'
                          ? 'APPROVAL MODE ACTIVE — WILL WAIT FOR APPROVAL'
                          : 'READY — EVENT ON SCHEDULE'}
                </div>
              </div>
            </div>

            {/* Right: EVENT TIME + Elapsed Stopwatch */}
            <div className="text-right">
              <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-slate-400">
                EVENT TIME
              </div>
              <div className="font-mono font-black text-sm sm:text-base text-white tracking-tight">
                {formatSeconds(session.totalEventElapsedSeconds, true)}
              </div>
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* RIGHT COLUMN: RUN OF SHOW (cols 9 to 12)                 */}
        {/* ======================================================== */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-[26px] bg-[#0A101D] border border-[#1C2B48] p-6 shadow-2xl flex flex-col justify-between min-h-[550px]">
            {/* Run of show header */}
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                    RUN OF SHOW
                  </div>
                  <h2 className="text-lg font-black text-white tracking-tight mt-0.5">
                    Event schedule
                  </h2>
                </div>

                <div className="px-2.5 py-1 rounded-full bg-[#111C31] border border-[#1E2E4A] text-[10px] font-extrabold text-slate-400 tracking-wider">
                  {flattenedItems.length} ITEMS
                </div>
              </div>

              {/* Vertical Stepper List (Completed/Live Locked, Upcoming Editable + Draggable) */}
              <div className="mt-6 space-y-2 relative">
                {flattenedItems.map((item, idx) => {
                  const beforeTracking = session.preTrackingItemIds?.includes(item.id);
                  const isCompleted = !beforeTracking && idx < session.activeItemIndex;
                  const isCurrent = idx === session.activeItemIndex;
                  const isUpcoming = idx > session.activeItemIndex;
                  const isUpNext = idx === session.activeItemIndex + 1;
                  const isEditingThis = editingUpcomingId === item.id;

                  return (
                    <div
                      key={item.id}
                      draggable={isUpcoming && !isEditingThis}
                      onDragStart={() => setDraggedUpcomingId(item.id)}
                      onDragOver={(e) => {
                        if (isUpcoming && draggedUpcomingId && draggedUpcomingId !== item.id) {
                          e.preventDefault();
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (isUpcoming && draggedUpcomingId && draggedUpcomingId !== item.id) {
                          try { TimerEngine.reorderUpcomingItemsInline(draggedUpcomingId, item.id); } catch {}
                        }
                        setDraggedUpcomingId(null);
                      }}
                      onDragEnd={() => setDraggedUpcomingId(null)}
                      className={`relative rounded-xl transition-all p-3 ${isCurrent
                          ? 'bg-[#0E1B33] border border-blue-500/50 shadow-[0_0_15px_rgba(37,99,235,0.18)]'
                          : isUpcoming
                          ? 'bg-[#0C1526] border border-[#1E2E4A]/80 hover:border-blue-500/40'
                          : 'bg-[#080F1D]/60 border border-transparent opacity-75'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 pr-2 flex-1">
                          {isUpcoming ? (
                            <span
                              className="cursor-grab active:cursor-grabbing text-slate-500 hover:text-slate-200 flex-shrink-0"
                              title="Drag to reorder upcoming activity"
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                          ) : isCurrent ? (
                            <div className="w-3.5 h-3.5 rounded-full border-2 border-blue-400 bg-[#060A14] flex items-center justify-center flex-shrink-0 active-ring-pulse">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                            </div>
                          ) : (
                            <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${idx % 2 === 0 ? 'bg-[#22C55E]' : 'bg-[#2563EB]'}`} />
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <h3 className={`text-xs sm:text-sm font-bold truncate ${isCurrent ? 'text-white' : isCompleted ? 'text-slate-300' : 'text-slate-200'}`}>
                                {item.name}
                              </h3>
                              {(isCurrent || isCompleted) && (
                                <Lock className="w-3 h-3 text-slate-500 flex-shrink-0" aria-label="Locked while active or completed" />
                              )}
                            </div>
                            <div className="text-[9px] font-extrabold uppercase tracking-wider flex items-center gap-2">
                              {beforeTracking ? (
                                <span className="text-amber-300">BEFORE TRACKING</span>
                              ) : isCompleted ? (
                                <span className="text-slate-500">COMPLETED · LOCKED</span>
                              ) : isCurrent ? (
                                <span className="text-blue-400 font-bold">LIVE NOW · LOCKED</span>
                              ) : isUpNext ? (
                                <span className="text-emerald-400">UP NEXT</span>
                              ) : (
                                <span className="text-slate-500">UPCOMING</span>
                              )}
                              {item.personInCharge && <span className="text-slate-400 normal-case truncate">· {item.personInCharge}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span className="font-mono text-xs font-bold text-slate-300 mr-1">
                            {formatSeconds(item.plannedDuration)}
                          </span>

                          {(isCurrent || isUpcoming) && (
                            <button
                              type="button"
                              onClick={() => {
                                setQuickAddAfterId(item.id);
                                setQuickAddTitle('');
                              }}
                              className="p-1 rounded-lg text-blue-300 hover:bg-blue-600/20 border border-blue-500/20"
                              title="Insert next activity directly below this one"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isUpcoming && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUpcomingId(isEditingThis ? null : item.id);
                                  setEditingUpcomingTitle(item.name);
                                  setEditingUpcomingDuration(durationInput(item.plannedDuration));
                                  setEditingUpcomingAnchor(item.personInCharge || '');
                                }}
                                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                                title="Edit upcoming activity"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => TimerEngine.removeUpcomingItemInline(item.id)}
                                className="p-1 rounded-lg text-slate-500 hover:text-red-400"
                                title="Remove upcoming activity"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isEditingThis && isUpcoming && (
                        <div className="mt-2.5 pt-2.5 border-t border-white/10 space-y-2 text-xs">
                          <div className="grid grid-cols-[1fr_74px] gap-1.5">
                            <input
                              type="text"
                              value={editingUpcomingTitle}
                              onChange={e => setEditingUpcomingTitle(e.target.value)}
                              className="rounded-lg border border-[#1E2E4A] bg-[#060A14] px-2.5 py-1.5 text-xs font-bold text-white"
                              placeholder="Activity title"
                            />
                            <input
                              type="text"
                              value={editingUpcomingDuration}
                              onChange={e => setEditingUpcomingDuration(e.target.value)}
                              className="rounded-lg border border-[#1E2E4A] bg-[#060A14] px-2 py-1.5 text-xs font-mono text-center text-white"
                              placeholder="10:00"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingUpcomingAnchor}
                              onChange={e => setEditingUpcomingAnchor(e.target.value)}
                              className="flex-1 rounded-lg border border-[#1E2E4A] bg-[#060A14] px-2.5 py-1 text-xs text-slate-200"
                              placeholder="Anchor (optional)"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  const secs = parseDurationInput(editingUpcomingDuration);
                                  TimerEngine.updateUpcomingItemInline(item.id, {
                                    name: editingUpcomingTitle,
                                    durationSeconds: secs,
                                    personInCharge: editingUpcomingAnchor
                                  });
                                  setEditingUpcomingId(null);
                                  setQuickAddError('');
                                } catch (err) {
                                  setQuickAddError((err as Error).message);
                                }
                              }}
                              className="rounded-lg bg-blue-600 hover:bg-blue-500 px-2.5 py-1 text-[11px] font-bold text-white inline-flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" /> Save
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Quick Inline Add Upcoming Activity Form (Emergency & Live Runs) */}
              <form onSubmit={handleQuickAddSubmit} className="mt-4 rounded-2xl border border-blue-500/30 bg-[#070E1E] p-3 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-blue-300">
                  <span>
                    {quickAddAfterId
                      ? `Insert below "${flattenedItems.find(x => x.id === quickAddAfterId)?.name || 'item'}"`
                      : 'Add Upcoming Activity Below'}
                  </span>
                  {quickAddAfterId && (
                    <button type="button" onClick={() => setQuickAddAfterId(null)} className="text-slate-400 hover:text-white">
                      Reset to end
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-[1fr_74px] gap-1.5">
                  <input
                    type="text"
                    aria-label="New upcoming activity title"
                    value={quickAddTitle}
                    onChange={e => setQuickAddTitle(e.target.value)}
                    placeholder="e.g. Choir Ministration..."
                    className="rounded-lg border border-[#1C2B48] bg-[#050912] px-2.5 py-1.5 text-xs font-bold text-white focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    aria-label="New upcoming activity duration"
                    value={quickAddDuration}
                    onChange={e => setQuickAddDuration(e.target.value)}
                    placeholder="15:00"
                    className="rounded-lg border border-[#1C2B48] bg-[#050912] px-2 py-1.5 text-xs font-mono text-center text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={quickAddAnchor}
                    onChange={e => setQuickAddAnchor(e.target.value)}
                    placeholder="Anchor / Minister (optional)"
                    className="flex-1 rounded-lg border border-[#1C2B48] bg-[#050912] px-2.5 py-1 text-xs text-slate-300 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-1.5 text-xs font-black text-white inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
                {quickAddError && <p role="alert" className="text-[11px] font-bold text-red-300">{quickAddError}</p>}
              </form>
            </div>

            {/* Bottom: EVENT PROGRESS (Percentage, Bar, and Elapsed/Remaining) */}
            <div className="pt-6 mt-6 border-t border-[#1C2B48] space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider">
                <span className="text-slate-400">EVENT PROGRESS</span>
                <span className="text-white font-mono">{eventProgressPercent}%</span>
              </div>

              {/* Progress bar */}
              <div className="h-1.5 w-full bg-[#141F33] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] rounded-full transition-all duration-500 shadow-[0_0_8px_#2563EB]"
                  style={{ width: `${eventProgressPercent}%` }}
                />
              </div>

              {/* Elapsed and Remaining Footers */}
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400 pt-1 font-mono">
                <span>{formatDurationHuman(totalElapsedEventSeconds)} elapsed</span>
                <span>{formatDurationHuman(totalRemainingEventSeconds)} remaining</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ADMIN OVERRIDES & EMERGENCY HALT DRAWER */}
      {showAdminDrawer && (
        <div className="p-5 rounded-2xl bg-red-950/20 border border-red-500/40 space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
              <ShieldAlert className="w-4 h-4" />
              <span>Admin Overrides & Emergency Controls</span>
            </div>
            <button
              onClick={() => setShowAdminDrawer(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => {
                if (window.confirm('TRIGGER EMERGENCY HALT? This immediately stops timers and silences all voice alerts.')) {
                  TimerEngine.emergencyStop();
                }
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-500 shadow transition-colors"
            >
              EMERGENCY HALT
            </button>

            <button
              onClick={() => TimerEngine.holdProgramme()}
              className="px-4 py-2 rounded-xl text-xs font-bold text-amber-200 bg-amber-600/30 hover:bg-amber-600/50 border border-amber-500/40 transition-colors"
            >
              Hold Programme
            </button>

            <button
              onClick={() => {
                if (window.confirm('Conclude the entire event now and generate final history records?')) {
                  TimerEngine.completeEvent();
                }
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold text-emerald-200 bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/40 transition-colors"
            >
              Finish & Conclude Event
            </button>

            <button
              onClick={() => {
                if (window.confirm('Restart current segment from 00:00?')) {
                  TimerEngine.restartCurrentSegment();
                }
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-300 bg-[#152238] hover:bg-[#1E2E4A] border border-[#1E2E4A] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 inline mr-1" /> Restart Segment
            </button>
          </div>
        </div>
      )}

      {/* SCHEDULE RECOVERY ADVISOR MODAL */}
      {showRecoveryModal && recoveryProposal && (
        <RecoveryAdvisorModal
          proposal={recoveryProposal}
          onApply={(proposal) => {
            TimerEngine.applyRecoveryProposal(proposal);
            setShowRecoveryModal(false);
          }}
          onClose={() => setShowRecoveryModal(false)}
        />
      )}
      {showUpcomingEditor && <UpcomingProgrammeEditor
        state={{ programmeDetails: flattenedItems.map(item => ({ id: item.id, name: item.name, duration: item.plannedDuration, personInCharge: item.personInCharge, isFlexible: item.isFlexible, parentIds: item.parentIds, type: item.type })), currentItemId: currentItem?.id, controlRevision: session.controlRevision || 0, timerStatus: session.status, remainingSeconds, graceRemainingSeconds: graceRemaining, targetEndTimestamp: session.targetEndTimestamp }}
        onApply={change => TimerEngine.editUpcomingProgramme(change)} onClose={() => setShowUpcomingEditor(false)} />}
      {policyDialog && <SchedulePolicyDialog mode={policyDialog} onClose={() => setPolicyDialog(null)} />}
      {showDiscardDialog && <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/80 p-4"><div role="dialog" aria-modal="true" aria-label="Discard live event" className="w-full max-w-md space-y-4 rounded-2xl border border-red-500/40 bg-[#10203a] p-6"><h2 className="text-xl font-bold">Discard this live event?</h2><p className="text-sm text-slate-300">This clears the running timer for “{session.eventName}”. The saved program stays available. This action cannot restore the current run.</p><div className="flex justify-end gap-2"><button className="tf-button" onClick={() => setShowDiscardDialog(false)}>Keep running</button><button className="tf-button !bg-red-700" onClick={() => { TimerEngine.discardActiveSession(); setShowDiscardDialog(false); onDiscardEvent(); }}>Discard event</button></div></div></div>}
      <EmergencyTimerModal
        mode="next"
        isOpen={showEmergencyNextModal}
        onClose={() => setShowEmergencyNextModal(false)}
        queuedItems={session.emergencyQueuedItems || []}
        onStartNext={(payload) => TimerEngine.startNextEmergencyActivity(payload)}
      />
    </div>
  );
};
