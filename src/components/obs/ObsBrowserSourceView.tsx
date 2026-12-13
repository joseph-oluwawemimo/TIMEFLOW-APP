import React, { useState, useEffect } from 'react';
import { DisplaySync } from '../../services/displaySync';
import { DisplaySyncMessage } from '../../types';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';

export const ObsBrowserSourceView: React.FC = () => {
  const [syncState, setSyncState] = useState<DisplaySyncMessage | null>(null);

  useEffect(() => {
    // Force transparent body background for OBS overlay
    document.documentElement.style.backgroundColor = 'transparent';
    document.body.style.backgroundColor = 'transparent';

    const unsub = DisplaySync.subscribe((msg) => {
      setSyncState(msg);
    });

    return () => {
      unsub();
      document.documentElement.style.backgroundColor = '';
      document.body.style.backgroundColor = '';
    };
  }, []);

  if (!syncState || (syncState.timerStatus === 'UPCOMING' && syncState.plannedDurationSeconds === 0 && syncState.currentSegmentName === 'Programme Idle')) {
    return (
      <div className="p-4 text-white font-mono text-sm bg-black/60 rounded-xl inline-block backdrop-blur border border-white/20">
        TIMEFLOW OBS STANDBY
      </div>
    );
  }

  const {
    eventTitle,
    currentSegmentName,
    timerStatus,
    remainingSeconds,
    graceRemainingSeconds,
    plannedDurationSeconds,
    overtimeSeconds = (remainingSeconds < 0 ? Math.abs(remainingSeconds) : 0),
    timeUpHoldElapsedSeconds,
    timeUpHoldTargetSeconds,
    runMode,
    eventConcluded
  } = syncState;

  const derived = deriveTimerDisplayPhase({
    timerStatus,
    runMode,
    remainingSeconds,
    graceRemainingSeconds,
    plannedDurationSeconds,
    overtimeSeconds,
    timeUpHoldElapsedSeconds,
    timeUpHoldTargetSeconds,
    isPaused: syncState.isPaused || timerStatus === 'PAUSED' || timerStatus === 'HOLD',
    eventConcluded
  });

  const isTimeUp = derived.phase === 'TIME_UP_BLINK' || derived.phase === 'EXTRA_TIME_BLINK' || derived.phase === 'END_OF_EVENT';
  const isGrace = derived.phase === 'GRACE';
  const isWarning = derived.phase === 'TIME_UP_IN';

  return (
    <div className="p-4 bg-transparent select-none inline-block">
      <div
        className={`inline-flex items-center gap-4 px-6 py-3 rounded-2xl shadow-2xl backdrop-blur-md border transition-all duration-300 ${
          isTimeUp
            ? 'bg-red-950/85 border-red-500/80 text-white'
            : isGrace
            ? 'bg-amber-950/85 border-amber-500/80 text-amber-300'
            : isWarning
            ? 'bg-amber-950/80 border-amber-500/60 text-amber-200'
            : 'bg-[#0B1220]/85 border-white/20 text-white'
        }`}
      >
        <div className="space-y-0.5">
          <div data-tf-event-title className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400 truncate max-w-[240px]">
            {eventTitle}
          </div>
          <div data-tf-title className="text-base font-black tracking-tight text-white truncate max-w-[280px]">
            {derived.phase === 'END_OF_EVENT' ? 'END OF EVENT' : currentSegmentName}
          </div>
        </div>

        <div className="h-8 w-[1px] bg-white/20" />

        <div className="text-right">
          <CrazeTimerDisplay derived={derived} variant="obs-compact" useAppearanceVar />
          <div className="text-[9px] font-mono font-bold text-slate-300 uppercase tracking-widest mt-0.5">
            {derived.headline}
          </div>
        </div>
      </div>
    </div>
  );
};
