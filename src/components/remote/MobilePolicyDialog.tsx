import { useState } from 'react';
import { DisplaySyncMessage, MobileRemoteActionType, ProgrammeItem } from '../../types';
import { proposeDeadlineRebalance } from '../../services/clockSchedule';
import { formatSeconds } from '../../utils/timeFormatters';

function dateInput(timestamp: number) { const date = new Date(timestamp); return new Date(timestamp - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
export function MobilePolicyDialog({ state, mode, onApply, onClose }: {
  state: DisplaySyncMessage; mode: 'shift' | 'rebalance'; onApply: (action: MobileRemoteActionType, payload: unknown) => Promise<void>; onClose: () => void;
}) {
  const [value, setValue] = useState(state.targetEndTimestamp ? dateInput(Math.max(state.targetEndTimestamp, state.projectedEndTimestamp || state.targetEndTimestamp)) : '');
  const [useLatest, setUseLatest] = useState(false); const [review, setReview] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const prepare = () => { try {
    if (!state.targetEndTimestamp) throw new Error('This event has no target finish clock. Edit its saved programme first.');
    if (mode === 'shift') { const timestamp = new Date(value).getTime();
      if (!Number.isFinite(timestamp) || timestamp <= state.targetEndTimestamp || state.latestEndTimestamp && timestamp > state.latestEndTimestamp) throw new Error('Choose a new target after the current target and no later than latest acceptable end.'); }
    else { if (useLatest && !state.latestEndTimestamp) throw new Error('No latest acceptable end is set.'); if (proposal?.requiredSeconds === 0) throw new Error('The programme already fits this finish clock. Continue keeps the current allowances.'); if (proposal?.recoveredSeconds === 0) throw new Error('No upcoming flexible activity can be reduced.'); }
    setReview(true); setError('');
  } catch (cause) { setError((cause as Error).message); } };
  const details = state.programmeDetails || [];
  const items: ProgrammeItem[] = details.map(item => ({ id: item.id, name: item.name, type: item.type, personInCharge: item.personInCharge, plannedDuration: item.duration, isFlexible: item.isFlexible, warningThreshold: 0 }));
  let proposal: ReturnType<typeof proposeDeadlineRebalance> | null = null;
  if (mode === 'rebalance' && state.targetEndTimestamp) proposal = proposeDeadlineRebalance(items, details.findIndex(item => item.id === state.currentItemId), state.remainingSeconds,
    new Date(useLatest && state.latestEndTimestamp || state.targetEndTimestamp), new Date());
  const apply = async () => { try { setBusy(true); await onApply(mode === 'shift' ? 'SHIFT_TARGET' : 'APPLY_REBALANCE', mode === 'shift' ? { timestamp: new Date(value).getTime() } : { useLatest }); onClose(); }
    catch (cause) { setError((cause as Error).message); setReview(false); } finally { setBusy(false); } };
  return <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-3 text-white" onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape' && !busy) onClose(); }}><div role="dialog" aria-modal="true" aria-label={`${mode} finish`} className="w-full max-w-lg space-y-4 rounded-2xl border border-blue-500/40 bg-[#0d172b] p-5">
    <h2 className="text-xl font-black capitalize">{mode} finish</h2><p className="text-sm text-slate-300">Target: {state.targetEndTimestamp ? new Date(state.targetEndTimestamp).toLocaleString() : 'Not set'} · Latest: {state.latestEndTimestamp ? new Date(state.latestEndTimestamp).toLocaleString() : 'Not set'}</p>
    {mode === 'shift' ? <label className="block text-sm">New target<input className="tf-input mt-1" type="datetime-local" value={value} onChange={event => { setValue(event.target.value); setReview(false); }} /></label> : <label className="text-sm flex gap-2"><input type="checkbox" checked={useLatest} disabled={!state.latestEndTimestamp} onChange={event => { setUseLatest(event.target.checked); setReview(false); }} />Use latest acceptable end</label>}
    {review && <div className="rounded-xl border border-amber-500/40 p-3 text-sm"><strong>Review before applying</strong>{mode === 'shift' ? <p>Every activity keeps its time. New target: {new Date(value).toLocaleString()}.</p> : proposal && <><p>Need to recover {formatSeconds(proposal.requiredSeconds)}; can recover {formatSeconds(proposal.recoveredSeconds)} from upcoming flexible activities.</p><p>Remaining shortfall: {formatSeconds(proposal.shortfallSeconds)}.</p>{proposal.changes.map(change => <p key={change.itemId}>{details.find(item => item.id === change.itemId)?.name}: {formatSeconds(change.oldSeconds)} → {formatSeconds(change.newSeconds)}</p>)}</>}</div>}
    {error && <p role="alert" className="text-red-300 text-sm">{error}</p>}<div className="flex justify-end gap-2"><button className="tf-button" onClick={onClose}>Cancel</button><button className="tf-button !bg-blue-600" disabled={busy} onClick={review ? () => void apply() : prepare}>{review ? 'Confirm policy' : 'Review policy'}</button></div>
  </div></div>;
}
