import { CSSProperties, ReactNode, useEffect, useState } from 'react';
import { DisplayOutput, DisplaySyncMessage } from '../../types';
import { DisplaySync } from '../../services/displaySync';
import { normalizeAppearance } from '../../services/displayAppearance';
import { StorageService } from '../../services/storage';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';

export function DisplayAppearanceFrame({ output, children }: { output: DisplayOutput; children: ReactNode }) {
  const [state, setState] = useState<DisplaySyncMessage | null>(null);
  useEffect(() => DisplaySync.subscribe(setState), []);
  const profile = normalizeAppearance(state?.displayAppearance || StorageService.getSettings().displayAppearance)[output];
  const lower = output === 'obsLower' || output === 'obsTimer';
  const derived = deriveTimerDisplayPhase({
    timerStatus: state?.timerStatus,
    runMode: state?.runMode,
    remainingSeconds: state?.remainingSeconds || 0,
    graceRemainingSeconds: state?.graceRemainingSeconds || 0,
    plannedDurationSeconds: state?.plannedDurationSeconds || 0,
    overtimeSeconds: state?.overtimeSeconds,
    timeUpHoldElapsedSeconds: state?.timeUpHoldElapsedSeconds || 0,
    timeUpHoldTargetSeconds: state?.timeUpHoldTargetSeconds ?? 5,
    isPaused: state?.isPaused,
    eventConcluded: state?.eventConcluded
  });
  const charCount = derived.phase === 'TIME_UP_BLINK'
    ? 7
    : derived.phase === 'END_OF_EVENT'
    ? 12
    : derived.phase === 'EXTRA_TIME_BLINK'
    ? derived.digits.length + 2
    : Math.max(3, derived.digits.length);
  const style = {
    '--tf-timer-scale': profile.timerScale, '--tf-timer-weight': profile.timerWeight,
    '--tf-title-scale': profile.titleScale, '--tf-event-scale': profile.eventTitleScale,
    '--tf-digit-count': charCount,
    '--tf-timer-base': lower ? '2.5vw' : '22vw', '--tf-title-base': lower ? '1.5vw' : '4.5vw',
    '--tf-event-base': lower ? '0.85vw' : '1.2vw', '--tf-timer-max-height': lower ? '14vh' : '42vh',
    '--tf-timer-max-width': lower ? '48vw' : '90vw'
  } as CSSProperties;
  return <div className="tf-display" data-output={output} style={style}>{children}</div>;
}
