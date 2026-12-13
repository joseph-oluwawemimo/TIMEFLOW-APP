import React, { useEffect, useRef, useState } from 'react';
import { brandIcon, transitionVideo } from '../../assets/branding';
import { ProgrammeTransition } from '../../types';
import { TimerEngine } from '../../services/timerEngine';
import { DisplaySync } from '../../services/displaySync';

const RECENT_TRANSITION_MS = 2400;

const Animation: React.FC<{ onFinish: () => void; splash?: boolean; transition?: ProgrammeTransition; compact?: boolean; onPause?: () => void }> = ({ onFinish, splash, transition, compact, onPause }) => {
  const [failed, setFailed] = useState(false);
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    // Clamped strictly to 2 - 3 seconds max (2400ms)
    const fallback = window.setTimeout(onFinish, reducedMotion || failed ? 1500 : RECENT_TRANSITION_MS);
    return () => clearTimeout(fallback);
  }, [onFinish, reducedMotion, failed]);
  return (
    <div role="dialog" aria-label={splash ? 'TIMEFLOW startup splash' : 'TIMEFLOW activity transition'} className={compact
      ? 'pointer-events-none fixed left-1/2 top-6 z-[80] w-[min(380px,90vw)] -translate-x-1/2 overflow-hidden rounded-2xl border border-blue-500/30 bg-[#070E20] shadow-2xl p-3'
      : 'fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black/75 p-4 backdrop-blur-md animate-fade-in'}>
      <div className="w-[min(380px,92vw)] rounded-3xl border border-blue-500/30 bg-[#070D1E] p-5 shadow-[0_0_50px_rgba(37,99,235,0.25)] flex flex-col items-center text-center">
        {failed || reducedMotion ? (
          <div className="flex flex-col items-center gap-3 py-2">
            <img src={brandIcon} alt="TIMEFLOW" className="h-16 w-16 object-contain" />
            <h1 className="text-2xl font-black tracking-tight text-white">TIMEFLOW</h1>
          </div>
        ) : (
          <video
            key={transition?.id || 'splash'}
            src={transitionVideo}
            poster={brandIcon}
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={onFinish}
            onLoadedMetadata={event => {
              const video = event.currentTarget;
              // Accelerate playback if video duration is longer than 2.3s so it never passes 2-3s
              if (video.duration && video.duration > 2.3) {
                video.playbackRate = Math.min(3, video.duration / 2.2);
              }
              void video.play().catch(error => { console.error('TIMEFLOW animation autoplay could not start:', error); setFailed(true); });
            }}
            onError={event => { console.error('TIMEFLOW branding video could not play:', event.currentTarget.error); setFailed(true); }}
            className="max-h-[160px] w-auto max-w-[260px] rounded-xl object-contain shadow-lg"
          />
        )}
        <div className="mt-3">
          <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-blue-300">Control the flow of time</p>
          {transition && <p className="mt-1 text-xs font-semibold text-white">{transition.fromName} <span className="mx-1 text-amber-300">→</span> {transition.toName}</p>}
          {!compact && (
            <div className="mt-3 flex items-center justify-center gap-2">
              {onPause && <button type="button" onClick={onPause} className="rounded-full border border-amber-300/30 px-3 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/10">Pause</button>}
              <button type="button" onClick={onFinish} className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-bold text-slate-300 hover:bg-white/10">Skip</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const StartupSplash: React.FC = () => {
  const [visible, setVisible] = useState(() => {
    try { return sessionStorage.getItem('timeflow_startup_shown_v1') !== 'true'; }
    catch (error) { console.error('TIMEFLOW could not read splash state:', error); return true; }
  });
  const finish = React.useCallback(() => {
    try { sessionStorage.setItem('timeflow_startup_shown_v1', 'true'); }
    catch (error) { console.error('TIMEFLOW could not save splash state:', error); }
    setVisible(false);
  }, []);
  return visible ? <Animation splash onFinish={finish} /> : null;
};

export const TransitionAnimation: React.FC<{ source?: 'controller' | 'display'; compact?: boolean }> = ({ source = 'controller', compact }) => {
  const [transition, setTransition] = useState<ProgrammeTransition | null>(null);
  const lastSeen = useRef('');
  const finish = React.useCallback(() => setTransition(null), []);
  useEffect(() => {
    const receive = (next?: ProgrammeTransition) => {
      if (!next || next.id === lastSeen.current) return;
      lastSeen.current = next.id;
      if (Date.now() - next.occurredAt >= 0 && Date.now() - next.occurredAt < RECENT_TRANSITION_MS) setTransition(next);
    };
    return source === 'controller'
      ? TimerEngine.subscribe(session => receive(session?.lastTransition))
      : DisplaySync.subscribe(message => receive(message.transition));
  }, [source]);
  return transition ? <Animation key={transition.id} transition={transition} compact={compact} onFinish={finish} onPause={source === 'controller' ? () => TimerEngine.pauseTimer() : undefined} /> : null;
};

export { Animation as BrandAnimationPreview };
