import { useState } from 'react';
import { TimerEngine } from '../../services/timerEngine';
import { formatSeconds } from '../../utils/timeFormatters';

function datetimeValue(timestamp: number): string {
  const date = new Date(timestamp);
  const local = new Date(timestamp - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function SchedulePolicyDialog({ mode, onClose }: { mode: 'shift' | 'rebalance'; onClose: () => void }) {
  const status = TimerEngine.getDeadlineStatus();
  const [target, setTarget] = useState(status ? datetimeValue(Math.max(status.targetAt, status.projectedAt)) : '');
  const [useLatest, setUseLatest] = useState(false);
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof TimerEngine.getDeadlineRebalance> | null>(null);
  const currentId = TimerEngine.getCurrentItem()?.id;
  const revision = TimerEngine.getSession()?.controlRevision || 0;
  const prepare = () => { try {
    if (!status) throw new Error('Set a target end time in the event before changing deadline policy.');
    if (mode === 'shift') {
      const value = new Date(target).getTime();
      if (!Number.isFinite(value) || value <= status.targetAt || status.latestAt && value > status.latestAt) throw new Error('Choose a finish time after the target and no later than the latest acceptable end.');
    } else { const next = TimerEngine.getDeadlineRebalance(useLatest); if (next.requiredSeconds === 0) throw new Error('The programme already fits this finish clock. Continue keeps the current allowances.'); if (next.recoveredSeconds === 0) throw new Error('No upcoming flexible activity can be reduced. Shift the target or manually correct an upcoming duration.'); setPreview(next); }
    setReview(true); setError('');
  } catch (cause) { setReview(false); setError((cause as Error).message); } };
  const apply = () => { try {
    if (currentId !== TimerEngine.getCurrentItem()?.id || revision !== (TimerEngine.getSession()?.controlRevision || 0)) throw new Error('The live programme changed. Reopen and review the policy.');
    if (mode === 'shift') TimerEngine.shiftTarget(new Date(target).getTime());
    else TimerEngine.applyDeadlineRebalance(useLatest, currentId, revision);
    onClose();
  } catch (cause) { setError((cause as Error).message); setReview(false); } };
  return <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-4 text-white" onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label={`${mode} deadline`} className="w-full max-w-lg space-y-4 rounded-3xl border border-blue-500/40 bg-[#0c172c] p-6 shadow-2xl">
      <h2 className="text-xl font-black capitalize">{mode} finish policy</h2>
      <p className="text-sm text-slate-300">Continue keeps every allowance. Shift moves the target without changing activity times. Rebalance reduces only upcoming flexible time.</p>
      {status ? <div className="rounded-xl bg-[#14233d] p-3 text-sm space-y-1"><p>Target: {new Date(status.targetAt).toLocaleString()}</p><p>Latest acceptable: {status.latestAt ? new Date(status.latestAt).toLocaleString() : 'Not set'}</p><p>Projected finish: {new Date(status.projectedAt).toLocaleString()}</p></div> : <p className="text-amber-200">This event has no target finish clock.</p>}
      {mode === 'shift' ? <label className="block text-sm">New target finish<input aria-label="New target finish" type="datetime-local" className="tf-input mt-1" value={target} onChange={event => { setTarget(event.target.value); setReview(false); }} /></label> : <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={useLatest} disabled={!status?.latestAt} onChange={event => { setUseLatest(event.target.checked); setReview(false); }} /> Use latest acceptable end instead of target</label>}
      {review && <div className="rounded-xl border border-amber-500/40 p-3 text-sm"><strong>Review before applying</strong>{mode === 'shift' ? <p>All activity allowances remain unchanged. New target: {new Date(target).toLocaleString()}.</p> : preview && <><p>Need to recover {formatSeconds(preview.requiredSeconds)}; upcoming flexible time can recover {formatSeconds(preview.recoveredSeconds)}.</p><p>Still late: {formatSeconds(preview.shortfallSeconds)}.</p>{preview.changes.map(change => <p key={change.itemId}>{TimerEngine.getFlattenedItems().find(item => item.id === change.itemId)?.name}: {formatSeconds(change.oldSeconds)} → {formatSeconds(change.newSeconds)}</p>)}</>}</div>}
      {error && <p role="alert" className="text-red-300 text-sm">{error}</p>}
      <div className="flex justify-end gap-2"><button className="tf-button" onClick={onClose}>Cancel</button><button className="tf-button !bg-blue-600" onClick={review ? apply : prepare}>{review ? 'Confirm policy' : 'Review policy'}</button></div>
    </div>
  </div>;
}
