import React, { useEffect, useRef, useState } from 'react';

interface FlipCardModuleProps {
  label: 'HR' | 'MIN' | 'SEC';
  value: string;
  isOvertime: boolean;
  isPaused: boolean;
  isGrace: boolean;
  compact?: boolean;
}

const FlipCardModule: React.FC<FlipCardModuleProps> = ({
  label,
  value,
  isOvertime,
  isPaused,
  isGrace,
  compact = false
}) => {
  const [currentVal, setCurrentVal] = useState(value);
  const [prevVal, setPrevVal] = useState(value);
  const [isFlipping, setIsFlipping] = useState(false);
  const animTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (value !== currentVal) {
      setPrevVal(currentVal);
      setCurrentVal(value);
      setIsFlipping(true);

      if (animTimeoutRef.current) {
        window.clearTimeout(animTimeoutRef.current);
      }
      animTimeoutRef.current = window.setTimeout(() => {
        setIsFlipping(false);
        setPrevVal(value);
      }, 340);
    }
  }, [value, currentVal]);

  useEffect(() => {
    return () => {
      if (animTimeoutRef.current) {
        window.clearTimeout(animTimeoutRef.current);
      }
    };
  }, []);

  const numColorClass = isOvertime
    ? 'text-red-400 drop-shadow-[0_0_16px_rgba(239,68,68,0.5)]'
    : isGrace || isPaused
    ? 'text-amber-300 drop-shadow-[0_0_14px_rgba(245,158,11,0.4)]'
    : 'text-[#F1F3F7]';

  const cardBorderClass = isOvertime
    ? 'border-red-900/60 shadow-[0_10px_35px_rgba(239,68,68,0.2)]'
    : isGrace || isPaused
    ? 'border-amber-900/50 shadow-[0_10px_30px_rgba(245,158,11,0.15)]'
    : 'border-neutral-800/90 shadow-[0_14px_35px_rgba(0,0,0,0.7)]';

  return (
    <div className="flex-1 flex flex-col items-center min-w-0">
      <div
        className={`flip-clock-perspective relative w-full aspect-[0.88] max-w-[240px] rounded-2xl sm:rounded-3xl bg-[#131417] border ${cardBorderClass} overflow-hidden select-none transition-colors duration-300`}
      >
        {/* Module Header Label (HR / MIN / SEC) */}
        <div className="absolute top-2 left-3 sm:top-3 sm:left-4 z-20 pointer-events-none">
          <span className="text-[10px] sm:text-xs font-black tracking-widest text-[#717583] uppercase">
            {label}
          </span>
        </div>

        {/* Realistic Lateral Hinge Notches (Left & Right) */}
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 sm:w-1.5 h-3.5 sm:h-5 bg-[#0a0a0c] rounded-r-full z-30 shadow-inner" />
        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1 sm:w-1.5 h-3.5 sm:h-5 bg-[#0a0a0c] rounded-l-full z-30 shadow-inner" />

        {/* Central Split Seam Divider */}
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] sm:h-[3px] bg-[#090a0c] z-30 border-t border-black/80 border-b border-white/10 shadow-[0_2px_4px_rgba(0,0,0,0.85)]" />

        {/* 1. BACKGROUND TOP HALF: Displays NEW value */}
        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-[#1b1c22] via-[#16171b] to-[#121316] overflow-hidden flex items-end justify-center">
          <div className="absolute top-0 inset-x-0 h-[200%] flex items-center justify-center">
            <span
              className={`font-mono font-black tabular-nums tracking-[-0.03em] ${numColorClass} ${
                compact
                  ? 'text-4xl sm:text-5xl md:text-6xl'
                  : 'text-5xl sm:text-7xl md:text-8xl lg:text-9xl'
              }`}
            >
              {currentVal}
            </span>
          </div>
          {/* Subtle top flap highlight & glass sheen */}
          <div className="absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/[0.07] to-transparent pointer-events-none" />
        </div>

        {/* 2. BACKGROUND BOTTOM HALF: Displays OLD value while flipping, or NEW value when at rest */}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-[#101114] via-[#141519] to-[#17181e] overflow-hidden flex items-start justify-center shadow-inner">
          <div className="absolute bottom-0 inset-x-0 h-[200%] flex items-center justify-center">
            <span
              className={`font-mono font-black tabular-nums tracking-[-0.03em] ${numColorClass} ${
                compact
                  ? 'text-4xl sm:text-5xl md:text-6xl'
                  : 'text-5xl sm:text-7xl md:text-8xl lg:text-9xl'
              }`}
            >
              {isFlipping ? prevVal : currentVal}
            </span>
          </div>
          {/* Subtle bottom shadow from center divider */}
          <div className="absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-black/50 to-transparent pointer-events-none" />
        </div>

        {/* 3. ANIMATED FLIPPING TOP FLAP (Falls downward) */}
        {isFlipping && (
          <div className="flip-card-anim-top absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-[#1b1c22] via-[#16171b] to-[#121316] overflow-hidden z-20">
            <div className="absolute top-0 inset-x-0 h-[200%] flex items-center justify-center">
              <span
                className={`font-mono font-black tabular-nums tracking-[-0.03em] ${numColorClass} ${
                  compact
                    ? 'text-4xl sm:text-5xl md:text-6xl'
                    : 'text-5xl sm:text-7xl md:text-8xl lg:text-9xl'
                }`}
              >
                {prevVal}
              </span>
            </div>
            <div className="absolute inset-0 bg-black/25 pointer-events-none" />
          </div>
        )}

        {/* 4. ANIMATED FLIPPING BOTTOM FLAP (Unfolds from top) */}
        {isFlipping && (
          <div className="flip-card-anim-bottom absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-[#101114] via-[#141519] to-[#17181e] overflow-hidden z-20 shadow-2xl">
            <div className="absolute bottom-0 inset-x-0 h-[200%] flex items-center justify-center">
              <span
                className={`font-mono font-black tabular-nums tracking-[-0.03em] ${numColorClass} ${
                  compact
                    ? 'text-4xl sm:text-5xl md:text-6xl'
                    : 'text-5xl sm:text-7xl md:text-8xl lg:text-9xl'
                }`}
              >
                {currentVal}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export interface FlipClockTimerProps {
  seconds: number; // can be negative for overtime
  status?: string;
  isPaused?: boolean;
  onAdjustTime?: (seconds: number) => void;
  showControls?: boolean;
  compact?: boolean;
  className?: string;
  subtitle?: string;
}

export const FlipClockTimer: React.FC<FlipClockTimerProps> = ({
  seconds,
  status = 'ACTIVE',
  isPaused = false,
  onAdjustTime,
  showControls = true,
  compact = false,
  className = '',
  subtitle
}) => {
  const isOvertime = seconds < 0 || status === 'TIME_UP';
  const isGrace = status === 'GRACE';
  const absSeconds = Math.abs(seconds);

  const hrs = Math.floor(absSeconds / 3600);
  const mins = Math.floor((absSeconds % 3600) / 60);
  const secs = absSeconds % 60;

  const hrStr = String(hrs).padStart(2, '0');
  const minStr = String(mins).padStart(2, '0');
  const secStr = String(secs).padStart(2, '0');

  return (
    <div className={`w-full flex flex-col items-center select-none ${className}`}>
      {/* Status Badge when Overtime, Grace or Paused */}
      <div className="mb-3 flex items-center justify-center gap-2">
        {isOvertime ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-red-950/70 border border-red-500/40 text-red-400 shadow-[0_0_12px_rgba(239,68,68,0.3)] animate-pulse">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            OVERTIME +{Math.floor(absSeconds / 60)}m {absSeconds % 60}s
          </span>
        ) : isGrace ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-950/70 border border-amber-500/40 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.25)]">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            GRACE ACTIVE
          </span>
        ) : isPaused ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-slate-800/80 border border-slate-600 text-amber-300">
            PAUSED
          </span>
        ) : null}
      </div>

      {/* 3-Module Mechanical Flip Clock Container (HR : MIN : SEC) */}
      <div className="w-full flex items-center justify-center gap-2 sm:gap-3.5 max-w-4xl px-1">
        <FlipCardModule
          label="HR"
          value={hrStr}
          isOvertime={isOvertime}
          isPaused={isPaused}
          isGrace={isGrace}
          compact={compact}
        />

        {/* Card Separator Dots */}
        <div className="flex flex-col gap-2 py-4 justify-center items-center opacity-40">
          <span className="w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full bg-neutral-400" />
          <span className="w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full bg-neutral-400" />
        </div>

        <FlipCardModule
          label="MIN"
          value={minStr}
          isOvertime={isOvertime}
          isPaused={isPaused}
          isGrace={isGrace}
          compact={compact}
        />

        {/* Card Separator Dots */}
        <div className="flex flex-col gap-2 py-4 justify-center items-center opacity-40">
          <span className="w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full bg-neutral-400" />
          <span className="w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full bg-neutral-400" />
        </div>

        <FlipCardModule
          label="SEC"
          value={secStr}
          isOvertime={isOvertime}
          isPaused={isPaused}
          isGrace={isGrace}
          compact={compact}
        />
      </div>

      {/* Subtitle */}
      {subtitle && (
        <div className="mt-3 text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-slate-400 text-center">
          {subtitle}
        </div>
      )}

      {/* Quick Time Adjustment Pills (Removes and Adds Time) */}
      {showControls && onAdjustTime && (
        <div className="mt-4 sm:mt-6 w-full max-w-xl px-2">
          <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
            {/* Remove Time Buttons */}
            <button
              onClick={() => onAdjustTime(-600)}
              className="px-3 sm:px-4 py-2 rounded-xl bg-[#14151a] hover:bg-[#20181d] border border-red-900/40 hover:border-red-600/60 text-red-300 font-mono text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95"
              title="Subtract 10 minutes from live timer"
            >
              -10m
            </button>
            <button
              onClick={() => onAdjustTime(-300)}
              className="px-3 sm:px-4 py-2 rounded-xl bg-[#14151a] hover:bg-[#20181d] border border-red-900/40 hover:border-red-600/60 text-red-300 font-mono text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95"
              title="Subtract 5 minutes from live timer"
            >
              -5m
            </button>
            <button
              onClick={() => onAdjustTime(-60)}
              className="px-3 sm:px-4 py-2 rounded-xl bg-[#14151a] hover:bg-[#20181d] border border-red-900/40 hover:border-red-600/60 text-red-300 font-mono text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95"
              title="Subtract 1 minute from live timer"
            >
              -1m
            </button>

            {/* Visual Divider */}
            <span className="w-px h-6 bg-neutral-800 mx-1 hidden sm:inline-block" />

            {/* Add Time Buttons */}
            <button
              onClick={() => onAdjustTime(60)}
              className="px-3 sm:px-4 py-2 rounded-xl bg-[#14151a] hover:bg-[#151f2e] border border-blue-900/40 hover:border-blue-600/60 text-blue-300 font-mono text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95"
              title="Add 1 minute to live timer"
            >
              +1m
            </button>
            <button
              onClick={() => onAdjustTime(300)}
              className="px-3 sm:px-4 py-2 rounded-xl bg-[#14151a] hover:bg-[#151f2e] border border-blue-900/40 hover:border-blue-600/60 text-blue-300 font-mono text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95"
              title="Add 5 minutes to live timer"
            >
              +5m
            </button>
            <button
              onClick={() => onAdjustTime(600)}
              className="px-3 sm:px-4 py-2 rounded-xl bg-[#14151a] hover:bg-[#151f2e] border border-blue-900/40 hover:border-blue-600/60 text-blue-300 font-mono text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95"
              title="Add 10 minutes to live timer"
            >
              +10m
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

