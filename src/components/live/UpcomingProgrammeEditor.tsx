import { useState } from 'react';
import { DisplaySyncMessage, UpcomingProgrammeChange } from '../../types';
import { durationInput, parseDurationInput } from '../../utils/timeInput';

type Row = { id: string; name: string; personInCharge: string; duration: string; isFlexible: boolean; parentIds: string[] };

export function UpcomingProgrammeEditor({ state, onApply, onClose }: {
  state: Pick<DisplaySyncMessage, 'programmeDetails' | 'programme' | 'currentItemId' | 'controlRevision' | 'timerStatus' | 'graceRemainingSeconds' | 'remainingSeconds' | 'targetEndTimestamp'>;
  onApply: (change: UpcomingProgrammeChange) => Promise<void> | void;
  onClose: () => void;
}) {
  const details = state.programmeDetails || (state.programme || []).map(item => ({ ...item, isFlexible: false, parentIds: [], type: 'segment' as const }));
  const currentIndex = details.findIndex(item => item.id === state.currentItemId);
  const original = details.slice(currentIndex + 1);
  const [rows, setRows] = useState<Row[]>(() => original.map(item => ({ id: item.id, name: item.name,
    personInCharge: item.personInCharge || '', duration: durationInput(item.duration), isFlexible: item.isFlexible, parentIds: item.parentIds })));
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const update = (id: string, patch: Partial<Row>) => { setReview(false); setRows(value => value.map(row => row.id === id ? { ...row, ...patch } : row)); };
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const fromIdx = rows.findIndex(r => r.id === dragId);
    const toIdx = rows.findIndex(r => r.id === targetId);
    if (fromIdx < 0 || toIdx < 0 || rows[fromIdx].parentIds.join('/') !== rows[toIdx].parentIds.join('/')) return;
    setReview(false);
    setRows(value => {
      const next = [...value];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };
  const move = (index: number, step: number) => {
    const other = rows[index + step];
    if (!other || rows[index].parentIds.join('/') !== other.parentIds.join('/')) return;
    setReview(false); setRows(value => { const result = [...value]; [result[index], result[index + step]] = [result[index + step], result[index]]; return result; });
  };
  const validated = (): UpcomingProgrammeChange => ({
    currentItemId: state.currentItemId || '', expectedRevision: state.controlRevision || 0,
    rows: rows.map(row => ({ id: row.id, name: row.name.trim(), personInCharge: row.personInCharge.trim(), durationSeconds: parseDurationInput(row.duration), isFlexible: row.isFlexible }))
  });
  const prepare = () => { try {
    const change = validated();
    if (change.rows.some(row => !row.name)) throw new Error('Every activity needs a title.');
    setError(''); setReview(true);
  } catch (e) { setError((e as Error).message); } };
  const apply = async () => { try { setBusy(true); setError(''); await onApply(validated()); onClose(); }
    catch (e) { setError((e as Error).message); setReview(false); } finally { setBusy(false); } };
  let proposedEnd = '';
  let proposedEndAt = 0;
  try { const seconds = rows.reduce((sum, row) => sum + parseDurationInput(row.duration), Math.max(0, state.timerStatus === 'GRACE' ? state.graceRemainingSeconds : state.remainingSeconds));
    proposedEndAt = Date.now() + seconds * 1000; proposedEnd = new Date(proposedEndAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch { /* field error is displayed before apply */ }
  const differences = original.flatMap((item, index) => {
    const nextIndex = rows.findIndex(row => row.id === item.id);
    if (nextIndex < 0) return [`Remove ${item.name}`];
    const row = rows[nextIndex]; const changes: string[] = [];
    if (row.name.trim() !== item.name) changes.push(`title: ${item.name} → ${row.name.trim()}`);
    if (row.personInCharge.trim() !== (item.personInCharge || '')) changes.push(`person: ${item.personInCharge || 'none'} → ${row.personInCharge.trim() || 'none'}`);
    if (row.duration !== durationInput(item.duration)) changes.push(`time: ${durationInput(item.duration)} → ${row.duration}`);
    if (row.isFlexible !== item.isFlexible) changes.push(`${item.isFlexible ? 'flexible' : 'fixed'} → ${row.isFlexible ? 'flexible' : 'fixed'}`);
    if (index !== nextIndex) changes.push(`order: ${index + 1} → ${nextIndex + 1}`);
    return changes.length ? [`${item.name}: ${changes.join('; ')}`] : [];
  });
  return <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-3 text-white" onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape' && !busy) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label="Edit upcoming programme" className="flex max-h-[94vh] w-full max-w-3xl flex-col rounded-3xl border border-blue-500/40 bg-[#0c172c] shadow-2xl">
      <header className="border-b border-white/10 p-5"><h2 className="text-xl font-black">Edit upcoming programme</h2><p className="mt-1 text-sm text-slate-300">Current and completed activities stay locked. These edits affect this run only.</p></header>
      <div className="overflow-y-auto p-4 space-y-3">
        {!rows.length && <p className="text-sm text-amber-200">No upcoming activities remain. Use Insert activity if a new item is needed.</p>}
        {rows.map((row, index) => <div key={row.id} draggable onDragStart={() => setDragId(row.id)} onDragOver={e => { if (dragId && dragId !== row.id) e.preventDefault(); }} onDrop={e => { e.preventDefault(); dropOn(row.id); setDragId(null); }} onDragEnd={() => setDragId(null)} className="grid gap-2 rounded-2xl border border-slate-700 bg-[#111f38] p-3 sm:grid-cols-[24px_1fr_145px] cursor-grab active:cursor-grabbing">
          <div className="hidden sm:flex items-center justify-center text-slate-500 select-none" title="Drag to reorder">⋮⋮</div>
          <div className="space-y-2"><label className="block text-xs text-slate-300">Activity title<input aria-label={`Title ${index + 1}`} className="tf-input mt-1" maxLength={160} value={row.name} onChange={event => update(row.id, { name: event.target.value })} /></label>
            <label className="block text-xs text-slate-300">Person in charge<input aria-label={`Person in charge ${index + 1}`} className="tf-input mt-1" maxLength={120} value={row.personInCharge} onChange={event => update(row.id, { personInCharge: event.target.value })} /></label></div>
          <div className="space-y-2"><label className="block text-xs text-slate-300">Duration MM:SS<input aria-label={`Duration ${index + 1}`} className="tf-input mt-1 font-mono" value={row.duration} onChange={event => update(row.id, { duration: event.target.value })} /></label>
            <label className="flex gap-2 text-xs text-slate-300"><input type="checkbox" checked={row.isFlexible} onChange={event => update(row.id, { isFlexible: event.target.checked })} />Flexible</label>
            <div className="flex gap-1"><button aria-label={`Move ${row.name} up`} className="tf-button !px-2" disabled={index === 0 || row.parentIds.join('/') !== rows[index - 1]?.parentIds.join('/')} onClick={() => move(index, -1)}>↑</button><button aria-label={`Move ${row.name} down`} className="tf-button !px-2" disabled={index === rows.length - 1 || row.parentIds.join('/') !== rows[index + 1]?.parentIds.join('/')} onClick={() => move(index, 1)}>↓</button><button aria-label={`Remove ${row.name}`} className="tf-button !px-2 !text-red-300" onClick={() => { setReview(false); setRows(value => value.filter(item => item.id !== row.id)); }}>Remove</button></div>
          </div>
        </div>)}
        {review && <section className="rounded-2xl border border-amber-500/40 bg-amber-950/20 p-4 text-sm space-y-2"><strong>Review before applying</strong><p>{original.length} upcoming activities → {rows.length}. Projected finish: {proposedEnd || 'Correct a duration'}.</p>{state.targetEndTimestamp && proposedEndAt > 0 && <p>{proposedEndAt > state.targetEndTimestamp ? `Later than target by ${durationInput(Math.ceil((proposedEndAt - state.targetEndTimestamp) / 1000))}` : 'Within target finish'}.</p>}<ul className="list-disc pl-5">{differences.length ? differences.map((difference, index) => <li key={index}>{difference}</li>) : <li>No activity values changed.</li>}</ul><p>Corrections are recorded in the run history. The saved preset stays unchanged.</p></section>}
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-white/10 p-4"><button disabled={busy} className="tf-button" onClick={onClose}>Cancel</button>{review ? <button disabled={busy} className="tf-button !bg-blue-600" onClick={() => void apply()}>{busy ? 'Applying…' : 'Confirm changes'}</button> : <button className="tf-button !bg-blue-600" onClick={prepare}>Review changes</button>}</footer>
    </div>
  </div>;
}
