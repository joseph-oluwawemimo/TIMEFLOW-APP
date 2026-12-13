import React, { useState } from 'react';
import { Sparkles, ArrowRight, ArrowLeft, X, CheckCircle2, Play, Tv, Shield, Clock } from 'lucide-react';

interface InteractiveTourOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchDemoEvent: () => void;
}

interface TourStep {
  title: string;
  badge: string;
  description: string;
  highlightAction?: string;
  icon: any;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: 'Welcome to TIMEFLOW',
    badge: 'Step 1 of 8 · Concept',
    description: 'TIMEFLOW is not merely a countdown timer—it is an offline intelligent event control system. It structures events, manages transitions, enforces time, and keeps your entire programme on track.',
    icon: Sparkles
  },
  {
    title: 'Hierarchical Programme Builder',
    badge: 'Step 2 of 8 · Structure',
    description: 'Organize programmes into unlimited nested sub-programmes (e.g. Thanksgiving → Family Thanksgiving → Presentation). Every activity has its own planned duration, speaker information, and private operator cues.',
    icon: Clock
  },
  {
    title: 'Transitions as First-Class Objects',
    badge: 'Step 3 of 8 · Realism',
    description: 'Real events have movement and stage changes. TIMEFLOW treats transitions ("Move to Classes", "Stage Setup") as distinct scheduled blocks with their own gentle chime notifications.',
    icon: CheckCircle2
  },
  {
    title: 'Monotonic Precision Timing Engine',
    badge: 'Step 4 of 8 · Reliability',
    description: 'The timing brain runs 100% offline using high-resolution system timestamps. It never drifts, survives app reloads, and continuously monitors schedule health ("On Schedule", "X Min Behind").',
    icon: Clock
  },
  {
    title: 'Grace Periods (+1m, +3m, +5m)',
    badge: 'Step 5 of 8 · Control',
    description: 'When an activity needs extra time, click [+5 GRACE]. The system authorizes extra time without rewriting or destroying the original planned schedule, maintaining complete audit integrity.',
    icon: Shield
  },
  {
    title: 'Time-Up & Voice Escalation',
    badge: 'Step 6 of 8 · Authority',
    description: 'When time expires, TIMEFLOW insists. Visual alerts pulse boldly, accompanied by escalating parametric audio alarms and offline synthesized voice announcements ("Time is up").',
    icon: Play
  },
  {
    title: 'Projector & Second-Screen Projection',
    badge: 'Step 7 of 8 · Presentation',
    description: 'Pop out a dedicated audience display onto a TV or projector via zero-latency BroadcastChannel sync. Your private operator notes and controls stay hidden on your laptop screen.',
    icon: Tv
  },
  {
    title: 'Schedule Recovery & Analytics (V1.5)',
    badge: 'Step 8 of 8 · Intelligence',
    description: 'Behind schedule? TIMEFLOW identifies upcoming flexible segments and recommends safe time savings. Afterward, review complete segment-by-segment planned vs actual variance tables.',
    icon: Sparkles
  }
];

export const InteractiveTourOverlay: React.FC<InteractiveTourOverlayProps> = ({
  isOpen,
  onClose,
  onLaunchDemoEvent
}) => {
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0);

  if (!isOpen) return null;

  const currentStep = TOUR_STEPS[currentStepIdx];
  const Icon = currentStep.icon;
  const isLast = currentStepIdx === TOUR_STEPS.length - 1;

  const handleNext = () => {
    if (isLast) {
      onLaunchDemoEvent();
      onClose();
    } else {
      setCurrentStepIdx(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    setCurrentStepIdx(prev => Math.max(0, prev - 1));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="w-full max-w-lg rounded-2xl bg-gradient-to-b from-[#152238] to-[#0B1220] border border-blue-500/40 shadow-2xl p-6 sm:p-8 space-y-6">
        {/* Step Indicator and Close */}
        <div className="flex items-center justify-between">
          <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold tracking-wider text-blue-400 bg-blue-500/10 border border-blue-500/30 uppercase">
            {currentStep.badge}
          </span>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
            title="Skip Tour"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Showcase */}
        <div className="space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shadow-inner">
            <Icon className="w-7 h-7" />
          </div>

          <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            {currentStep.title}
          </h3>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed font-light">
            {currentStep.description}
          </p>
        </div>

        {/* Progress Dots */}
        <div className="flex items-center justify-center gap-1.5 pt-2">
          {TOUR_STEPS.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentStepIdx(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === currentStepIdx
                  ? 'w-6 bg-blue-500'
                  : 'w-1.5 bg-slate-700 hover:bg-slate-500'
              }`}
            />
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-between pt-4 border-t border-[#1E2E4A]">
          <button
            onClick={handlePrev}
            disabled={currentStepIdx === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
            >
              Skip
            </button>

            <button
              onClick={handleNext}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-600 shadow-lg shadow-blue-500/25 transition-all transform hover:scale-105"
            >
              <span>{isLast ? 'Launch Demo Event' : 'Next Step'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
