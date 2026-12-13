import { CSSProperties, useEffect, useState } from 'react';
import { DisplaySync } from '../../services/displaySync';
import { StorageService } from '../../services/storage';
import { DisplaySyncMessage, LowerThirdPreset } from '../../types';
import { formatSeconds } from '../../utils/timeFormatters';
import { brandIcon } from '../../assets/branding';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';

export function ObsLowerThirdView() {
  const [state, setState] = useState<DisplaySyncMessage | null>(null);
  const [config, setConfig] = useState(() => {
    const saved = StorageService.getSettings().obsLowerThird!;
    const initial = new URLSearchParams(window.location.search).get('preset') as LowerThirdPreset;
    return ['minimal', 'modern', 'broadcast', 'church_service', 'fullscreen'].includes(initial) ? { ...saved, preset: initial } : saved;
  });
  useEffect(() => {
    document.documentElement.style.backgroundColor = 'transparent'; document.body.style.backgroundColor = 'transparent';
    const unsubscribe = DisplaySync.subscribe(msg => { setState(msg); if (msg.obsLowerThirdConfig) setConfig(msg.obsLowerThirdConfig); });
    return () => { unsubscribe(); document.documentElement.style.backgroundColor = ''; document.body.style.backgroundColor = ''; };
  }, []);
  if (!state || state.currentSegmentName === 'Programme Idle') return <div className="fixed bottom-8 left-8 text-white bg-slate-950/80 rounded-xl p-3 text-sm">TIMEFLOW LOWER THIRD STANDBY</div>;
  const derived = deriveTimerDisplayPhase({
    timerStatus: state.timerStatus,
    runMode: state.runMode,
    remainingSeconds: state.remainingSeconds,
    graceRemainingSeconds: state.graceRemainingSeconds,
    plannedDurationSeconds: state.plannedDurationSeconds,
    overtimeSeconds: state.overtimeSeconds,
    timeUpHoldElapsedSeconds: state.timeUpHoldElapsedSeconds,
    timeUpHoldTargetSeconds: state.timeUpHoldTargetSeconds,
    isPaused: state.isPaused || state.timerStatus === 'PAUSED' || state.timerStatus === 'HOLD',
    eventConcluded: state.eventConcluded
  });
  const grace = derived.phase === 'GRACE';
  const overtime = derived.phase === 'TIME_UP_BLINK' || derived.phase === 'EXTRA_TIME_BLINK' || derived.phase === 'END_OF_EVENT';
  const position = { 'bottom-left': 'bottom-8 left-8', 'bottom-center': 'bottom-8 left-1/2 -translate-x-1/2', 'bottom-right': 'bottom-8 right-8', 'top-left': 'top-8 left-8', 'top-right': 'top-8 right-8' }[config.position];
  const preset = config.preset;
  const style: CSSProperties = {
    width: preset === 'fullscreen' ? '100%' : `${config.widthPercent}%`, maxWidth: 'calc(100vw - 32px)',
    fontFamily: config.fontFamily === 'serif' ? 'Georgia, serif' : config.fontFamily === 'mono' ? 'ui-monospace, monospace' : 'inherit', textAlign: config.textAlign,
    background: config.bgStyle === 'transparent' ? 'transparent' : preset === 'church_service' || config.bgStyle === 'church-burgundy'
      ? `rgba(38, 10, 25, ${config.bgOpacity})` : config.bgStyle === 'gradient-navy' ? `linear-gradient(105deg, rgba(12,25,55,${config.bgOpacity}), rgba(4,8,19,${config.bgOpacity}))` : `rgba(8,15,30,${config.bgOpacity})`,
    borderColor: config.showBorder ? overtime ? '#ef4444' : preset === 'church_service' ? '#d4af37' : config.borderColor || config.accentColor : 'transparent',
    borderRadius: preset === 'minimal' ? 999 : preset === 'fullscreen' ? 0 : 20, color: overtime ? '#f87171' : grace ? '#fcd34d' : '#fff'
  };
  return <div data-lower-third-preset={preset} className={`fixed z-50 overflow-hidden border shadow-2xl ${preset === 'fullscreen' ? 'bottom-0 left-0 !max-w-full' : position}`} style={style}>
    {preset === 'broadcast' && <div className="h-1.5" style={{ background: overtime ? '#ef4444' : config.accentColor }} />}
    <div className={`flex items-center justify-between ${preset === 'minimal' ? 'px-5 py-3 gap-3' : 'p-5 gap-5'}`}>
      {preset === 'modern' && <img src={brandIcon} alt="TIMEFLOW" className="h-10 w-10 flex-none object-contain" />}
      <div className="min-w-0 flex-1">
        {config.showEventTitle && preset !== 'minimal' && <div data-tf-event-title className="uppercase tracking-widest mb-1" style={{ color: preset === 'church_service' ? '#d4af37' : config.accentColor }}>{state.eventTitle}</div>}
        {config.showCurrentSegment && <div data-tf-title className={`font-bold line-clamp-2 ${preset === 'church_service' ? 'font-serif' : ''}`}>{derived.phase === 'END_OF_EVENT' ? 'END OF EVENT' : state.currentSegmentName}</div>}
        {config.showStatus && preset !== 'minimal' && <div className="text-[10px] uppercase tracking-widest mt-1 opacity-80">{derived.headline}</div>}
      </div>
      <div className="text-right flex-none max-w-[55%]">
        <CrazeTimerDisplay derived={derived} variant="obs-compact" useAppearanceVar />
        {config.showUsedTime && preset !== 'minimal' && <div className="text-[10px] text-slate-300 mt-2">USED {formatSeconds(state.usedSeconds || 0)}</div>}
      </div>
    </div>
  </div>;
}
