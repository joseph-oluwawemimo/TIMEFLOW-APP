import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { DerivedTimerDisplay } from '../../utils/timerPhase';

export const StageTimerGlyphText: React.FC<{ value: string; className?: string }> = ({ value, className = '' }) => {
  return (
    <span className={`font-stage-timer tf-timer-tall whitespace-nowrap font-black ${className}`}>
      {Array.from(value).map((ch, idx) => {
        if (ch === ':') {
          return (
            <span key={idx} className="inline-flex items-center justify-center w-[0.26em] text-center -translate-y-[0.04em]">
              :
            </span>
          );
        }
        if (ch === '-' || ch === '−') {
          return (
            <span key={idx} className="inline-flex items-center justify-center w-[0.42em] text-center -translate-y-[0.04em]">
              -
            </span>
          );
        }
        if (ch === '+') {
          return (
            <span key={idx} className="inline-flex items-center justify-center w-[0.48em] text-center -translate-y-[0.04em]">
              +
            </span>
          );
        }
        if (ch === ' ') {
          return <span key={idx} className="inline-block w-[0.25em]" />;
        }
        return (
          <span key={idx} className="inline-flex items-center justify-center min-w-[0.58em] text-center">
            {ch}
          </span>
        );
      })}
    </span>
  );
};

export const CrazeGlyphText = StageTimerGlyphText;

interface StageTimerDisplayProps {
  derived: DerivedTimerDisplay;
  variant?: 'control' | 'stage' | 'phone-portrait' | 'phone-landscape' | 'obs-full' | 'obs-compact' | 'node';
  useAppearanceVar?: boolean;
  className?: string;
}

export const StageTimerDisplay: React.FC<StageTimerDisplayProps> = ({
  derived,
  variant = 'control',
  useAppearanceVar = false,
  className = ''
}) => {
  const { phase, headline, subHeadline, digits, shouldBlink } = derived;

  const isCompact = variant === 'obs-compact';

  const timerSizeClass = useAppearanceVar
    ? ''
    : variant === 'stage' || variant === 'obs-full'
    ? 'text-[clamp(6rem,26vw,44vh)] leading-[0.86]'
    : variant === 'phone-landscape'
    ? 'text-[clamp(4.8rem,24vh,12rem)] leading-[0.88]'
    : variant === 'phone-portrait'
    ? 'text-[22vw] sm:text-[6.5rem] leading-[0.9]'
    : variant === 'obs-compact'
    ? 'text-3xl sm:text-4xl leading-none'
    : variant === 'node'
    ? 'text-7xl sm:text-8xl leading-none'
    : 'text-[clamp(4.5rem,13vw,10.5rem)] leading-[0.88]';

  const titleScaleClass =
    variant === 'stage' || variant === 'obs-full'
      ? 'text-[9vw] sm:text-[8vw] md:text-[7vw] leading-[0.95]'
      : variant === 'phone-landscape'
      ? 'text-[clamp(2.6rem,11vh,5.5rem)] leading-[0.95]'
      : variant === 'phone-portrait'
      ? 'text-[14vw] sm:text-6xl leading-[0.95]'
      : variant === 'obs-compact'
      ? 'text-xl sm:text-2xl leading-none'
      : 'text-5xl sm:text-7xl lg:text-8xl leading-[0.95]';

  if (phase === 'END_OF_EVENT') {
    return (
      <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
        <div className="inline-flex items-center gap-2 rounded-full bg-red-600/20 border border-red-500/60 px-5 py-1.5 mb-3 shadow-[0_0_25px_rgba(239,68,68,0.45)]">
          <span className="font-stage-timer text-xl sm:text-3xl md:text-4xl font-black tracking-wider text-red-400">
            TIME UP
          </span>
        </div>
        <div
          className={`font-stage-timer font-black uppercase tracking-tight text-white drop-shadow-[0_0_30px_rgba(245,176,52,0.5)] ${titleScaleClass}`}
        >
          END OF EVENT
        </div>
        {!isCompact && (
          <div className="mt-3 text-xs sm:text-base font-bold uppercase tracking-[0.25em] text-[#F5B034]">
            ALL PROGRAMME ACTIVITIES CONCLUDED
          </div>
        )}
      </div>
    );
  }

  if (phase === 'TIME_UP_BLINK') {
    return (
      <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
        <div
          data-tf-timer={useAppearanceVar ? true : undefined}
          className={`font-stage-timer font-black uppercase tracking-tight glow-thick-red tf-light-blink ${titleScaleClass}`}
        >
          TIME UP
        </div>
        {subHeadline && !isCompact && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-red-950/70 border border-red-500/50 px-4 py-1 text-xs sm:text-sm font-black uppercase tracking-[0.22em] text-red-200">
            {subHeadline}
          </div>
        )}
      </div>
    );
  }

  if (phase === 'EXTRA_TIME_BLINK') {
    const iconSizeClass =
      variant === 'stage' || variant === 'obs-full'
        ? 'w-[12vw] h-[12vw] sm:w-[10vw] sm:h-[10vw]'
        : variant === 'phone-landscape'
        ? 'w-[clamp(2.5rem,11vh,5.5rem)] h-[clamp(2.5rem,11vh,5.5rem)]'
        : variant === 'phone-portrait'
        ? 'w-12 h-12 sm:w-16 sm:h-16'
        : variant === 'obs-compact'
        ? 'w-6 h-6'
        : 'w-14 h-14 sm:w-20 sm:h-20';

    return (
      <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
        {!isCompact && (
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-red-950/90 border-2 border-red-500 px-4 py-1 text-xs sm:text-sm font-black uppercase tracking-[0.24em] text-red-300 shadow-[0_0_20px_rgba(239,68,68,0.4)]">
            EXTRA TIME USED
          </div>
        )}
        <div className="tf-light-blink inline-flex items-center justify-center gap-3 sm:gap-5 max-w-full">
          <AlertTriangle
            className={`${iconSizeClass} shrink-0 text-[#FF1A1A] fill-[#FF1A1A]/20 drop-shadow-[0_0_22px_rgba(255,26,26,0.9)]`}
            strokeWidth={2.5}
          />
          <div
            data-tf-timer={useAppearanceVar ? true : undefined}
            className={`glow-thick-red font-black ${timerSizeClass}`}
          >
            <StageTimerGlyphText value={digits} />
          </div>
        </div>
        {!isCompact && subHeadline && (
          <div className="mt-2 text-xs sm:text-sm font-extrabold uppercase tracking-[0.18em] text-red-300/90">
            {subHeadline}
          </div>
        )}
      </div>
    );
  }

  if (phase === 'TIME_UP_IN') {
    const isCritical = (derived.countdownSeconds ?? 10) <= 3;
    return (
      <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
        <div
          className={`font-stage-timer font-black uppercase tracking-[0.08em] ${
            isCompact ? 'text-xs' : 'text-2xl sm:text-4xl md:text-5xl mb-1'
          } ${isCritical ? 'text-[#FF3B30] glow-red' : 'text-[#F5B034] glow-gold'}`}
        >
          {headline}
        </div>
        <div
          data-tf-timer={useAppearanceVar ? true : undefined}
          className={`font-black ${timerSizeClass} ${
            isCritical ? 'text-[#FF2424] glow-thick-red' : 'text-[#F5B034] glow-gold'
          }`}
        >
          <StageTimerGlyphText value={digits} />
        </div>
      </div>
    );
  }

  // COUNTDOWN, GRACE, PAUSED, IDLE
  const numeralColorClass =
    phase === 'GRACE'
      ? 'text-[#F5B034] glow-gold'
      : phase === 'PAUSED'
      ? 'text-slate-100'
      : derived.isDanger
      ? 'text-[#EF4444] glow-red'
      : 'text-white';

  return (
    <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
      {phase === 'GRACE' && !isCompact && (
        <div className="mb-2 px-4 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-xs sm:text-sm font-black uppercase tracking-[0.22em] text-[#F5B034]">
          GRACE PERIOD
        </div>
      )}
      {phase === 'PAUSED' && !isCompact && (
        <div className="mb-2 px-4 py-1 rounded-full bg-white/10 border border-white/25 text-xs sm:text-sm font-black uppercase tracking-[0.22em] text-amber-300">
          {headline}
        </div>
      )}
      <div
        data-tf-timer={useAppearanceVar ? true : undefined}
        className={`font-black ${numeralColorClass} ${shouldBlink ? 'tf-light-blink' : ''} ${timerSizeClass}`}
      >
        <StageTimerGlyphText value={digits} />
      </div>
    </div>
  );
};

export const CrazeTimerDisplay = StageTimerDisplay;
