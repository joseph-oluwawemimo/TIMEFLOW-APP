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
      className={`min-h-screen text-white flex flex-col justify-between p-6 sm:p-10 select-none relative overflow-hidden font-sans ${
        isTransparent ? 'bg-transparent' : 'bg-[#060A14]'
      }`}
    >
      {/* Ambient background glow */}
      {!isTransparent && (
        <>
          <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-blue-600/5 blur-[120px] rounded-full" />
          {isEndingSoon && (
            <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-amber-500/10 blur-[140px] rounded-full" />
          )}
          {isTimeUp && (
            <div className="pointer-events-none absolute inset-0 bg-red-600/10 animate-pulse" />
          )}
        </>
      )}

      {/* TOP HEADER BAR (Directly matching App Full Display) */}
      <header className="flex items-center justify-between relative z-10 w-full">
        {/* Left: Brand + PUBLIC DISPLAY subtitle */}
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-[#2563EB] flex items-center justify-center shadow-lg shadow-blue-600/30 overflow-hidden">
            <img src={brandIcon} alt="TIMEFLOW" className="h-7 w-7 object-contain" />
          </div>
          <div>
            <div className="text-base sm:text-lg font-black tracking-tight text-white leading-none">
              TIMEFLOW
            </div>
            <div className="mt-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.24em] text-blue-400">
              PUBLIC DISPLAY
            </div>
          </div>
        </div>

        {/* Center: Event Title with Amber Underline Accent */}
        <div className="text-center">
          <div data-tf-event-title className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.2em] text-slate-300">
            {eventTitle || 'SUNDAY SERVICE'}
          </div>
          <div className="w-10 h-[2.5px] bg-[#F5B034] rounded-full mx-auto mt-1.5 shadow-[0_0_8px_rgba(245,176,52,0.6)]" />
        </div>

        {/* Right: Broadcast Status Tag / Live indicator */}
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shadow-[0_0_10px_#22C55E] animate-pulse" />
          <span className="text-slate-300 text-xs font-bold font-mono uppercase tracking-wider">LIVE FEED</span>
        </div>
      </header>

      {/* CENTER HERO SECTION */}
      <main className="flex-1 flex flex-col items-center justify-center text-center my-auto py-6 sm:py-8 relative z-10 w-full">
        {/* Status Pill Badge — Middle Centered */}
        <div className={`text-xs sm:text-sm md:text-base font-black uppercase tracking-[0.24em] mb-4 sm:mb-6 ${statusBadgeColor}`}>
          {statusBadgeText}
        </div>

        {/* 1. TOP: Title & Local Time Side-by-Side — Middle Centered */}
        <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-8 md:gap-10 max-w-7xl px-4 z-10 mb-2 sm:mb-4">
          <h1 data-tf-title className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black uppercase tracking-tight text-white font-condensed leading-none drop-shadow-md text-center max-w-4xl">
            {currentSegmentName || 'PRAISE & WORSHIP'}
          </h1>

          <div className="min-w-[180px] sm:min-w-[200px] rounded-2xl border border-white/15 bg-white/[0.04] px-5 py-3.5 sm:px-6 sm:py-4 text-center shadow-xl backdrop-blur-sm">
            <div className="text-[10px] sm:text-xs font-black uppercase tracking-[0.24em] text-slate-400">Local time</div>
            <div className="mt-1 sm:mt-1.5 whitespace-nowrap font-mono text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-white">
              {currentTimeStr || eventClockTime || '09:42 AM'}
            </div>
            <div className="mt-1 sm:mt-1.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.16em] text-blue-400">Current clock</div>
          </div>
        </div>

        {/* 2. MIDDLE: Giant Timer Numerals in Craze Font — Fully Centralized */}
        <div className="my-2 sm:my-4 flex items-center justify-center w-full">
          <CrazeTimerDisplay derived={derived} variant="obs-full" useAppearanceVar />
        </div>

        {/* 3. BOTTOM: Up Next Subtitle — Down Below, Middle Centered */}
        {nextSegmentName && (
          <div className="flex items-center justify-center gap-2 mt-4 sm:mt-6 text-sm sm:text-lg md:text-xl uppercase tracking-wider text-center">
            <span className="text-slate-400 font-bold">NEXT</span>
            <span className="text-white font-black font-condensed text-base sm:text-xl md:text-2xl">
              {nextSegmentName}
            </span>
          </div>
        )}
      </main>

      {/* BOTTOM FOOTER BAR (Matching App Full Display) */}
      <footer className="flex items-center justify-between text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] relative z-10 text-slate-400 pt-4">
        {/* Left: EVENT LIVE indicator */}
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shadow-[0_0_10px_#22C55E] animate-pulse" />
          <span className="text-slate-300">EVENT LIVE</span>
        </div>

        {/* Right: Controlled By TIMEFLOW */}
        <div className="text-slate-500 font-mono text-[9px] sm:text-[10px] tracking-[0.2em]">
          CONTROLLED BY TIMEFLOW
        </div>
      </footer>
    </div>
  );
};
