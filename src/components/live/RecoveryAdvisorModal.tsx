import React from 'react';
import { Sparkles, Check, X, ShieldCheck } from 'lucide-react';
import { RecoveryProposal } from '../../services/timerEngine';
import { formatDurationHuman } from '../../utils/timeFormatters';

interface RecoveryAdvisorModalProps {
  proposal: RecoveryProposal;
  onApply: (proposal: RecoveryProposal) => void;
  onClose: () => void;
}

export const RecoveryAdvisorModal: React.FC<RecoveryAdvisorModalProps> = ({
  proposal,
  onApply,
  onClose
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg rounded-2xl bg-[#111C31] border border-[#F5B942]/60 shadow-2xl p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#F5B942]/15 text-[#F5B942]">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white tracking-wide">
                Schedule Recovery Advisor
              </h3>
              <p className="text-xs text-slate-400">
                TIMEFLOW V1.5 Schedule Intelligence
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Diagnosis */}
        <div className="p-3.5 rounded-xl bg-[#0B1220] border border-[#1E2E4A] space-y-1.5 text-xs">
          <div className="flex items-center justify-between font-mono">
            <span className="text-slate-400">Current Programme Delay:</span>
            <span className="text-red-400 font-bold">+{formatDurationHuman(proposal.totalDelaySeconds)}</span>
          </div>
          <div className="flex items-center justify-between font-mono">
            <span className="text-slate-400">Recoverable from Flexible Segments:</span>
            <span className="text-[#F5B942] font-bold">-{formatDurationHuman(proposal.recoverableSeconds)}</span>
          </div>
          <p className="text-slate-400 pt-1 border-t border-[#1E2E4A]">
            The following upcoming flexible segments can be reduced without disrupting fixed programme items:
          </p>
        </div>

        {/* Reduction Table */}
        <div className="space-y-2 max-h-56 overflow-y-auto">
          {proposal.proposals.map(item => (
            <div
              key={item.itemId}
              className="flex items-center justify-between p-3 rounded-xl bg-[#152238] border border-[#1E2E4A] text-xs"
            >
              <div>
                <h4 className="font-semibold text-white">{item.name}</h4>
                <div className="text-[11px] text-slate-400 font-mono">
                  {formatDurationHuman(item.originalPlanned)} → <strong className="text-emerald-400">{formatDurationHuman(item.recommendedPlanned)}</strong>
                </div>
              </div>

              <div className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 font-mono font-bold text-[11px]">
                -{formatDurationHuman(item.reductionSeconds)}
              </div>
            </div>
          ))}
        </div>

        {/* Human in the loop reassurance */}
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>TIMEFLOW will never modify timings without explicit operator approval.</span>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#1E2E4A]">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-[#0B1220] border border-[#1E2E4A]"
          >
            Keep Original Timing
          </button>

          <button
            onClick={() => onApply(proposal)}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-[#0B1220] bg-[#F5B942] hover:bg-[#F5B942]/90 shadow-lg shadow-[#F5B942]/20 transition-all"
          >
            <Check className="w-4 h-4" />
            <span>Approve & Apply Recovery</span>
          </button>
        </div>
      </div>
    </div>
  );
};
