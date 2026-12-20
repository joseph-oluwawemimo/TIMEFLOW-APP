import React, { useState, useEffect } from 'react';
import { Maximize2, Minimize2, Clock } from 'lucide-react';
import { DisplaySync } from '../../services/displaySync';
import { DisplaySyncMessage, DisplayMode } from '../../types';
import { formatDurationHuman } from '../../utils/timeFormatters';
import { brandIcon as logoImg } from '../../assets/branding';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';

export const PublicDisplayView: React.FC = () => {
  const [displayState, setDisplayState] = useState<DisplaySyncMessage | null>(null);
  const [mode, setMode] = useState<DisplayMode>('programme');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const unsub = DisplaySync.subscribe((msg) => {
      setDisplayState(msg);
    });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      unsub();
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  if (!displayState || (displayState.timerStatus === 'UPCOMING' && displayState.plannedDurationSeconds === 0 && displayState.currentSegmentName === 'Programme Idle')) {
    return (
      <div className="min-h-screen bg-[#0B1220] flex flex-col items-center justify-center text-center p-8 space-y-4">
        <img src={logoImg} alt="TIMEFLOW" className="h-12 object-contain animate-pulse" />
        <h2 className="text-xl font-bold text-slate-300">Public Display Standby</h2>
        <p className="text-sm text-slate-500 max-w-md">
          Waiting for live broadcast signal from the TIMEFLOW control room. Start an event to project the programme.
        </p>
      </div>
    );
  }

  const {
    eventTitle,
    currentSegmentName,
    currentSegmentType,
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
    nextSegmentDurationSeconds,
    upcomingSegments,
    eventClockTime
  } = displayState;

  const derived = deriveTimerDisplayPhase({
    timerStatus,
    runMode,
    remainingSeconds,
    graceRemainingSeconds,
    plannedDurationSeconds,
    overtimeSeconds,
    timeUpHoldElapsedSeconds,
    timeUpHoldTargetSeconds,
    isPaused: displayState.isPaused || timerStatus === 'PAUSED' || timerStatus === 'HOLD',
    eventConcluded
  });

  const isTimeUp = derived.phase === 'TIME_UP_BLINK' || derived.phase === 'EXTRA_TIME_BLINK' || derived.phase === 'END_OF_EVENT';
  const isGrace = derived.phase === 'GRACE';
  const isWarning = derived.phase === 'TIME_UP_IN';
  const isFinalMinute = remainingSeconds > 0 && remainingSeconds <= 60;
  const isLiveCountdown = derived.phase === 'COUNTDOWN' && timerStatus !== 'UPCOMING' && !displayState.isPaused;

  return (
    <div className={`min-h-screen flex flex-col justify-between p-6 sm:p-10 select-none transition-colors duration-300 ${
      isTimeUp
        ? 'bg-[#1A0404] text-red-50'
        : isGrace
        ? 'bg-[#181104] text-[#F5B942]'
        : isWarning
        ? 'bg-[#161004] text-amber-50'
        : isLiveCountdown
        ? 'bg-[#021A42] text-white'
        : 'bg-black text-slate-100'
    }`}>
      {/* Top Stage Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <img src={logoImg} alt="TIMEFLOW" className="h-8 sm:h-10 object-contain" />
          <div className="h-5 w-[1px] bg-white/20" />
          <h1 className="text-sm sm:text-lg font-bold tracking-wider uppercase text-slate-300">
            {eventTitle}
          </h1>
        </div>

        <div className="flex items-center gap-4 font-mono text-sm sm:text-base text-slate-300">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-400" />
            <span>{eventClockTime}</span>
          </div>

          {/* Mode Selector */}
          <div className="hidden sm:flex items-center bg-black/40 rounded-lg p-0.5 text-xs">
            {(['programme', 'timer', 'full_schedule', 'minimal'] as DisplayMode[]).map(m => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-2.5 py-1 rounded capitalize font-sans ${
                  mode === m ? 'bg-blue-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.replace('_', ' ')}
              </button>
            ))}
          </div>

          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* CENTER STAGE CONTENT */}
      <div className="flex-1 flex flex-col justify-center items-center text-center my-auto py-8">
        {/* CURRENT SEGMENT TITLE */}
        {mode !== 'minimal' && derived.phase !== 'END_OF_EVENT' && (
          <div className="space-y-2 mb-6 max-w-4xl">
            {currentSegmentType === 'transition' && (
              <div className="text-xs sm:text-base font-bold font-mono tracking-widest text-blue-400 uppercase">
                Transition & Movement
              </div>
            )}
            <h2 className={`font-black tracking-tight leading-tight transition-all ${
              isFinalMinute || isTimeUp ? 'text-2xl sm:text-4xl text-slate-300' : 'text-4xl sm:text-7xl text-white'
            }`}>
              {currentSegmentName}
            </h2>
          </div>
        )}

        {/* GIANT AUDIENCE COUNTDOWN (Craze Display Font) */}
        <div className="my-auto w-full flex justify-center">
          <CrazeTimerDisplay derived={derived} variant="stage" />
        </div>

        {/* Context caption */}
        {mode !== 'minimal' && derived.phase !== 'END_OF_EVENT' && (
          <div className="text-sm sm:text-xl font-mono text-slate-400 uppercase tracking-widest mt-4">
            {isGrace
              ? 'Additional Authorized Time'
              : isTimeUp
              ? 'Allocated Period Concluded'
              : isWarning
              ? 'Final Seconds to Time Up'
              : `Allocated: ${formatDurationHuman(plannedDurationSeconds)}`}
          </div>
        )}
      </div>

      {/* FOOTER: UP NEXT OR FULL TIMELINE */}
      <div className="border-t border-white/10 pt-4">
        {mode === 'full_schedule' ? (
          <div className="flex items-center justify-center gap-6 overflow-x-auto text-xs sm:text-sm font-mono text-slate-400 py-1">
            <span className="font-bold text-white">Programme Timeline:</span>
            {upcomingSegments.map((seg, idx) => (
              <span key={idx} className="flex items-center gap-2">
                <span className="text-slate-500">→</span>
                <span className="text-slate-300">{seg.name}</span>
                <span className="text-slate-500">({formatDurationHuman(seg.duration)})</span>
              </span>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-between text-sm sm:text-xl font-medium text-slate-300">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 uppercase tracking-wider text-xs sm:text-sm">Up Next:</span>
              <strong className="text-white text-base sm:text-2xl">
                {nextSegmentName || 'Conclusion'}
              </strong>
            </div>

            {nextSegmentDurationSeconds && (
              <span className="font-mono text-slate-400 text-xs sm:text-base">
                {formatDurationHuman(nextSegmentDurationSeconds)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
