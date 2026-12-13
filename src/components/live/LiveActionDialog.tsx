import { useEffect, useRef, useState } from 'react';
import { DisplaySyncMessage, MobileRemoteActionType } from '../../types';
import { parseDurationInput, durationInput } from '../../utils/timeInput';

export type LiveDialogMode = 'remaining' | 'join' | 'insert' | 'extra';
export function LiveActionDialog({ mode, state, onApply, onClose }: {
  mode: LiveDialogMode; state: Pick<DisplaySyncMessage, 'currentItemId' | 'remainingSeconds' | 'graceRemainingSeconds' | 'timerStatus' | 'programme'>;
  onApply: (action: MobileRemoteActionType, payload: any) => Promise<void> | void; onClose: () => void;
}) {
  const [itemId, setItemId] = useState(state.currentItemId || '');
  const [time, setTime] = useState(mode === 'remaining' ? durationInput(state.timerStatus === 'GRACE' ? state.graceRemainingSeconds : state.remainingSeconds) : mode === 'insert' || mode === 'extra' ? '05:00' : '00:00');
  const [method, setMethod] = useState('elapsed');
  const [name, setName] = useState(''); const [person, setPerson] = useState('');
  const [position, setPosition] = useState('after'); const [extend, setExtend] = useState(false);
  const [extraDirection, setExtraDirection] = useState<'add' | 'remove'>('add');
  const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { const previous = document.activeElement as HTMLElement; panel.current?.focus(); return () => previous?.focus(); }, []);
  const programme = state.programme || [];
  const selected = programme.find(item => item.id === itemId);
  const currentIndex = programme.findIndex(item => item.id === state.currentItemId);
  const title = mode === 'remaining' ? 'Set remaining time' : mode === 'join' ? 'Start from an activity' : mode === 'extra' ? (extraDirection === 'remove' ? 'Remove time from live timer' : 'Grant extra time') : 'Insert activity';
  const submit = async () => {
    try {
      const parsed = parseDurationInput(time);
      const seconds = mode === 'extra' ? (extraDirection === 'remove' ? -Math.abs(parsed) : Math.abs(parsed)) : parsed;
      if (mode === 'remaining' && seconds === 0 && !confirm) throw new Error('Confirm setting the timer to zero. Continuous mode will move on.');
      setBusy(true); setError('');
      if (mode === 'remaining') await onApply('SET_REMAINING', seconds);
      else if (mode === 'extra') await onApply('ADD_TIME', seconds);
      else if (mode === 'join') {
        if (!selected) throw new Error('Choose an activity.');
        const elapsedSeconds = method === 'remaining' ? selected.duration - seconds : seconds;
        if (elapsedSeconds < 0) throw new Error('Remaining time cannot exceed the activity allowance. Use Set Remaining Time to extend the live timer.');
        if (!confirm) throw new Error('Confirm changing the current activity.');
        await onApply('JOIN_ACTIVITY', { itemId, elapsedSeconds, allowOvertime: confirm });
      } else await onApply('INSERT_ACTIVITY', { anchorId: itemId, position, name, personInCharge: person, durationSeconds: seconds, extendGroup: extend });
      onClose();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-[120] bg-black/80 p-4 flex items-center justify-center" onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape' && !busy) onClose(); }}>
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0d182b] border border-blue-500/30 p-6 space-y-4 text-white">
      <h2 className="text-xl font-bold">{title}</h2><p className="text-xs text-slate-400">This run only. Your saved preset stays unchanged. The timer keeps running unless you pause it.</p>
      {(mode === 'insert' || mode === 'join') && <label className="block text-sm">{mode === 'insert' ? 'Insert beside' : 'Activity'}<select aria-label="Activity" className="tf-input mt-1" value={itemId} onChange={e => setItemId(e.target.value)}>{programme.filter((_, index) => mode !== 'insert' || index >= currentIndex).map(item => <option key={item.id} value={item.id}>{item.name} ({durationInput(item.duration)})</option>)}</select></label>}
      {mode === 'insert' && <><label className="block text-sm">Position<select className="tf-input mt-1" value={position} onChange={e => setPosition(e.target.value)}><option value="after">After selected activity</option><option value="before">Before selected activity</option></select></label><label className="block text-sm">Activity title<input aria-label="New activity title" className="tf-input mt-1" maxLength={160} value={name} onChange={e => setName(e.target.value)} /></label><label className="block text-sm">Person in charge<input className="tf-input mt-1" maxLength={120} value={person} onChange={e => setPerson(e.target.value)} /></label></>}
      {mode === 'join' && <label className="block text-sm">Time entry<select className="tf-input mt-1" value={method} onChange={e => setMethod(e.target.value)}><option value="elapsed">Time already used</option><option value="remaining">Time remaining</option></select></label>}
      {mode === 'extra' && (
        <div className="flex gap-2">
          <button
            type="button"
            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors ${extraDirection === 'add' ? 'bg-blue-600 border-blue-400 text-white' : 'bg-[#141e33] border-slate-700 text-slate-300'}`}
            onClick={() => setExtraDirection('add')}
          >
            + Add Extra Time
          </button>
          <button
            type="button"
            className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-colors ${extraDirection === 'remove' ? 'bg-red-700 border-red-500 text-white' : 'bg-[#141e33] border-slate-700 text-slate-300'}`}
            onClick={() => setExtraDirection('remove')}
          >
            − Remove Time
          </button>
        </div>
      )}
      <label className="block text-sm">{mode === 'extra' ? (extraDirection === 'remove' ? 'Time to remove' : 'Extra time') : mode === 'insert' ? 'Duration' : mode === 'remaining' || method === 'remaining' ? 'Time remaining' : 'Time already used'} (minutes:seconds)<input aria-label="Time minutes:seconds" inputMode="numeric" className="tf-input mt-1 font-mono" value={time} onChange={e => setTime(e.target.value)} placeholder="07:30" /></label>
      {mode === 'insert' && <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={extend} onChange={e => setExtend(e.target.checked)} />If inside a group, extend its allowance. Never shorten existing activities.</label>}
      {(mode === 'remaining' || mode === 'join') && <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} />I confirm changing the live {mode === 'join' ? 'activity' : 'timer, including zero if entered'}.</label>}
      {mode === 'join' && <p className="text-xs text-amber-200">If already-used time reaches or exceeds the allowance: Continuous advances; Approval waits. Confirmation above includes this zero/overtime action. Earlier alarms will not replay.</p>}
      {error && <p role="alert" className="text-red-300 text-sm">{error}</p>}
      <div className="flex justify-end gap-3"><button disabled={busy} className="tf-button" onClick={onClose}>Cancel</button><button disabled={busy} className="tf-button !bg-blue-600" onClick={() => void submit()}>{busy ? 'Applying…' : 'Apply to this run'}</button></div>
    </div>
  </div>;
}
