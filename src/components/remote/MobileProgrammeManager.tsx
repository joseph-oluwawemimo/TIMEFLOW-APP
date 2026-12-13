import { useState } from 'react';
import { EventModel, ProgrammeItem } from '../../types';
import { normalizeClock, resolveClockWindow, summarizeBudget } from '../../services/clockSchedule';
import { ProgrammeExportModal } from '../programme/ProgrammeExportModal';
import { durationInput, parseDurationInput } from '../../utils/timeInput';
import { formatSeconds } from '../../utils/timeFormatters';
import { findProgrammeItem, findProgrammeParent, validateProgrammeBudget } from '../../services/programmeBudget';

type Listed = { item: ProgrammeItem; depth: number };
function listItems(items: ProgrammeItem[], depth = 0): Listed[] {
  return items.flatMap(item => [{ item, depth }, ...listItems(item.children || [], depth + 1)]);
}
function editList(items: ProgrammeItem[], id: string, op: (items: ProgrammeItem[], index: number) => ProgrammeItem[]): ProgrammeItem[] {
  const index = items.findIndex(item => item.id === id);
  if (index >= 0) return op(items, index);
  return items.map(item => item.children?.length ? { ...item, children: editList(item.children, id, op) } : item);
}
function validateDraft(event: EventModel): void {
  if (!event.name.trim()) throw new Error('Enter a programme title.');
  resolveClockWindow(event);
  if (!event.items.length) throw new Error('Add at least one activity.');
  const check = (items: ProgrammeItem[]) => { for (const item of items) {
    if (!item.name.trim()) throw new Error('Every activity needs a title.');
    if (!Number.isInteger(item.plannedDuration) || item.plannedDuration < 1 || item.plannedDuration > 86400) throw new Error(`Invalid duration for ${item.name}.`);
    if (item.children && !item.children.length) throw new Error(`Group ${item.name} has no activities. Remove it or add a child.`);
    if (item.children?.length) {
      check(item.children);
      const used = item.children.reduce((sum, child) => sum + child.plannedDuration, 0);
      if (used > item.plannedDuration) throw new Error(`Activities inside ${item.name} exceed its group allowance by ${formatSeconds(used - item.plannedDuration)}.`);
    }
  } };
  check(event.items);
  validateProgrammeBudget(event.items);
}

export function MobileProgrammeManager({ source, isNew = false, standalone = false, onSave, onClose }: { source: EventModel; isNew?: boolean; standalone?: boolean; onSave: (event: EventModel, expectedUpdatedAt: string) => Promise<void>; onClose: () => void }) {
  const [draft, setDraft] = useState<EventModel>(() => { const copy = structuredClone(source); try { if (copy.startTime) copy.startTime = normalizeClock(copy.startTime); } catch { /* validation explains a malformed legacy value */ } return copy; });
  const [durations, setDurations] = useState<Record<string, string>>(() => Object.fromEntries(listItems(source.items).map(({ item }) => [item.id, durationInput(item.plannedDuration)])));
  const [review, setReview] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [exporting, setExporting] = useState(false);
  const mutate = (next: EventModel) => { setDraft(next); setReview(false); setError(''); };
  const edit = (id: string, patch: Partial<ProgrammeItem>) => {
    if (patch.plannedDuration !== undefined) {
      const parent = findProgrammeParent(draft.items, id);
      if (parent) {
        const available = parent.plannedDuration - (parent.children || []).filter(child => child.id !== id).reduce((sum, child) => sum + child.plannedDuration, 0);
        if (patch.plannedDuration > available) throw new Error(`Only ${formatSeconds(available)} is available in “${parent.name}” for “${findProgrammeItem(draft.items, id)?.name}”.`);
      }
    }
    const next = { ...draft, items: editList(draft.items, id, (items, index) => items.map((item, i) => i === index ? { ...item, ...patch } : item)) };
    if (patch.plannedDuration !== undefined) validateProgrammeBudget(next.items);
    mutate(next);
  };
  const move = (id: string, direction: number) => mutate({ ...draft, items: editList(draft.items, id, (items, index) => {
    const next = [...items], target = index + direction;
    if (target < 0 || target >= next.length) return next;
    [next[index], next[target]] = [next[target], next[index]]; return next;
  }) });
  const add = (id?: string) => {
    const now = new Date().toISOString();
    const item: ProgrammeItem = { id: `phone-${Date.now()}-${Math.random().toString(36).slice(2)}`, type: 'segment', name: 'New activity', personInCharge: '', plannedDuration: 300, isFlexible: true, warningThreshold: 0 };
    setDurations(value => ({ ...value, [item.id]: '05:00' }));
    mutate({ ...draft, items: id ? editList(draft.items, id, (items, index) => [...items.slice(0, index + 1), item, ...items.slice(index + 1)]) : [...draft.items, item], updatedAt: now });
  };
  const remove = (id: string, name: string) => { if (!window.confirm(`Remove “${name}” from this saved programme?`)) return;
    mutate({ ...draft, items: editList(draft.items, id, (items, index) => items.filter((_, i) => i !== index)) }); };
  const validateForm = () => { for (const { item } of listItems(draft.items)) if (parseDurationInput(durations[item.id] || '') !== item.plannedDuration) throw new Error(`Correct the duration for ${item.name}.`); validateDraft(draft); };
  const prepare = () => { try { validateForm(); setReview(true); setError(''); } catch (cause) { setError((cause as Error).message); } };
  const save = async () => { try { validateForm(); setBusy(true); setError(''); await onSave(draft, source.updatedAt); onClose(); }
    catch (cause) { setError((cause as Error).message); setReview(false); } finally { setBusy(false); } };
  const clock = (() => { try { return resolveClockWindow(draft); } catch { return null; } })();
  const budget = summarizeBudget(draft.items, clock?.budgetSeconds ?? null);
  return <div className="fixed inset-0 z-[140] overflow-y-auto bg-[#07101f] p-3 text-white" onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape' && !busy) onClose(); }}>
    <div className="mx-auto max-w-2xl space-y-4 pb-16">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-700 bg-[#07101f] py-3"><div><p className="text-xs uppercase tracking-widest text-blue-300">{standalone ? 'Offline programme planner' : 'Phone programme manager'}</p><h2 className="text-xl font-black">{isNew ? 'Create a new program' : 'Edit saved program'}</h2><p className="text-xs text-slate-400">{standalone ? 'Saved on this device. Transfer to the projection laptop when you are together.' : isNew ? 'The laptop operator must approve your proposal before it is saved.' : 'The active run stays unchanged.'}</p></div><button className="tf-button" onClick={onClose}>Close</button></header>
      <section className="rounded-2xl border border-slate-700 bg-[#101d34] p-4 space-y-3"><h3 className="font-bold">1 · Program details</h3><label className="block text-sm">Programme title<input className="tf-input mt-1" value={draft.name} onChange={event => mutate({ ...draft, name: event.target.value })} placeholder="Sunday service" /></label>
      <div className="grid grid-cols-2 gap-3"><label className="text-sm">Date<input type="date" className="tf-input mt-1" value={draft.date} onChange={event => mutate({ ...draft, date: event.target.value })} /></label><label className="text-sm">Run mode<select className="tf-input mt-1" value={draft.runMode || 'continuous'} onChange={event => mutate({ ...draft, runMode: event.target.value as EventModel['runMode'] })}><option value="continuous">Continuous</option><option value="approval">Approval</option></select></label><label className="text-sm">Start<input type="time" className="tf-input mt-1" value={draft.startTime || ''} onChange={event => mutate({ ...draft, startTime: event.target.value })} /></label><label className="text-sm">Target end<input type="time" className="tf-input mt-1" value={draft.targetEndTime || ''} onChange={event => mutate({ ...draft, targetEndTime: event.target.value })} /></label><label className="text-sm col-span-2">Latest acceptable end<input type="time" className="tf-input mt-1" value={draft.latestEndTime || ''} onChange={event => mutate({ ...draft, latestEndTime: event.target.value })} /></label></div>
      <div className="flex gap-4 text-xs"><label><input type="checkbox" checked={!!draft.targetEndNextDay} onChange={event => mutate({ ...draft, targetEndNextDay: event.target.checked })} /> Target next day</label><label><input type="checkbox" checked={!!draft.latestEndNextDay} onChange={event => mutate({ ...draft, latestEndNextDay: event.target.checked })} /> Latest next day</label></div>
      <label className="block text-sm">General notes<textarea className="tf-input mt-1" rows={2} value={draft.notes || ''} onChange={event => mutate({ ...draft, notes: event.target.value })} /></label></section>
      <section className="space-y-3"><div><h3 className="font-bold">2 · Running order</h3><p className="text-sm text-slate-400">Add each activity, its allowance and person in charge. Use arrows to rearrange.</p></div>
      <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 p-3 text-sm">Fixed {formatSeconds(budget.fixedSeconds)} · Flexible {formatSeconds(budget.flexibleSeconds)} · Assigned {formatSeconds(budget.assignedSeconds)}{budget.unallocatedSeconds !== null && <span className={budget.unallocatedSeconds < 0 ? ' text-red-300' : ' text-emerald-300'}> · {budget.unallocatedSeconds < 0 ? 'Over by' : 'Available'} {formatSeconds(Math.abs(budget.unallocatedSeconds))}</span>}</div>
      <div className="flex flex-wrap gap-2"><button className="tf-button !bg-blue-700" onClick={() => add()}>+ Add activity</button><button className="tf-button" onClick={() => { try { validateDraft(draft); setExporting(true); } catch (cause) { setError((cause as Error).message); } }}>Generate PDF / image</button></div>
      <div className="space-y-3">{listItems(draft.items).map(({ item, depth }) => <article key={item.id} className="rounded-xl border border-slate-700 bg-[#101d34] p-3 space-y-2" style={{ marginLeft: Math.min(depth * 12, 36) }}>
        <div className="grid grid-cols-[1fr_105px] gap-2"><label className="text-xs">Activity<input aria-label={`Activity ${item.name}`} className="tf-input mt-1" value={item.name} onChange={event => edit(item.id, { name: event.target.value })} /></label><label className="text-xs">Minutes:seconds<input aria-label={`Duration ${item.name}`} className="tf-input mt-1 font-mono" value={durations[item.id] || ''} onChange={event => { const value = event.target.value; setDurations(previous => ({ ...previous, [item.id]: value })); setReview(false); if (/^\d+:\d{2}$/.test(value)) { try { edit(item.id, { plannedDuration: parseDurationInput(value) }); } catch (cause) { setError((cause as Error).message); } } }} /></label></div>
        <label className="block text-xs">Person in charge<input aria-label={`Person in charge ${item.name}`} className="tf-input mt-1" value={item.personInCharge || ''} onChange={event => edit(item.id, { personInCharge: event.target.value })} /></label>
        <label className="block text-xs">Phone number (optional)<input aria-label={`Phone number ${item.name}`} type="tel" maxLength={32} className="tf-input mt-1" value={item.personPhone || ''} onChange={event => edit(item.id, { personPhone: event.target.value })} /></label>
        <div className="flex flex-wrap items-center gap-2 text-xs"><label><input type="checkbox" checked={item.isFlexible} onChange={event => edit(item.id, { isFlexible: event.target.checked })} /> Flexible</label><button className="tf-button !px-2" onClick={() => move(item.id, -1)}>↑</button><button className="tf-button !px-2" onClick={() => move(item.id, 1)}>↓</button><button className="tf-button !px-2" onClick={() => add(item.id)}>Add after</button><button className="tf-button !px-2 !text-red-300" onClick={() => remove(item.id, item.name)}>Remove</button>{depth > 0 && <span className="text-slate-400">Inside group</span>}</div>
      </article>)}</div></section>
      {review && <p className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3 text-sm">Review: {listItems(draft.items).length} activities. {standalone ? 'Save this programme on this device. You can export a transfer file afterward.' : isNew ? 'Send this order to the laptop. It will appear as a pending proposal until the operator approves or declines it.' : 'Saving changes the saved preset on the laptop. The live run stays unchanged.'}</p>}
      {error && <p role="alert" className="text-red-300 text-sm">{error}</p>}
      <div className="flex justify-end gap-2"><button className="tf-button" onClick={onClose}>Cancel</button><button className="tf-button !bg-blue-600" disabled={busy} onClick={review ? () => void save() : prepare}>{review ? standalone ? 'Save on this device' : isNew ? 'Send for laptop approval' : 'Confirm saved changes' : 'Review program'}</button></div>
    </div>
    {exporting && <ProgrammeExportModal event={draft} onClose={() => setExporting(false)} />}
  </div>;
}
