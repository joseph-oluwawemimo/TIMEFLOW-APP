import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Repeat,
  ChevronUp,
  ChevronDown,
  Zap,
  Tv,
  Flag,
  Plus,
  Minus,
  Trash2,
  Edit3,
  Check,
  X,
  RotateCcw
} from 'lucide-react';
import { ActiveEventSession } from '../../types';
import { TimerEngine } from '../../services/timerEngine';
import { DisplaySync } from '../../services/displaySync';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { StageTimerDisplay } from '../common/CrazeTimerDisplay';
import { formatSeconds } from '../../utils/timeFormatters';

interface InstantEmergencyViewProps {
  session: ActiveEventSession;
  onRequestDiscard: () => void;
}

export const InstantEmergencyView: React.FC<InstantEmergencyViewProps> = ({
  session,
  onRequestDiscard
}) => {
  const currentItem = TimerEngine.getCurrentItem();
  const isSetup = Boolean(session.emergencyAwaitingSetup);
  const plannedSeconds = currentItem?.plannedDuration || 0;
  const elapsedSeconds = session.itemElapsedSeconds || 0;
  const remainingSeconds = plannedSeconds - elapsedSeconds;
  const graceRemaining = Math.max(0, (session.itemGraceGrantedSeconds || 0) - (session.itemGraceElapsedSeconds || 0));

  const [selectedUnit, setSelectedUnit] = useState<'minutes' | 'seconds'>('minutes');
  const [showNamesDialog, setShowNamesDialog] = useState<boolean>(false);
  const [eventNameDraft, setEventNameDraft] = useState<string>(
    session.eventName === 'Emergency Live Event' ? '' : session.eventName
  );
  const [sessionNameDraft, setSessionNameDraft] = useState<string>(
    !currentItem?.name || currentItem.name === 'Live Session' || currentItem.name === 'Next Session'
      ? ''
      : currentItem.name
  );
  const [setupError, setSetupError] = useState<string>('');
  const wasSetupRef = useRef<boolean>(isSetup);
  const sessionInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEventNameDraft(session.eventName === 'Emergency Live Event' ? '' : session.eventName);
  }, [session.eventName]);

  useEffect(() => {
    const nm = currentItem?.name || '';
    if (nm && nm !== 'Live Session' && nm !== 'Next Session') {
      setSessionNameDraft(nm);
    } else {
      setSessionNameDraft('');
    }
  }, [currentItem?.id]);

  // As soon as Spacebar / Start begins countdown from setup, automatically reveal the optional Event & Session box
  useEffect(() => {
    if (wasSetupRef.current && !isSetup) {
      setShowNamesDialog(true);
    }
    wasSetupRef.current = isSetup;
  }, [isSetup]);

  const setupMinutes = Math.floor(plannedSeconds / 60);
  const setupSeconds = plannedSeconds % 60;

  const adjustSetupUnit = (unit: 'minutes' | 'seconds', delta: number) => {
    setSetupError('');
    if (unit === 'minutes') {
      const nextMin = Math.max(0, Math.min(1440, setupMinutes + delta));
      const nextTotal = Math.min(86400, nextMin * 60 + setupSeconds);
      TimerEngine.setEmergencySetupDuration(nextTotal);
    } else {
      let nextSec = setupSeconds + delta;
      let nextMin = setupMinutes;
      if (nextSec >= 60) {
        nextMin += Math.floor(nextSec / 60);
        nextSec = nextSec % 60;
      } else if (nextSec < 0) {
        const borrow = Math.ceil(Math.abs(nextSec) / 60);
        if (nextMin >= borrow) {
          nextMin -= borrow;
          nextSec = (nextSec + borrow * 60) % 60;
        } else {
          nextSec = 0;
        }
      }
      const nextTotal = Math.max(0, Math.min(86400, nextMin * 60 + nextSec));
      TimerEngine.setEmergencySetupDuration(nextTotal);
    }
  };

  const adjustSetupTotal = (deltaSeconds: number) => {
    setSetupError('');
    const nextTotal = Math.max(0, Math.min(86400, plannedSeconds + deltaSeconds));
    TimerEngine.setEmergencySetupDuration(nextTotal);
  };

  const handleStartFromSetup = () => {
    if (plannedSeconds <= 0) {
      setSetupError('Set at least 00:01 using ↑/↓ arrows or quick buttons before pressing Spacebar.');
      return;
    }
    setSetupError('');
    TimerEngine.startEmergencySetupCountdown();
    DisplaySync.openDisplayWindow();
  };

  // Dedicated Keyboard Handler (Capture-friendly, respects active input focus)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if (isTyping) {
        if (e.key === 'Escape' || e.key === 'Enter') {
          target.blur();
          e.preventDefault();
        }
        return;
      }

      if (isSetup) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setSelectedUnit('minutes');
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setSelectedUnit('seconds');
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          adjustSetupUnit(selectedUnit, e.shiftKey ? 5 : 1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          adjustSetupUnit(selectedUnit, e.shiftKey ? -5 : -1);
        } else if (e.code === 'Space') {
          e.preventDefault();
          handleStartFromSetup();
        }
      } else {
        if (e.code === 'Space') {
          e.preventDefault();
          if (session.isPaused) TimerEngine.resumeTimer();
          else TimerEngine.pauseTimer();
        } else if (e.key === 'Enter' && session.emergencyLoopEnabled) {
          e.preventDefault();
          TimerEngine.advanceEmergencyLoopTurn();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  const derived = deriveTimerDisplayPhase({
    timerStatus: session.status,
    runMode: session.runMode,
    remainingSeconds,
    graceRemainingSeconds: graceRemaining,
    plannedDurationSeconds: plannedSeconds,
    overtimeSeconds: remainingSeconds < 0 ? Math.abs(remainingSeconds) : 0,
    timeUpHoldElapsedSeconds: session.timeUpHoldElapsedSeconds || 0,
    timeUpHoldTargetSeconds: session.timeUpHoldTargetSeconds ?? 5,
    isPaused: session.isPaused,
    eventConcluded: Boolean(session.isFinalHold || session.status === 'COMPLETED')
  });

  const isTimeUpPhase = derived.phase === 'TIME_UP_BLINK' || derived.phase === 'EXTRA_TIME_BLINK';
  const isRunningCountdown = !isSetup && !session.isPaused && derived.phase === 'COUNTDOWN';
  const stageBg = isTimeUpPhase
    ? 'bg-[#1A0404]'
    : isRunningCountdown
    ? 'bg-[#021A42]'
    : 'bg-black';

  const loopEnabled = Boolean(session.emergencyLoopEnabled);
  const loopMode = session.emergencyLoopMode || 'approval';
  const loopTurn = session.emergencyLoopTurnNumber || 1;

  const commitEventName = (val: string) => {
    setEventNameDraft(val);
    TimerEngine.updateEmergencyMetadata({
      eventName: val.trim() || 'Emergency Live Event'
    });
  };

  const commitSessionName = (val: string) => {
    setSessionNameDraft(val);
    TimerEngine.updateEmergencyMetadata({
      segmentName: val.trim() || 'Live Session'
    });
  };

  return (
    <div className={`min-h-[calc(100vh-4rem)] w-full ${stageBg} transition-colors duration-300 text-white flex flex-col justify-between px-4 sm:px-8 py-4 sm:py-6 rounded-none lg:rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden select-none`}>
      {/* TOP FREE SPACE BAR */}
      <header className="flex flex-wrap items-center justify-between gap-3 z-10 w-full">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-black uppercase tracking-wider border ${
            isSetup
              ? 'bg-white/10 border-white/25 text-amber-300'
              : isTimeUpPhase
              ? 'bg-red-950/90 border-red-500 text-red-200 animate-pulse'
              : session.isPaused
              ? 'bg-amber-950/60 border-amber-400/50 text-amber-200'
              : 'bg-emerald-950/60 border-emerald-400/40 text-emerald-300'
          }`}>
            <Zap className="w-3.5 h-3.5 fill-current" />
            <span>
              {isSetup
                ? 'SET TIME · PRESS SPACE TO START'
                : isTimeUpPhase
                ? 'TIME UP'
                : session.isPaused
                ? 'PAUSED'
                : 'EMERGENCY LIVE'}
            </span>
          </span>

          {loopEnabled && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/25 border border-blue-400/50 px-3 py-1.5 text-xs font-black uppercase tracking-wider text-blue-200">
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop {loopMode} · Turn #{loopTurn}</span>
            </span>
          )}
        </div>

        {/* Center Title Preview in Top Free Margin */}
        <div className="flex-1 min-w-[200px] text-center px-2">
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-300/80 truncate">
            {eventNameDraft.trim() || session.eventName}
          </div>
          <div className="text-lg sm:text-2xl font-black uppercase tracking-tight text-white truncate">
            {sessionNameDraft.trim() || (isSetup ? 'Ready to Time' : currentItem?.name || 'Live Session')}
          </div>
        </div>

        {/* Right Top Utility Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNamesDialog(v => !v)}
            className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/40 hover:bg-white/10 px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
            title="Edit optional Whole Event Name & Session Name"
          >
            <Edit3 className="w-3.5 h-3.5 text-amber-400" />
            <span>Names</span>
          </button>

          <button
            type="button"
            onClick={() => DisplaySync.openDisplayWindow()}
            className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/40 hover:bg-white/10 px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
          >
            <Tv className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">Stage Display</span>
          </button>

          <button
            type="button"
            onClick={() => TimerEngine.completeEvent()}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-white shadow-lg transition-colors"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>End Event</span>
          </button>
        </div>
      </header>

      {/* CENTER HERO: FULL-WIDTH INTERACTIVE 00:00 SETTER OR LIVE STAGE COUNTDOWN */}
      <main className="flex-1 flex flex-col items-center justify-center my-auto py-4 z-10 w-full">
        {isSetup ? (
          <div className="flex flex-col items-center justify-center w-full space-y-5">
            {/* Interactive Clickable MM : SS Matching Full-Width Video Proportion */}
            <div className="font-stage-timer font-black flex items-center justify-center select-none text-[clamp(5.5rem,23vw,36vh)] leading-[0.86] text-white">
              {/* MINUTES BLOCK */}
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  aria-label="Increase minutes"
                  onClick={() => { setSelectedUnit('minutes'); adjustSetupUnit('minutes', 1); }}
                  className="p-2 text-slate-400 hover:text-amber-300 transition-colors"
                >
                  <ChevronUp className="w-8 h-8 sm:w-10 sm:h-10" />
                </button>
                <button
                  type="button"
                  aria-label="Select minutes"
                  onClick={() => setSelectedUnit('minutes')}
                  className={`px-3 sm:px-5 rounded-3xl transition-all cursor-pointer ${
                    selectedUnit === 'minutes'
                      ? 'ring-2 ring-blue-400/80 bg-blue-500/10 text-white'
                      : 'text-slate-200 hover:bg-white/5'
                  }`}
                >
                  {String(setupMinutes).padStart(2, '0')}
                </button>
                <button
                  type="button"
                  aria-label="Decrease minutes"
                  onClick={() => { setSelectedUnit('minutes'); adjustSetupUnit('minutes', -1); }}
                  className="p-2 text-slate-400 hover:text-amber-300 transition-colors"
                >
                  <ChevronDown className="w-8 h-8 sm:w-10 sm:h-10" />
                </button>
              </div>

              <span className="mx-1 sm:mx-3 -translate-y-[0.05em] text-slate-300">:</span>

              {/* SECONDS BLOCK */}
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  aria-label="Increase seconds"
                  onClick={() => { setSelectedUnit('seconds'); adjustSetupUnit('seconds', 1); }}
                  className="p-2 text-slate-400 hover:text-amber-300 transition-colors"
                >
                  <ChevronUp className="w-8 h-8 sm:w-10 sm:h-10" />
                </button>
                <button
                  type="button"
                  aria-label="Select seconds"
                  onClick={() => setSelectedUnit('seconds')}
                  className={`px-3 sm:px-5 rounded-3xl transition-all cursor-pointer ${
                    selectedUnit === 'seconds'
                      ? 'ring-2 ring-blue-400/80 bg-blue-500/10 text-white'
                      : 'text-slate-200 hover:bg-white/5'
                  }`}
                >
                  {String(setupSeconds).padStart(2, '0')}
                </button>
                <button
                  type="button"
                  aria-label="Decrease seconds"
                  onClick={() => { setSelectedUnit('seconds'); adjustSetupUnit('seconds', -1); }}
                  className="p-2 text-slate-400 hover:text-amber-300 transition-colors"
                >
                  <ChevronDown className="w-8 h-8 sm:w-10 sm:h-10" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
              <span className="px-3 py-1 rounded-full bg-white/10 font-mono">
                Selected: <strong className="text-blue-300 uppercase">{selectedUnit}</strong> · Use ↑ / ↓ arrows (Shift = ±5) or ← / → to switch
              </span>
            </div>

            {setupError && (
              <p role="alert" className="rounded-xl border border-red-500/50 bg-red-950/60 px-4 py-2 text-xs font-bold text-red-200">
                {setupError}
              </p>
            )}
          </div>
        ) : (
          <div className="w-full flex flex-col items-center justify-center">
            <StageTimerDisplay derived={derived} variant="stage" className="w-full" />
            <div className="mt-2 text-xs sm:text-sm font-mono uppercase tracking-[0.2em] text-slate-300/80">
              {loopEnabled
                ? `Loop ${loopMode === 'continuous' ? 'Continuous' : 'Approval'} · Set ${formatSeconds(session.emergencyLoopDurationSeconds || plannedSeconds)} · Turn #${loopTurn}`
                : `Allocated ${formatSeconds(plannedSeconds)} · Total Elapsed ${formatSeconds(session.totalEventElapsedSeconds)}`}
            </div>
          </div>
        )}
      </main>

      {/* FLOATING NON-BLOCKING OPTIONAL EVENT / SESSION NAME DIALOG */}
      {showNamesDialog && (
        <div
          role="dialog"
          aria-label="Optional Event and Session Names"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 lg:left-auto lg:right-8 lg:translate-x-0 z-40 w-[min(92vw,380px)] rounded-2xl border border-blue-400/50 bg-[#091224]/95 backdrop-blur-md p-4 shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-blue-300">
                Event & Session Labels (Optional)
              </h3>
              <p className="text-[11px] text-slate-400">
                Timer keeps running live while you type. Press Enter when done.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNamesDialog(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white"
              title="Minimize box"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Whole Event Name (Optional)
              </label>
              <input
                type="text"
                value={eventNameDraft}
                onChange={e => commitEventName(e.target.value)}
                placeholder="e.g. Sunday Morning Service"
                maxLength={160}
                className="w-full rounded-xl border border-[#24395c] bg-[#050A14] px-3 py-2 text-xs font-bold text-white focus:border-blue-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Current Session Name (Optional)
              </label>
              <input
                ref={sessionInputRef}
                type="text"
                value={sessionNameDraft}
                onChange={e => commitSessionName(e.target.value)}
                placeholder="e.g. Praise & Worship, Testimonies"
                maxLength={160}
                autoFocus={!isSetup}
                className="w-full rounded-xl border border-[#24395c] bg-[#050A14] px-3 py-2 text-xs font-bold text-white focus:border-blue-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowNamesDialog(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-3 py-1.5 text-xs font-bold text-white"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Done (Spacebar Control Active)</span>
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM FREE SPACE CONTROL DOCK */}
      <footer className="z-10 w-full space-y-3 pt-2 border-t border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Quick Time Adjustments */}
          <div className="flex flex-wrap items-center gap-1.5">
            {isSetup ? (
              <>
                <button type="button" onClick={() => adjustSetupTotal(-300)} className="px-3 py-2 rounded-xl bg-white/5 hover:bg-red-950/60 border border-white/15 text-xs font-mono font-bold text-red-300">-5m</button>
                <button type="button" onClick={() => adjustSetupTotal(-60)} className="px-3 py-2 rounded-xl bg-white/5 hover:bg-red-950/60 border border-white/15 text-xs font-mono font-bold text-red-300">-1m</button>
                <button type="button" onClick={() => adjustSetupTotal(30)} className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-mono font-bold text-slate-200">+30s</button>
                <button type="button" onClick={() => adjustSetupTotal(60)} className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-mono font-bold text-white">+1m</button>
                <button type="button" onClick={() => adjustSetupTotal(300)} className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-mono font-bold text-white">+5m</button>
                <button type="button" onClick={() => adjustSetupTotal(600)} className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-mono font-bold text-white">+10m</button>
                <button
                  type="button"
                  onClick={() => TimerEngine.setEmergencySetupDuration(0)}
                  className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-400 hover:text-white inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>00:00</span>
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => TimerEngine.extendCurrentTime(-300)} className="px-3 py-2 rounded-xl bg-black/40 hover:bg-red-950/60 border border-red-500/30 text-xs font-mono font-bold text-red-300 inline-flex items-center gap-1"><Minus className="w-3 h-3" />5m</button>
                <button type="button" onClick={() => TimerEngine.extendCurrentTime(-60)} className="px-3 py-2 rounded-xl bg-black/40 hover:bg-red-950/60 border border-red-500/30 text-xs font-mono font-bold text-red-300 inline-flex items-center gap-1"><Minus className="w-3 h-3" />1m</button>
                <button type="button" onClick={() => TimerEngine.extendCurrentTime(60)} className="px-3 py-2 rounded-xl bg-black/40 hover:bg-white/15 border border-white/20 text-xs font-mono font-bold text-white inline-flex items-center gap-1"><Plus className="w-3 h-3" />1m</button>
                <button type="button" onClick={() => TimerEngine.extendCurrentTime(300)} className="px-3 py-2 rounded-xl bg-black/40 hover:bg-white/15 border border-white/20 text-xs font-mono font-bold text-white inline-flex items-center gap-1"><Plus className="w-3 h-3" />5m</button>
              </>
            )}
          </div>

          {/* LOOP MODE CONTROL (Testimony / Repeated Turn Mode) */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-black/50 border border-white/15 p-1.5">
            <button
              type="button"
              onClick={() => TimerEngine.configureEmergencyLoop({ enabled: !loopEnabled, mode: loopMode })}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black uppercase tracking-wider transition-all ${
                loopEnabled
                  ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.5)]'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
              title="Repeat the same timer duration across multiple speakers (e.g. Testimony 01:00)"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop: {loopEnabled ? 'ON' : 'OFF'}</span>
            </button>

            {loopEnabled && (
              <div className="flex items-center gap-1 rounded-xl bg-black/50 p-0.5 border border-white/10">
                <button
                  type="button"
                  onClick={() => TimerEngine.configureEmergencyLoop({ enabled: true, mode: 'approval' })}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                    loopMode === 'approval' ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
                  }`}
                  title="Flashes TIME UP at 00:00 until you click End Turn to restart"
                >
                  Approval
                </button>
                <button
                  type="button"
                  onClick={() => TimerEngine.configureEmergencyLoop({ enabled: true, mode: 'continuous' })}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                    loopMode === 'continuous' ? 'bg-emerald-500 text-black' : 'text-slate-300 hover:text-white'
                  }`}
                  title="Immediately restarts the loop duration upon reaching 00:00"
                >
                  Continuous
                </button>
              </div>
            )}
          </div>

          {/* PRIMARY LIVE ACTION BUTTONS */}
          <div className="flex flex-wrap items-center gap-2">
            {isSetup ? (
              <button
                type="button"
                onClick={handleStartFromSetup}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-6 py-2.5 text-sm font-black uppercase tracking-wider text-white shadow-[0_0_25px_rgba(37,99,235,0.5)] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Timer (Space)</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => (session.isPaused ? TimerEngine.resumeTimer() : TimerEngine.pauseTimer())}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-all"
                >
                  {session.isPaused ? <Play className="w-4 h-4 fill-current text-emerald-400" /> : <Pause className="w-4 h-4 fill-current text-amber-300" />}
                  <span>{session.isPaused ? 'Resume (Space)' : 'Pause (Space)'}</span>
                </button>

                {loopEnabled && (
                  <button
                    type="button"
                    onClick={() => TimerEngine.advanceEmergencyLoopTurn()}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider transition-all shadow-lg ${
                      isTimeUpPhase
                        ? 'bg-amber-500 hover:bg-amber-400 text-black animate-pulse'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>End Turn & Restart Loop</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => TimerEngine.prepareNextEmergencySetup()}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-black transition-all"
                >
                  <Zap className="w-4 h-4 fill-current" />
                  <span>Next Activity (00:00)</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onRequestDiscard}
              className="rounded-xl border border-red-500/40 bg-red-950/30 hover:bg-red-950/60 px-3 py-2.5 text-xs font-bold text-red-300 transition-colors"
            >
              Discard
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
