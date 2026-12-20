import { RunMode, TimerStatus } from '../types';
import { formatSeconds } from './timeFormatters';

export type VisualTimerPhase =
  | 'IDLE'
  | 'COUNTDOWN'
  | 'GRACE'
  | 'PAUSED'
  | 'TIME_UP_IN'
  | 'TIME_UP_BLINK'
  | 'EXTRA_TIME_BLINK'
  | 'END_OF_EVENT';

export interface TimerPhaseInput {
  timerStatus?: TimerStatus | string;
  runMode?: RunMode;
  remainingSeconds: number;
  graceRemainingSeconds?: number;
  plannedDurationSeconds?: number;
  overtimeSeconds?: number;
  timeUpHoldElapsedSeconds?: number;
  timeUpHoldTargetSeconds?: number;
  isPaused?: boolean;
  eventConcluded?: boolean;
}

export interface DerivedTimerDisplay {
  phase: VisualTimerPhase;
  headline: string;
  subHeadline: string;
  digits: string;
  countdownSeconds?: number;
  extraSeconds?: number;
  totalOvertimeSeconds?: number;
  holdSecondsLeft?: number;
  shouldBlink: boolean;
  isDanger: boolean;
}

export function deriveTimerDisplayPhase(input: TimerPhaseInput): DerivedTimerDisplay {
  const {
    timerStatus = 'ACTIVE',
    runMode = 'continuous',
    remainingSeconds,
    graceRemainingSeconds = 0,
    plannedDurationSeconds = 0,
    overtimeSeconds,
    timeUpHoldElapsedSeconds = 0,
    timeUpHoldTargetSeconds = 5,
    isPaused = false,
    eventConcluded = false
  } = input;

  if (eventConcluded || timerStatus === 'COMPLETED') {
    return {
      phase: 'END_OF_EVENT',
      headline: 'TIME UP',
      subHeadline: 'END OF EVENT',
      digits: '00:00',
      shouldBlink: false,
      isDanger: true
    };
  }

  const rawOvertime = overtimeSeconds ?? (remainingSeconds < 0 ? Math.abs(remainingSeconds) : 0);

  if (isPaused || timerStatus === 'PAUSED' || timerStatus === 'HOLD') {
    const pausedDigits = graceRemainingSeconds > 0 && remainingSeconds <= 0
      ? formatSeconds(graceRemainingSeconds)
      : remainingSeconds < 0
      ? `-${formatSeconds(rawOvertime)}`
      : formatSeconds(Math.max(0, remainingSeconds));
    return {
      phase: 'PAUSED',
      headline: timerStatus === 'HOLD' ? 'PROGRAMME HELD' : 'PAUSED',
      subHeadline: 'TIMER PAUSED',
      digits: pausedDigits,
      shouldBlink: false,
      isDanger: remainingSeconds <= 0
    };
  }

  if (timerStatus === 'GRACE') {
    const g = Math.max(0, Math.floor(graceRemainingSeconds));
    return {
      phase: 'GRACE',
      headline: 'GRACE PERIOD',
      subHeadline: 'AUTHORIZED EXTRA TIME',
      digits: formatSeconds(g),
      shouldBlink: g <= 5 && g > 0,
      isDanger: false
    };
  }

  if (timerStatus === 'UPCOMING') {
    return {
      phase: 'IDLE',
      headline: 'READY',
      subHeadline: 'STANDBY',
      digits: formatSeconds(Math.max(0, remainingSeconds)),
      shouldBlink: false,
      isDanger: false
    };
  }

  // Real Time Up reached (00:00 or past)
  if (timerStatus === 'TIME_UP' || remainingSeconds <= 0) {
    if (runMode === 'continuous') {
      const left = Math.max(0, Math.ceil(timeUpHoldTargetSeconds - timeUpHoldElapsedSeconds));
      return {
        phase: 'TIME_UP_BLINK',
        headline: 'TIME UP',
        subHeadline: left > 0 ? `NEXT ACTIVITY IN ${left}s` : 'ADVANCING…',
        digits: '00:00',
        holdSecondsLeft: left,
        shouldBlink: true,
        isDanger: true
      };
    }

    // Approval mode:
    // Stage 1: First 5 seconds at real time up -> smooth blinking TIME UP
    // Stage 2: After 5 seconds -> thick red blinking EXTRA TIME (-00:01, -00:02...) + blinking danger icon
    if (rawOvertime <= timeUpHoldTargetSeconds) {
      return {
        phase: 'TIME_UP_BLINK',
        headline: 'TIME UP',
        subHeadline: 'APPROVAL MODE · WRAP UP NOW',
        digits: '00:00',
        totalOvertimeSeconds: rawOvertime,
        shouldBlink: true,
        isDanger: true
      };
    }

    const extraSeconds = rawOvertime - timeUpHoldTargetSeconds;
    return {
      phase: 'EXTRA_TIME_BLINK',
      headline: 'EXTRA TIME USED',
      subHeadline: `USING EXTRA TIME (-${formatSeconds(rawOvertime)} TOTAL)`,
      digits: `-${formatSeconds(extraSeconds)}`,
      extraSeconds,
      totalOvertimeSeconds: rawOvertime,
      shouldBlink: true,
      isDanger: true
    };
  }

  // Pre-end final 10 seconds ("BIG TIME UP IN 10, 9, 8, 7, 6 ... till real time up")
  if (plannedDurationSeconds > 10 && remainingSeconds <= 10 && remainingSeconds >= 1) {
    const secs = Math.ceil(remainingSeconds);
    return {
      phase: 'TIME_UP_IN',
      headline: 'TIME UP IN',
      subHeadline: 'FINAL COUNTDOWN TO TIME UP',
      digits: String(secs),
      countdownSeconds: secs,
      shouldBlink: false,
      isDanger: secs <= 3
    };
  }

  return {
    phase: 'COUNTDOWN',
    headline: timerStatus === 'WARNING' ? 'ENDING SOON' : 'REMAINING',
    subHeadline: '',
    digits: formatSeconds(Math.max(0, remainingSeconds)),
    shouldBlink: false,
    isDanger: false
  };
}
