import React, { useState, useEffect } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { DisplaySync } from '../../services/displaySync';
import { DisplaySyncMessage } from '../../types';
import { brandIcon } from '../../assets/branding';
import { TransitionAnimation } from '../common/BrandAnimation';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';

export const FullScreenPresentationView: React.FC = () => {
  const [syncState, setSyncState] = useState<DisplaySyncMessage | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [currentTimeStr, setCurrentTimeStr] = useState<string>('');
  const [fullscreenError, setFullscreenError] = useState('');

  useEffect(() => {
    const unsub = DisplaySync.subscribe((msg) => {
      setSyncState(msg);
    });

    const updateClock = () => {
      const now = new Date();
      setCurrentTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }));
    };
    updateClock();
    const clockInterval = setInterval(updateClock, 1000);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    const handleFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('keydown', handleKey);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      unsub();
      clearInterval(clockInterval);
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      setFullscreenError('');
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch (error) {
      console.error('TIMEFLOW stage display could not change fullscreen mode:', error);
      setFullscreenError('Fullscreen could not open. Use the browser fullscreen control.');
    }
  };

  if (!syncState || (syncState.timerStatus === 'UPCOMING' && syncState.plannedDurationSeconds === 0 && syncState.currentSegmentName === 'Programme Idle')) {
    return (
      <div className="min-h-screen bg-[#060A14] flex flex-col items-center justify-center text-center p-8 space-y-6 text-white select-none">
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
  const stageBgClass = isTimeUp || derived.phase === 'END_OF_EVENT'
    ? 'bg-[#1A0404]'
    : isEndingSoon || isGrace
    ? 'bg-[#120D03]'
    : isLiveCountdown
    ? 'bg-[#021A42]'
    : 'bg-black';

  // Status Badge Text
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
    : timerStatus === 'UPCOMING'
    ? 'READY'
    : 'ON TIME';

  const statusBadgeColor = isTimeUp || derived.phase === 'END_OF_EVENT'
    ? 'text-[#FF2424]'
    : isEndingSoon || isGrace
    ? 'text-[#F5B034]'
    : isPaused
    ? 'text-amber-400'
    : timerStatus === 'UPCOMING'
    ? 'text-blue-400'
    : 'text-[#22C55E]';

  return (
    <div className={`min-h-screen ${stageBgClass} transition-colors duration-300 text-white flex flex-col justify-between px-4 sm:px-8 py-4 sm:py-6 select-none relative overflow-hidden font-sans`}>
      <TransitionAnimation source="display" />
      {isTimeUp && (
        <div className="pointer-events-none absolute inset-0 bg-red-600/10 animate-pulse" />
      )}

      {/* TOP FREE SPACE: Brand, Event Title, Activity Name, Local Time */}
      <header className="flex flex-wrap items-center justify-between gap-3 relative z-10 w-full">
        {/* Left: Brand + Status */}
        <div className="flex items-center gap-3">
          <img src={brandIcon} alt="TIMEFLOW" className="h-8 w-8 object-contain" />
          <div>
            <div data-tf-event-title className="text-xs sm:text-sm font-black uppercase tracking-[0.18em] text-slate-200 leading-none">
              {eventTitle || 'TIMEFLOW'}
            </div>
            <div className={`mt-1 text-[10px] font-extrabold uppercase tracking-[0.22em] ${statusBadgeColor}`}>
              {syncState.emergencyLoopEnabled
                ? `${statusBadgeText} · LOOP TURN #${syncState.emergencyLoopTurnNumber || 1}`
                : statusBadgeText}
            </div>
          </div>
        </div>

        {/* Center: Current Segment Title sitting cleanly in top free space */}
        <div className="flex-1 min-w-[200px] text-center px-2">
          <h1 data-tf-title className="text-xl sm:text-3xl md:text-4xl font-black uppercase tracking-tight text-white leading-tight truncate">
            {currentSegmentName || 'Programme Standby'}
          </h1>
        </div>

        {/* Right: Compact Local Clock + Fullscreen */}
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-white/15 bg-black/30 px-3.5 py-1.5 text-right backdrop-blur-sm">
            <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-slate-400">Local Time</div>
            <div className="whitespace-nowrap font-mono text-base sm:text-lg font-black text-white">
              {currentTimeStr || eventClockTime || '--:--'}
            </div>
          </div>
          <button
            onClick={toggleFullscreen}
            className="rounded-xl border border-white/15 bg-black/30 p-2.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
        </div>
      </header>
      {fullscreenError && <p role="alert" className="relative z-10 text-center text-sm text-red-300">{fullscreenError}</p>}

      {/* CENTER HERO SECTION: Giant Full-Width Timer Numerals Dominating Viewport */}
      <main className="flex-1 flex flex-col items-center justify-center text-center relative z-10 w-full min-h-0">
        <div className="flex items-center justify-center w-full">
          <CrazeTimerDisplay derived={derived} variant="stage" useAppearanceVar />
        </div>
      </main>

      {/* BOTTOM FREE SPACE: Status Indicator, Up Next & Branding */}
      <footer className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold uppercase tracking-[0.16em] relative z-10 text-slate-300 pt-2">
        {/* Left: Dynamic status indicator */}
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${
            timerStatus === 'ACTIVE' || timerStatus === 'WARNING' || timerStatus === 'TIME_UP' || timerStatus === 'GRACE'
              ? 'bg-[#22C55E] shadow-[0_0_10px_#22C55E] animate-pulse'
              : timerStatus === 'PAUSED' || timerStatus === 'HOLD'
              ? 'bg-amber-400'
              : 'bg-slate-500'
          }`} />
          <span className="text-slate-200">
            {timerStatus === 'ACTIVE' || timerStatus === 'WARNING' || timerStatus === 'TIME_UP' || timerStatus === 'GRACE'
              ? 'EVENT LIVE'
              : timerStatus === 'PAUSED' || timerStatus === 'HOLD'
              ? 'EVENT PAUSED'
              : timerStatus === 'COMPLETED'
              ? 'EVENT CONCLUDED'
              : 'READY'}
          </span>
        </div>

        {/* Center: Up Next */}
        {nextSegmentName && derived.phase !== 'END_OF_EVENT' && (
          <div className="flex items-center gap-2 text-xs sm:text-base uppercase tracking-wider text-center">
            <span className="text-slate-400 font-bold">NEXT:</span>
            <span className="text-white font-black">{nextSegmentName}</span>
          </div>
        )}

        {/* Right: Controlled By TIMEFLOW */}
        <div className="text-slate-400/80 font-mono text-[10px] tracking-[0.2em]">
          TIMEFLOW STAGE
        </div>
      </footer>
    </div>
  );
};

