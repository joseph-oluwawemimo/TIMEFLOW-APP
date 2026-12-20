import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Repeat,
  Bell,
  Clock,
  Target,
  Plus,
  Trash2,
  CheckCircle2,
  Flag,
  ChevronUp,
  ChevronDown,
  Smartphone
} from 'lucide-react';
import { BellTone } from '../../types';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { StageTimerDisplay } from '../common/CrazeTimerDisplay';
import { AudioEngine } from '../../services/audioEngine';
import { RingingTonePicker } from '../common/RingingTonePicker';
import { MobileForegroundTimer } from '../../services/mobileForegroundTimer';
import { formatSeconds } from '../../utils/timeFormatters';

export interface DailyGoalItem {
  id: string;
  title: string;
  durationMinutes: number;
  alarmClock?: string; // "HH:MM" 24h
  completedDates: string[];
}

const DAILY_GOALS_KEY = 'timeflow_mobile_daily_goals_v1';

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const MobileStandaloneTimerStudio: React.FC = () => {
  const [studioMode, setStudioMode] = useState<'countdown' | 'stopwatch' | 'goals'>('countdown');

  // Standalone Countdown state
  const [label, setLabel] = useState('Solo Focus Timer');
  const [plannedSeconds, setPlannedSeconds] = useState(300);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopMode, setLoopMode] = useState<'approval' | 'continuous'>('approval');
  const [loopTurn, setLoopTurn] = useState(1);
  const [bellTone, setBellTone] = useState<BellTone>('timeflow_hand_bell');
  const [selectedUnit, setSelectedUnit] = useState<'minutes' | 'seconds'>('minutes');
  const [isFullscreenTimer, setIsFullscreenTimer] = useState(false);
  const [landscapeMode, setLandscapeMode] = useState(false);
  const alarmFiredForTurnRef = useRef(false);
  const countdownLastTickRef = useRef(Date.now());

  // Stopwatch state
  const [swElapsedMs, setSwElapsedMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [swLaps, setSwLaps] = useState<{ lap: number; splitMs: number; totalMs: number }[]>([]);
  const swStartRef = useRef(Date.now());
  const swBaseMsRef = useRef(0);

  // Daily Goals state
  const [goals, setGoals] = useState<DailyGoalItem[]>(() => {
    try {
      const raw = localStorage.getItem(DAILY_GOALS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [
      { id: 'goal-1', title: 'Morning Prayer & Focus', durationMinutes: 20, alarmClock: '06:00', completedDates: [] },
      { id: 'goal-2', title: 'Deep Study / Prep', durationMinutes: 45, completedDates: [] }
    ];
  });
  const [activeGoalId, setActiveGoalId] = useState<string | null>(null);
  const [goalTitleInput, setGoalTitleInput] = useState('');
  const [goalMinutesInput, setGoalMinutesInput] = useState('25');
  const [goalAlarmInput, setGoalAlarmInput] = useState('');
  const lastAlarmMinuteRef = useRef('');

  useEffect(() => {
    try {
      localStorage.setItem(DAILY_GOALS_KEY, JSON.stringify(goals));
    } catch {}
  }, [goals]);

  // Countdown tick loop (wall-clock anchored so minimizing never loses accuracy)
  useEffect(() => {
    if (!isRunning) return;
    countdownLastTickRef.current = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const delta = Math.floor((now - countdownLastTickRef.current) / 1000);
      if (delta < 1) return;
      countdownLastTickRef.current += delta * 1000;

      setElapsedSeconds(prev => {
        const next = prev + delta;
        const remaining = plannedSeconds - next;

        if (typeof document !== 'undefined') {
          document.title = remaining >= 0
            ? `${formatSeconds(remaining)} · ${label}`
            : `+${formatSeconds(Math.abs(remaining))} TIME UP · ${label}`;
        }

        if (remaining <= 0 && !alarmFiredForTurnRef.current) {
          alarmFiredForTurnRef.current = true;
          AudioEngine.playTimeUpAlarm('medium', bellTone);
          void MobileForegroundTimer.triggerAlarm('TIME UP — ' + label, 'Your TIMEFLOW timer reached 00:00.');
          if (activeGoalId) {
            const today = todayKey();
            setGoals(list =>
              list.map(g =>
                g.id === activeGoalId && !g.completedDates.includes(today)
                  ? { ...g, completedDates: [...g.completedDates, today] }
                  : g
              )
            );
          }
          if (loopEnabled && loopMode === 'continuous') {
            alarmFiredForTurnRef.current = false;
            setLoopTurn(t => t + 1);
            void MobileForegroundTimer.startNotificationTicker({
              title: `${label} (Loop #${loopTurn + 1})`,
              mode: 'countdown',
              targetEpochMs: Date.now() + plannedSeconds * 1000
            });
            return 0;
          }
        }
        return next;
      });
    }, 250);

    return () => window.clearInterval(interval);
  }, [isRunning, plannedSeconds, bellTone, label, loopEnabled, loopMode, loopTurn, activeGoalId]);

  // Stopwatch loop
  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = Date.now();
    const interval = window.setInterval(() => {
      const total = swBaseMsRef.current + (Date.now() - swStartRef.current);
      setSwElapsedMs(total);
      if (typeof document !== 'undefined') {
        document.title = `⏱ ${formatSeconds(Math.floor(total / 1000))} · TIMEFLOW`;
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [swRunning]);

  // Daily Goal clock alarm monitor (checks once per second against local HH:MM)
  useEffect(() => {
    const checker = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (lastAlarmMinuteRef.current === hhmm) return;
      const dueGoal = goals.find(g => g.alarmClock === hhmm);
      if (dueGoal) {
        lastAlarmMinuteRef.current = hhmm;
        AudioEngine.playTone(bellTone, 'aggressive');
        void MobileForegroundTimer.triggerAlarm(`Daily Goal Alarm: ${dueGoal.title}`, `Scheduled for ${hhmm} (${dueGoal.durationMinutes} min session).`);
      }
    }, 1000);
    return () => window.clearInterval(checker);
  }, [goals, bellTone]);

  const remainingSeconds = plannedSeconds - elapsedSeconds;
  const setupMin = Math.floor(Math.max(0, remainingSeconds) / 60);
  const setupSec = Math.max(0, remainingSeconds) % 60;

  const startCountdown = () => {
    if (plannedSeconds <= 0) return;
    void AudioEngine.unlock();
    alarmFiredForTurnRef.current = remainingSeconds <= 0;
    setIsRunning(true);
    void MobileForegroundTimer.startNotificationTicker({
      title: label,
      mode: 'countdown',
      targetEpochMs: Date.now() + Math.max(1, remainingSeconds) * 1000
    });
  };

  const pauseCountdown = () => {
    setIsRunning(false);
    void MobileForegroundTimer.stopNotificationTicker();
  };

  const resetCountdown = () => {
    setIsRunning(false);
    setElapsedSeconds(0);
    setLoopTurn(1);
    alarmFiredForTurnRef.current = false;
    void MobileForegroundTimer.stopNotificationTicker();
  };

  const adjustSetup = (deltaSec: number) => {
    const next = Math.max(0, Math.min(86400, plannedSeconds + deltaSec));
    setPlannedSeconds(next);
    setElapsedSeconds(0);
    alarmFiredForTurnRef.current = false;
  };

  const nextLoopTurnManual = () => {
    alarmFiredForTurnRef.current = false;
    setElapsedSeconds(0);
    setLoopTurn(t => t + 1);
    setIsRunning(true);
    void MobileForegroundTimer.startNotificationTicker({
      title: `${label} (Loop #${loopTurn + 1})`,
      mode: 'countdown',
      targetEpochMs: Date.now() + plannedSeconds * 1000
    });
  };

  const startStopwatch = () => {
    swStartRef.current = Date.now();
    setSwRunning(true);
    void MobileForegroundTimer.startNotificationTicker({
      title: 'TIMEFLOW Stopwatch',
      mode: 'stopwatch',
      startEpochMs: Date.now() - swBaseMsRef.current
    });
  };

  const pauseStopwatch = () => {
    swBaseMsRef.current = swElapsedMs;
    setSwRunning(false);
    void MobileForegroundTimer.stopNotificationTicker();
  };

  const resetStopwatch = () => {
    swBaseMsRef.current = 0;
    setSwElapsedMs(0);
    setSwRunning(false);
    setSwLaps([]);
    void MobileForegroundTimer.stopNotificationTicker();
  };

  const toggleOrientationTimer = async (wantLandscape: boolean) => {
    setLandscapeMode(wantLandscape);
    setIsFullscreenTimer(true);
    try {
      const orientation = (screen as any).orientation;
      if (wantLandscape && orientation?.lock) await orientation.lock('landscape');
    } catch {}
  };

  const exitFullscreenTimer = async () => {
    setIsFullscreenTimer(false);
    setLandscapeMode(false);
    try {
      const orientation = (screen as any).orientation;
      if (orientation?.unlock) orientation.unlock();
    } catch {}
  };

  const derived = deriveTimerDisplayPhase({
    timerStatus: !isRunning && elapsedSeconds === 0 ? 'PAUSED' : remainingSeconds <= 0 ? 'TIME_UP' : 'ACTIVE',
    runMode: loopEnabled && loopMode === 'continuous' ? 'continuous' : 'approval',
    remainingSeconds,
    plannedDurationSeconds: plannedSeconds,
    overtimeSeconds: remainingSeconds < 0 ? Math.abs(remainingSeconds) : 0,
    isPaused: !isRunning
  });

  if (isFullscreenTimer) {
    const fsBg =
      derived.phase === 'TIME_UP_BLINK' || derived.phase === 'EXTRA_TIME_BLINK'
        ? 'bg-[#1A0404]'
        : isRunning
        ? 'bg-[#021A42]'
        : 'bg-black';

    return (
      <div className={`${landscapeMode ? 'tf-phone-landscape-screen' : 'fixed inset-0 z-[200]'} ${fsBg} text-white select-none`}>
        <div className={`${landscapeMode ? 'tf-phone-landscape-content' : 'h-full w-full p-5 flex flex-col'} justify-between`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-black uppercase tracking-[0.2em] text-blue-300">{label}</span>
              {loopEnabled && (
                <span className="ml-2 rounded-full bg-blue-600/30 border border-blue-400/50 px-2.5 py-0.5 text-[10px] font-bold">
                  LOOP #{loopTurn} · {loopMode.toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleOrientationTimer(!landscapeMode)}
                className="rounded-xl border border-white/20 bg-black/40 px-3 py-1.5 text-xs font-bold"
              >
                {landscapeMode ? 'Portrait' : 'Landscape'}
              </button>
              <button
                type="button"
                onClick={() => void exitFullscreenTimer()}
                className="rounded-xl border border-white/20 bg-black/40 p-2"
                aria-label="Exit fullscreen timer"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="my-auto flex flex-col items-center justify-center">
            <StageTimerDisplay derived={derived} variant={landscapeMode ? 'phone-landscape' : 'phone-portrait'} />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {isRunning ? (
              <button onClick={pauseCountdown} className="rounded-2xl bg-white/15 px-6 py-3 text-sm font-black uppercase">
                <Pause className="w-4 h-4 inline mr-1.5" /> Pause
              </button>
            ) : (
              <button onClick={startCountdown} className="rounded-2xl bg-blue-600 px-6 py-3 text-sm font-black uppercase">
                <Play className="w-4 h-4 inline mr-1.5 fill-current" /> Start
              </button>
            )}
            {loopEnabled && (
              <button onClick={nextLoopTurnManual} className="rounded-2xl bg-amber-500 text-black px-5 py-3 text-sm font-black uppercase">
                End Turn & Restart
              </button>
            )}
            <button onClick={resetCountdown} className="rounded-2xl border border-white/20 px-4 py-3 text-sm font-bold text-slate-300">
              Reset
            </button>
          </div>
        </div>
      </div>
    );
  }

  const formatSw = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const tenths = Math.floor((ms % 1000) / 100);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const base = hrs > 0
      ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return `${base}.${tenths}`;
  };

  const today = todayKey();

  return (
    <div className="space-y-4">
      {/* Sub-mode switcher: Countdown | Stopwatch | Daily Goals */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#070D1A] border border-[#1E2E4A] p-1">
        <button
          type="button"
          onClick={() => setStudioMode('countdown')}
          className={`rounded-xl py-2.5 text-xs font-black transition-all ${studioMode === 'countdown' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'}`}
        >
          Countdown
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('stopwatch')}
          className={`rounded-xl py-2.5 text-xs font-black transition-all ${studioMode === 'stopwatch' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'}`}
        >
          Stopwatch
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('goals')}
          className={`rounded-xl py-2.5 text-xs font-black transition-all ${studioMode === 'goals' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'}`}
        >
          Daily Goals ({goals.filter(g => g.completedDates.includes(today)).length}/{goals.length})
        </button>
      </div>

      {/* MODE 1: STANDALONE COUNTDOWN TIMER */}
      {studioMode === 'countdown' && (
        <section className={`rounded-3xl border border-[#1C2B48] p-5 space-y-5 shadow-xl transition-colors ${isRunning ? 'bg-[#021A42]' : 'bg-black'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder="Timer Label..."
              className="flex-1 min-w-[140px] bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white focus:border-blue-400 focus:outline-none"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void toggleOrientationTimer(false)}
                className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-xs font-bold inline-flex items-center gap-1"
                title="Open Portrait Fullscreen"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Portrait</span>
              </button>
              <button
                type="button"
                onClick={() => void toggleOrientationTimer(true)}
                className="rounded-xl bg-blue-600/30 border border-blue-400/40 px-2.5 py-2 text-xs font-bold text-blue-200 inline-flex items-center gap-1"
                title="Open Landscape Fullscreen"
              >
                <Smartphone className="w-3.5 h-3.5 rotate-90" />
                <span>Landscape</span>
              </button>
            </div>
          </div>

          {!isRunning && elapsedSeconds === 0 ? (
            <div className="flex items-center justify-center gap-2 py-2 font-stage-timer font-black text-7xl sm:text-8xl">
              <div className="flex flex-col items-center">
                <button type="button" onClick={() => adjustSetup(60)} className="p-1 text-slate-400 hover:text-amber-300"><ChevronUp className="w-7 h-7" /></button>
                <button
                  type="button"
                  onClick={() => setSelectedUnit('minutes')}
                  className={`px-3 rounded-2xl ${selectedUnit === 'minutes' ? 'ring-2 ring-blue-400 bg-blue-500/10' : ''}`}
                >
                  {String(setupMin).padStart(2, '0')}
                </button>
                <button type="button" onClick={() => adjustSetup(-60)} className="p-1 text-slate-400 hover:text-amber-300"><ChevronDown className="w-7 h-7" /></button>
              </div>
              <span>:</span>
              <div className="flex flex-col items-center">
                <button type="button" onClick={() => adjustSetup(1)} className="p-1 text-slate-400 hover:text-amber-300"><ChevronUp className="w-7 h-7" /></button>
                <button
                  type="button"
                  onClick={() => setSelectedUnit('seconds')}
                  className={`px-3 rounded-2xl ${selectedUnit === 'seconds' ? 'ring-2 ring-blue-400 bg-blue-500/10' : ''}`}
                >
                  {String(setupSec).padStart(2, '0')}
                </button>
                <button type="button" onClick={() => adjustSetup(-1)} className="p-1 text-slate-400 hover:text-amber-300"><ChevronDown className="w-7 h-7" /></button>
              </div>
            </div>
          ) : (
            <div className="py-2 flex flex-col items-center">
              <StageTimerDisplay derived={derived} variant="phone-portrait" />
              {loopEnabled && (
                <p className="mt-2 text-xs font-mono text-blue-300 uppercase">Loop Turn #{loopTurn} ({loopMode})</p>
              )}
            </div>
          )}

          {/* Quick time chips */}
          <div className="flex flex-wrap justify-center gap-1.5">
            {[-60, 60, 180, 300, 600, 900, 1800].map(sec => (
              <button
                key={sec}
                type="button"
                onClick={() => {
                  if (isRunning) {
                    setPlannedSeconds(p => Math.max(1, p + sec));
                  } else {
                    setPlannedSeconds(sec < 0 ? Math.max(0, plannedSeconds + sec) : sec);
                    setElapsedSeconds(0);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border ${
                  sec < 0
                    ? 'bg-red-950/50 border-red-700/40 text-red-300'
                    : 'bg-white/5 border-white/15 text-slate-200'
                }`}
              >
                {sec < 0 ? '-1m' : `${sec / 60}m`}
              </button>
            ))}
          </div>

          {/* Loop & Alarm sound controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLoopEnabled(v => !v)}
                className={`rounded-xl px-3 py-2 text-xs font-black uppercase inline-flex items-center gap-1.5 ${
                  loopEnabled ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-300'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>Loop {loopEnabled ? 'ON' : 'OFF'}</span>
              </button>
              {loopEnabled && (
                <button
                  type="button"
                  onClick={() => setLoopMode(m => (m === 'approval' ? 'continuous' : 'approval'))}
                  className="rounded-xl bg-amber-500/20 border border-amber-400/40 px-2.5 py-2 text-[11px] font-bold text-amber-200"
                >
                  {loopMode === 'approval' ? 'Approval' : 'Continuous'}
                </button>
              )}
            </div>

            <div className="min-w-[160px]">
              <RingingTonePicker compact value={bellTone} onChange={setBellTone} />
            </div>
          </div>

          {/* Start / Pause / Loop Turn / Reset */}
          <div className="grid grid-cols-2 gap-2.5">
            {isRunning ? (
              <button
                type="button"
                onClick={pauseCountdown}
                className="rounded-2xl bg-amber-500 text-black py-3.5 font-black text-sm uppercase inline-flex items-center justify-center gap-2"
              >
                <Pause className="w-4 h-4 fill-current" /> Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={startCountdown}
                className="rounded-2xl bg-blue-600 hover:bg-blue-500 text-white py-3.5 font-black text-sm uppercase inline-flex items-center justify-center gap-2 shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" /> Start Timer
              </button>
            )}

            {loopEnabled && elapsedSeconds > 0 ? (
              <button
                type="button"
                onClick={nextLoopTurnManual}
                className="rounded-2xl bg-emerald-600 text-white py-3.5 font-black text-sm uppercase inline-flex items-center justify-center gap-2"
              >
                <Repeat className="w-4 h-4" /> End Turn
              </button>
            ) : (
              <button
                type="button"
                onClick={resetCountdown}
                className="rounded-2xl border border-white/20 bg-white/5 text-slate-200 py-3.5 font-bold text-sm uppercase inline-flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
            )}
          </div>

          <p className="text-[11px] text-center text-slate-400">
            <Bell className="w-3 h-3 inline mr-1 text-amber-400" />
            Minimized timer continues counting in your Android notification bar.
          </p>
        </section>
      )}

      {/* MODE 2: STOPWATCH */}
      {studioMode === 'stopwatch' && (
        <section className={`rounded-3xl border border-[#1C2B48] p-5 space-y-5 shadow-xl ${swRunning ? 'bg-[#021A42]' : 'bg-black'}`}>
          <div className="text-center py-6">
            <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-blue-300 mb-2">Precision Stopwatch</div>
            <div className="font-stage-timer font-black text-6xl sm:text-7xl tracking-tight text-white">
              {formatSw(swElapsedMs)}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {swRunning ? (
              <button type="button" onClick={pauseStopwatch} className="rounded-2xl bg-amber-500 text-black py-3.5 font-black text-sm uppercase">
                Pause
              </button>
            ) : (
              <button type="button" onClick={startStopwatch} className="rounded-2xl bg-blue-600 text-white py-3.5 font-black text-sm uppercase">
                Start
              </button>
            )}
            <button
              type="button"
              disabled={!swRunning && swElapsedMs === 0}
              onClick={() => {
                const prevTotal = swLaps[0]?.totalMs || 0;
                setSwLaps(prev => [{ lap: prev.length + 1, splitMs: swElapsedMs - prevTotal, totalMs: swElapsedMs }, ...prev]);
              }}
              className="rounded-2xl bg-white/10 border border-white/15 py-3.5 font-black text-sm uppercase disabled:opacity-40"
            >
              <Flag className="w-3.5 h-3.5 inline mr-1" /> Lap
            </button>
            <button type="button" onClick={resetStopwatch} className="rounded-2xl border border-white/20 py-3.5 font-bold text-sm uppercase text-slate-300">
              Reset
            </button>
          </div>

          {swLaps.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-1.5 border-t border-white/10 pt-3 text-xs font-mono">
              {swLaps.map(l => (
                <div key={l.lap} className="flex justify-between rounded-xl bg-white/5 px-3 py-2">
                  <span className="text-slate-400">Lap #{l.lap}</span>
                  <span className="text-blue-300">+{formatSw(l.splitMs)}</span>
                  <span className="text-white font-bold">{formatSw(l.totalMs)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MODE 3: DAILY GOALS & SCHEDULED REMINDER ALARMS */}
      {studioMode === 'goals' && (
        <section className="rounded-3xl border border-[#1C2B48] bg-[#0B1328] p-5 space-y-4">
          <div>
            <h2 className="text-base font-black flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-400" />
              <span>Daily Goals & Timed Alarms</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Set daily goal durations and optional clock alarm reminders. Tap Start to run any goal right in Countdown.
            </p>
          </div>

          {/* Add Daily Goal Form */}
          <div className="rounded-2xl border border-[#1E2E4A] bg-[#060A14] p-3 space-y-2">
            <div className="grid grid-cols-[1fr_76px] gap-2">
              <input
                type="text"
                value={goalTitleInput}
                onChange={e => setGoalTitleInput(e.target.value)}
                placeholder="Goal name (e.g. Choir Practice)..."
                className="rounded-xl border border-[#1C2B48] bg-[#0B1328] px-3 py-2 text-xs font-bold text-white"
              />
              <input
                type="number"
                min="1"
                max="360"
                value={goalMinutesInput}
                onChange={e => setGoalMinutesInput(e.target.value)}
                className="rounded-xl border border-[#1C2B48] bg-[#0B1328] px-2 py-2 text-xs font-mono text-center text-white"
                title="Target minutes"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[11px] text-slate-400 flex-1">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>Daily Alarm (opt):</span>
                <input
                  type="time"
                  value={goalAlarmInput}
                  onChange={e => setGoalAlarmInput(e.target.value)}
                  className="rounded-lg border border-[#1C2B48] bg-[#0B1328] px-2 py-1 text-xs font-mono text-white"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const title = goalTitleInput.trim();
                  const mins = Math.max(1, parseInt(goalMinutesInput) || 15);
                  if (!title) return;
                  setGoals(prev => [
                    {
                      id: `goal-${Date.now()}`,
                      title,
                      durationMinutes: mins,
                      alarmClock: goalAlarmInput || undefined,
                      completedDates: []
                    },
                    ...prev
                  ]);
                  setGoalTitleInput('');
                  setGoalAlarmInput('');
                }}
                className="rounded-xl bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-black text-white inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Goal
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {goals.map(goal => {
              const doneToday = goal.completedDates.includes(today);
              return (
                <div
                  key={goal.id}
                  className={`rounded-2xl border p-3.5 flex items-center justify-between gap-2 ${
                    doneToday ? 'bg-emerald-950/20 border-emerald-500/40' : 'bg-[#091224] border-[#1E2E4A]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setGoals(prev =>
                            prev.map(g =>
                              g.id === goal.id
                                ? {
                                    ...g,
                                    completedDates: doneToday
                                      ? g.completedDates.filter(d => d !== today)
                                      : [...g.completedDates, today]
                                  }
                                : g
                            )
                          )
                        }
                        className={doneToday ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'}
                        title="Toggle done today"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <span className={`text-sm font-bold truncate ${doneToday ? 'line-through text-slate-400' : 'text-white'}`}>
                        {goal.title}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5 pl-5">
                      {goal.durationMinutes} mins{goal.alarmClock ? ` · 🔔 Daily ${goal.alarmClock}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveGoalId(goal.id);
                        setLabel(goal.title);
                        setPlannedSeconds(goal.durationMinutes * 60);
                        setElapsedSeconds(0);
                        alarmFiredForTurnRef.current = false;
                        setStudioMode('countdown');
                        setIsRunning(true);
                        void AudioEngine.unlock();
                        void MobileForegroundTimer.startNotificationTicker({
                          title: goal.title,
                          mode: 'countdown',
                          targetEpochMs: Date.now() + goal.durationMinutes * 60 * 1000
                        });
                      }}
                      className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-black text-white inline-flex items-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-current" /> Run
                    </button>
                    <button
                      type="button"
                      onClick={() => setGoals(prev => prev.filter(g => g.id !== goal.id))}
                      className="p-1.5 text-slate-500 hover:text-red-400"
                      title="Delete goal"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
