import React, { useEffect, useRef, useState } from 'react';
import { Clock, ChevronUp, ChevronDown, X } from 'lucide-react';
import { normalizeClock } from '../../services/clockSchedule';

interface ClockTimeInputProps {
  label: string;
  value: string; // normalized 24h "HH:MM" or user draft
  clockFormat: '12h' | '24h';
  onChange: (nextValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

export function formatClockDisplay(value: string, clockFormat: '12h' | '24h'): string {
  if (!value.trim()) return '';
  try {
    const normalized = normalizeClock(value);
    const [hStr, mStr] = normalized.split(':');
    const hour24 = Number(hStr);
    if (clockFormat === '24h') return normalized;
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${String(hour12).padStart(2, '0')}:${mStr} ${period}`;
  } catch {
    return value;
  }
}

function parseParts(value: string): { hour24: number; minute: number; valid: boolean } {
  if (!value.trim()) return { hour24: 9, minute: 0, valid: false };
  try {
    const norm = normalizeClock(value);
    const [h, m] = norm.split(':').map(Number);
    return { hour24: h, minute: m, valid: true };
  } catch {
    return { hour24: 9, minute: 0, valid: false };
  }
}

function to24String(hour24: number, minute: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const m = ((minute % 60) + 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const ClockTimeInput: React.FC<ClockTimeInputProps> = ({
  label,
  value,
  clockFormat,
  onChange,
  placeholder,
  ariaLabel
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [dialMode, setDialMode] = useState<'hour' | 'minute'>('hour');
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatClockDisplay(value, clockFormat));
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatClockDisplay(value, clockFormat));
    }
  }, [value, clockFormat, isFocused]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const parts = parseParts(value);
  const currentHour24 = parts.hour24;
  const currentMinute = parts.minute;
  const currentPeriod: 'AM' | 'PM' = currentHour24 >= 12 ? 'PM' : 'AM';
  const currentHour12 = currentHour24 % 12 === 0 ? 12 : currentHour24 % 12;

  const commitTyped = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange('');
      return;
    }
    try {
      const normalized = normalizeClock(trimmed);
      onChange(normalized);
    } catch {
      onChange(trimmed);
    }
  };

  const setHour24 = (nextH: number) => {
    onChange(to24String(nextH, currentMinute));
  };

  const setMinute = (nextM: number) => {
    onChange(to24String(currentHour24, nextM));
  };

  const togglePeriod = (period: 'AM' | 'PM') => {
    if (period === currentPeriod && parts.valid) return;
    const nextH = period === 'PM'
      ? (currentHour12 === 12 ? 12 : currentHour12 + 12)
      : (currentHour12 === 12 ? 0 : currentHour12);
    onChange(to24String(nextH, currentMinute));
  };

  // Visual Hand Angle calculation
  const handAngleDeg = dialMode === 'hour'
    ? ((currentHour24 % 12) * 30) - 90
    : (currentMinute * 6) - 90;
  const isInner24 = clockFormat === '24h' && dialMode === 'hour' && currentHour24 >= 12;
  const handLengthPx = isInner24 ? 50 : 74;
  const rad = (handAngleDeg * Math.PI) / 180;
  const center = 100;
  const handX = center + Math.cos(rad) * handLengthPx;
  const handY = center + Math.sin(rad) * handLengthPx;

  const companionCaption = (() => {
    if (!parts.valid) return null;
    return clockFormat === '12h'
      ? `24h: ${to24String(currentHour24, currentMinute)}`
      : `12h: ${formatClockDisplay(value, '12h')}`;
  })();

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
          {label}
        </label>
        {companionCaption && (
          <span className="text-[10px] font-mono text-blue-300/80 bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 rounded">
            {companionCaption}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <input
            aria-label={ariaLabel || label}
            type="text"
            value={isFocused ? draft : formatClockDisplay(value, clockFormat)}
            onFocus={() => {
              setIsFocused(true);
              setDraft(formatClockDisplay(value, clockFormat));
            }}
            onChange={(e) => {
              setDraft(e.target.value);
              commitTyped(e.target.value);
            }}
            onBlur={() => {
              setIsFocused(false);
              commitTyped(draft);
            }}
            placeholder={placeholder || (clockFormat === '12h' ? 'e.g. 09:00 AM' : 'e.g. 14:00')}
            className="w-full bg-[#060A14] border border-[#1C2B48] rounded-xl pl-3.5 pr-10 py-2 text-sm text-white font-mono focus:border-blue-500 focus:outline-none"
          />
          <button
            type="button"
            aria-label={`Open visual clock picker for ${label}`}
            onClick={() => {
              setDialMode('hour');
              setIsOpen(o => !o);
            }}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-blue-400 hover:text-white hover:bg-blue-600/25 transition-colors"
            title="Pick time with interactive clock arrows"
          >
            <Clock className="w-4 h-4" />
          </button>
        </div>

        {clockFormat === '12h' && (
          <div className="flex rounded-xl border border-[#1C2B48] bg-[#060A14] p-0.5 text-[11px] font-black">
            <button
              type="button"
              onClick={() => togglePeriod('AM')}
              className={`px-2 py-1.5 rounded-lg transition-colors ${
                currentPeriod === 'AM' && parts.valid
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              AM
            </button>
            <button
              type="button"
              onClick={() => togglePeriod('PM')}
              className={`px-2 py-1.5 rounded-lg transition-colors ${
                currentPeriod === 'PM' && parts.valid
                  ? 'bg-amber-500 text-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              PM
            </button>
          </div>
        )}
      </div>

      {/* INTERACTIVE ANALOG CLOCK DIAL POPOVER */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={`${label} clock dial`}
          className="absolute left-0 top-full mt-2 z-50 w-[264px] rounded-2xl border border-blue-500/40 bg-[#0A1326] p-4 shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 font-mono text-lg font-black text-white">
              <button
                type="button"
                onClick={() => setDialMode('hour')}
                className={`px-2 py-0.5 rounded-lg ${dialMode === 'hour' ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-300'}`}
              >
                {clockFormat === '12h' ? String(currentHour12).padStart(2, '0') : String(currentHour24).padStart(2, '0')}
              </button>
              <span className="text-slate-400">:</span>
              <button
                type="button"
                onClick={() => setDialMode('minute')}
                className={`px-2 py-0.5 rounded-lg ${dialMode === 'minute' ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-300'}`}
              >
                {String(currentMinute).padStart(2, '0')}
              </button>
              {clockFormat === '12h' && (
                <button
                  type="button"
                  onClick={() => togglePeriod(currentPeriod === 'AM' ? 'PM' : 'AM')}
                  className={`ml-1 px-2 py-0.5 rounded-lg text-xs font-black ${
                    currentPeriod === 'PM' ? 'bg-amber-500 text-black' : 'bg-blue-500/20 text-blue-300'
                  }`}
                >
                  {currentPeriod}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 text-slate-400 hover:text-white"
              aria-label="Close clock dial"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Clock Hand Dial Face */}
          <div className="flex justify-center">
            <div className="relative w-[200px] h-[200px] rounded-full bg-[#060C19] border border-[#1E2E4A] select-none">
              {/* Hand line via SVG */}
              <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full pointer-events-none">
                <line
                  x1={center}
                  y1={center}
                  x2={handX}
                  y2={handY}
                  stroke="#3B82F6"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx={center} cy={center} r="4" fill="#60A5FA" />
                <circle cx={handX} cy={handY} r="14" fill="rgba(37, 99, 235, 0.35)" stroke="#60A5FA" strokeWidth="1.5" />
              </svg>

              {dialMode === 'hour' ? (
                <>
                  {/* Outer ring: 1..12 (12h) OR 00..11 (24h) */}
                  {Array.from({ length: 12 }, (_, idx) => {
                    const num = clockFormat === '12h' ? (idx === 0 ? 12 : idx) : idx;
                    const angle = (idx * 30 - 90) * (Math.PI / 180);
                    const x = center + Math.cos(angle) * 74;
                    const y = center + Math.sin(angle) * 74;
                    const selected = clockFormat === '12h'
                      ? currentHour12 === num
                      : currentHour24 === num;

                    return (
                      <button
                        key={`outer-${idx}`}
                        type="button"
                        style={{ left: `${x - 14}px`, top: `${y - 14}px` }}
                        onClick={() => {
                          if (clockFormat === '12h') {
                            const h24 = currentPeriod === 'PM'
                              ? (num === 12 ? 12 : num + 12)
                              : (num === 12 ? 0 : num);
                            setHour24(h24);
                          } else {
                            setHour24(num);
                          }
                          setDialMode('minute');
                        }}
                        className={`absolute w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-colors ${
                          selected ? 'bg-blue-600 text-white' : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {clockFormat === '24h' ? String(num).padStart(2, '0') : num}
                      </button>
                    );
                  })}

                  {/* Inner ring in 24H mode: 12..23 */}
                  {clockFormat === '24h' && Array.from({ length: 12 }, (_, idx) => {
                    const num = idx + 12;
                    const angle = (idx * 30 - 90) * (Math.PI / 180);
                    const x = center + Math.cos(angle) * 50;
                    const y = center + Math.sin(angle) * 50;
                    const selected = currentHour24 === num;
                    return (
                      <button
                        key={`inner-${idx}`}
                        type="button"
                        style={{ left: `${x - 12}px`, top: `${y - 12}px` }}
                        onClick={() => {
                          setHour24(num);
                          setDialMode('minute');
                        }}
                        className={`absolute w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center transition-colors ${
                          selected ? 'bg-amber-500 text-black' : 'text-slate-400 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </>
              ) : (
                /* Minutes ring (5-minute increments clickable around face) */
                Array.from({ length: 12 }, (_, idx) => {
                  const min = idx * 5;
                  const angle = (idx * 30 - 90) * (Math.PI / 180);
                  const x = center + Math.cos(angle) * 74;
                  const y = center + Math.sin(angle) * 74;
                  const selected = currentMinute === min;
                  return (
                    <button
                      key={`min-${min}`}
                      type="button"
                      style={{ left: `${x - 14}px`, top: `${y - 14}px` }}
                      onClick={() => setMinute(min)}
                      className={`absolute w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-colors ${
                        selected ? 'bg-blue-600 text-white' : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {String(min).padStart(2, '0')}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Fine Arrow Steppers + Done/Clear */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10 text-xs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Step hour down"
                onClick={() => setHour24(currentHour24 - 1)}
                className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300"
                title="Hour -1"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] text-slate-400 font-bold">HR</span>
              <button
                type="button"
                aria-label="Step hour up"
                onClick={() => setHour24(currentHour24 + 1)}
                className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300"
                title="Hour +1"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Step minute down"
                onClick={() => setMinute(currentMinute - 1)}
                className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300"
                title="Minute -1"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] text-slate-400 font-bold">MIN</span>
              <button
                type="button"
                aria-label="Step minute up"
                onClick={() => setMinute(currentMinute + 1)}
                className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300"
                title="Minute +1"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setIsOpen(false);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-400 hover:text-white hover:bg-white/5"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white"
            >
              Set Time
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
