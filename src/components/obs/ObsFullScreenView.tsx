import React, { useState, useEffect } from 'react';
import { DisplaySync } from '../../services/displaySync';
import { DisplaySyncMessage } from '../../types';
import { brandIcon } from '../../assets/branding';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';

export const ObsFullScreenView: React.FC = () => {
  const [syncState, setSyncState] = useState<DisplaySyncMessage | null>(null);
  const [currentTimeStr, setCurrentTimeStr] = useState<string>('');
  const [isTransparent, setIsTransparent] = useState<boolean>(false);

  useEffect(() => {
    // Check if background transparency was requested via query param e.g. ?transparent=1
    const params = new URLSearchParams(window.location.search);
    const transparentRequested = params.get('transparent') === '1';
    setIsTransparent(transparentRequested);

    if (transparentRequested) {
      document.documentElement.style.backgroundColor = 'transparent';
      document.body.style.backgroundColor = 'transparent';
    }

    const unsub = DisplaySync.subscribe((msg) => {
      setSyncState(msg);
    });

    const updateClock = () => {
      const now = new Date();
      setCurrentTimeStr(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
      );
    };
    updateClock();
    const clockInterval = setInterval(updateClock, 1000);

    return () => {
      unsub();
      clearInterval(clockInterval);
      document.documentElement.style.backgroundColor = '';
      document.body.style.backgroundColor = '';
    };
  }, []);

  if (!syncState || (syncState.timerStatus === 'UPCOMING' && syncState.plannedDurationSeconds === 0 && syncState.currentSegmentName === 'Programme Idle')) {
    return (
      <div className="min-h-screen bg-[#060A14] flex flex-col items-center justify-center text-center p-8 space-y-6 text-white select-none font-sans">
        <div className="relative">
          <div className="absolute -inset-4 bg-blue-500/20 rounded-full blur-xl animate-pulse" />
          <img src={brandIcon} alt="TIMEFLOW" className="h-16 w-16 relative object-contain rounded-xl" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white font-condensed uppercase">
            PUBLIC DISPLAY STANDBY
          </h1>
          <p className="text-slate-400 text-sm max-w-md">
            Signal Standby. Start or resume an event in the TIMEFLOW control room to begin timing.
          </p>
        </div>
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
    overtimeSeconds,
    timeUpHoldElapsedSeconds,
    timeUpHoldTargetSeconds,
    runMode,
    eventConcluded,
    nextSegmentName,
    eventClockTime
  } = syncState;

  const isPaused = timerStatus === 'PAUSED' || timerStatus === 'HOLD' || Boolean(syncState.isPaused);
  const derived = deriveTimerDisplayPhase({
    timerStatus,
    runMode,
    remainingSeconds,
    graceRemainingSeconds,
    plannedDurationSeconds,
    overtimeSeconds,
    timeUpHoldElapsedSeconds,
    timeUpHoldTargetSeconds,
    isPaused,
    eventConcluded
  });

  const isTimeUp = derived.phase === 'TIME_UP_BLINK' || derived.phase === 'EXTRA_TIME_BLINK';
  const isGrace = derived.phase === 'GRACE';
  const isEndingSoon = derived.phase === 'TIME_UP_IN';
  const isLiveCountdown = derived.phase === 'COUNTDOWN' && timerStatus !== 'UPCOMING' && !isPaused;
  const obsBgClass = isTransparent
    ? 'bg-transparent'
    : isTimeUp || derived.phase === 'END_OF_EVENT'
    ? 'bg-[#1A0404]'
    : isEndingSoon || isGrace
    ? 'bg-[#120D03]'
    : isLiveCountdown
    ? 'bg-[#021A42]'
    : 'bg-black';

  const statusBadgeText = derived.phase === 'END_OF_EVENT'
    ? 'END OF EVENT'
    : derived.phase === 'EXTRA_TIME_BLINK'
    ? 'EXTRA TIME USED'
    : derived.phase === 'TIME_UP_BLINK'
    ? 'TIME UP'
    : derived.phase === 'TIME_UP_IN'
    ? 'WRAPPING UP'
    : isGrace
    ? 'GRACE PERIOD'
    : isPaused
    ? 'PAUSED'
    : 'ON TIME';

  const statusBadgeColor = isTimeUp || derived.phase === 'END_OF_EVENT'
    ? 'text-[#FF2424]'
    : isEndingSoon || isGrace
    ? 'text-[#F5B034]'
    : isPaused
    ? 'text-amber-400'
    : 'text-[#22C55E]';

  return (
    <div
      className={`min-h-screen text-white flex flex-col justify-between px-4 sm:px-8 py-4 sm:py-6 select-none relative overflow-hidden font-sans transition-colors duration-300 ${obsBgClass}`}
    >
      {!isTransparent && isTimeUp && (
        <div className="pointer-events-none absolute inset-0 bg-red-600/10 animate-pulse" />
      )}

      {/* TOP FREE SPACE: Brand, Event Title, Activity Name, Local Clock */}
      <header className="flex flex-wrap items-center justify-between gap-3 relative z-10 w-full">
        <div className="flex items-center gap-3">
          <img src={brandIcon} alt="TIMEFLOW" className="h-8 w-8 object-contain" />
          <div>
            <div data-tf-event-title className="text-xs sm:text-sm font-black uppercase tracking-[0.18em] text-slate-200 leading-none">
              {eventTitle || 'TIMEFLOW'}
            </div>
            <div className={`mt-1 text-[10px] font-extrabold uppercase tracking-[0.22em] ${statusBadgeColor}`}>
              {statusBadgeText}
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-[200px] text-center px-2">
          <h1 data-tf-title className="text-xl sm:text-3xl md:text-4xl font-black uppercase tracking-tight text-white leading-tight truncate">
            {currentSegmentName || 'PRAISE & WORSHIP'}
          </h1>
        </div>

        <div className="rounded-xl border border-white/15 bg-black/30 px-3.5 py-1.5 text-right backdrop-blur-sm">
          <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-slate-400">Local Time</div>
          <div className="whitespace-nowrap font-mono text-base sm:text-lg font-black text-white">
            {currentTimeStr || eventClockTime || '--:--'}
          </div>
        </div>
      </header>

      {/* CENTER HERO SECTION: Giant Full-Width Countdown */}
      <main className="flex-1 flex flex-col items-center justify-center text-center relative z-10 w-full min-h-0">
        <div className="flex items-center justify-center w-full">
          <CrazeTimerDisplay derived={derived} variant="obs-full" useAppearanceVar />
        </div>
      </main>

      {/* BOTTOM FREE SPACE */}
      <footer className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold uppercase tracking-[0.16em] relative z-10 text-slate-300 pt-2">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shadow-[0_0_10px_#22C55E] animate-pulse" />
          <span className="text-slate-200">LIVE FEED</span>
        </div>

        {nextSegmentName && derived.phase !== 'END_OF_EVENT' && (
          <div className="flex items-center gap-2 text-xs sm:text-base uppercase tracking-wider text-center">
            <span className="text-slate-400 font-bold">NEXT:</span>
            <span className="text-white font-black">{nextSegmentName}</span>
          </div>
        )}

        <div className="text-slate-400/80 font-mono text-[10px] tracking-[0.2em]">
          CONTROLLED BY TIMEFLOW
        </div>
      </footer>
    </div>
  );
};
