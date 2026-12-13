import { useState } from 'react';
import { EventModel } from '../../types';
import { flattenProgrammeTree } from '../../utils/treeFlattener';
import { parseDurationInput, durationInput } from '../../utils/timeInput';
import { localDateKey, localDateTime, resolveClockWindow, suggestClockPosition } from '../../services/clockSchedule';

type StartChoice = 'normal' | 'suggested' | 'activity';

export function StartProgrammeDialog({ event, onStart, onClose }: { event: EventModel; onStart: (index: number, elapsed: number, allowOvertime: boolean, runDate: string) => void; onClose: () => void }) {
  const activities = flattenProgrammeTree(event.items);
  const [index, setIndex] = useState(0); const [time, setTime] = useState('00:00'); const [method, setMethod] = useState('elapsed'); const [error, setError] = useState('');
  const [choice, setChoice] = useState<StartChoice>('normal');
  const [actualStartClock, setActualStartClock] = useState('');
  const [runDate, setRunDate] = useState(() => localDateKey());
  const runEvent = { ...event, date: runDate };
  const selected = activities[index];
  const [confirmOvertime, setConfirmOvertime] = useState(false);
  let preview: number | null = null;
  try { const seconds = choice === 'normal' ? 0 : method === 'clock' ? Math.floor((Date.now() - localDateTime(runDate, actualStartClock).getTime()) / 1000) : parseDurationInput(time); preview = choice === 'normal' ? activities[0]?.plannedDuration ?? null : method === 'remaining' ? seconds : (selected?.plannedDuration || 0) - seconds; } catch { /* incomplete input is validated on Start */ }
  let windowDescription = '';
  let suggested: ReturnType<typeof suggestClockPosition> | null = null;
  let suggestionError = '';
  try { const window = resolveClockWindow(runEvent); if (window.targetAt) windowDescription = `Target end ${window.targetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${Math.max(0, Math.floor((window.targetAt.getTime() - Date.now()) / 60000))} minutes left by the local clock.`; if (window.startAt) suggested = suggestClockPosition(event.items, window.startAt, new Date()); }
  catch (e) { suggestionError = (e as Error).message; }
  const useClockSuggestion = () => { try {
    if (!suggested) throw new Error(suggestionError || 'Set a planned start in Programme Builder to suggest a schedule position.');
    setChoice('suggested'); setIndex(suggested.index); setMethod('elapsed'); setTime(durationInput(suggested.elapsedSeconds)); setConfirmOvertime(false); setError('');
  } catch (e) { setError((e as Error).message); } };
  const startNormal = () => { setChoice('normal'); setIndex(0); setMethod('elapsed'); setTime('00:00'); setConfirmOvertime(false); setError(''); };
  const startAtActivity = () => { setChoice('activity'); setIndex(0); setMethod('elapsed'); setTime('00:00'); setConfirmOvertime(false); setError(''); };
  const start = () => { try {
    if (!selected) throw new Error('Select an activity.');
    resolveClockWindow(runEvent);
    const value = choice === 'normal' ? 0 : method === 'clock' ? Math.floor((Date.now() - localDateTime(runDate, actualStartClock).getTime()) / 1000) : parseDurationInput(time);
    const elapsed = choice === 'normal' ? 0 : method === 'remaining' ? selected.plannedDuration - value : value;
    if (!selected || elapsed < 0) throw new Error('Time remaining cannot exceed the activity allowance. Use live time adjustment after starting to extend it.');
    if (elapsed >= selected.plannedDuration && !confirmOvertime) throw new Error('Confirm starting at zero/overtime. Continuous moves to the next activity; Approval waits.');
    onStart(choice === 'normal' ? 0 : index, elapsed, confirmOvertime, runDate);
  } catch (e) { setError((e as Error).message); } };
  return <div className="fixed inset-0 z-[120] overflow-y-auto bg-black/80 p-4" onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') onClose(); }}><div role="dialog" aria-modal="true" aria-label="Start programme" className="mx-auto my-[min(8vh,64px)] w-full max-w-3xl space-y-5 rounded-3xl border border-blue-500/30 bg-[#0d182b] p-5 text-white shadow-2xl sm:p-7">
    <header><p className="text-xs font-bold uppercase tracking-widest text-blue-300">Start program</p><h2 className="mt-1 text-2xl font-black">{event.name}</h2><p className="mt-2 text-sm text-slate-300">Choose how to join this program. Earlier activities are marked as passed; the saved order stays unchanged.</p></header>
    <label className="block text-sm text-slate-200">Actual run date<input aria-label="Actual run date" type="date" className="tf-input mt-1" value={runDate} onChange={e => setRunDate(e.target.value)} /><span className="mt-1 block text-xs text-slate-400">Defaults to today. The saved programme date remains {event.date}.</span></label>
    {windowDescription && <p className="rounded-xl border border-blue-500/30 bg-blue-950/30 p-3 text-sm text-blue-200">{windowDescription}</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      <button type="button" aria-pressed={choice === 'normal'} onClick={startNormal} className={`rounded-2xl border p-4 text-left ${choice === 'normal' ? 'border-blue-400 bg-blue-950/60 ring-1 ring-blue-400' : 'border-slate-700 bg-[#101d34]'}`}><strong className="block">Start normally</strong><span className="mt-1 block text-xs text-slate-300">Activity 1 · {activities[0]?.name || 'No activity'} · full allowance.</span></button>
      <button type="button" aria-pressed={choice === 'suggested'} disabled={!suggested} onClick={useClockSuggestion} className={`rounded-2xl border p-4 text-left disabled:opacity-50 ${choice === 'suggested' ? 'border-blue-400 bg-blue-950/60 ring-1 ring-blue-400' : 'border-slate-700 bg-[#101d34]'}`}><strong className="block">Use local-clock suggestion</strong><span className="mt-1 block text-xs text-slate-300">{suggested ? `${activities[suggested.index]?.name} · ${durationInput(suggested.elapsedSeconds)} already used${suggested.beyondPlan ? ' · beyond planned end' : ''}.` : suggestionError || 'Add a planned start time first.'}</span></button>
      <button type="button" aria-pressed={choice === 'activity'} onClick={startAtActivity} className={`rounded-2xl border p-4 text-left ${choice === 'activity' ? 'border-blue-400 bg-blue-950/60 ring-1 ring-blue-400' : 'border-slate-700 bg-[#101d34]'}`}><strong className="block">Choose an activity</strong><span className="mt-1 block text-xs text-slate-300">Pick the activity happening now and enter the time used or remaining.</span></button>
    </div>
    {choice === 'suggested' && <p className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3 text-xs text-amber-200">The clock gives a planned estimate. Confirm what is actually happening and adjust elapsed time if earlier activities ran late.</p>}
    {choice !== 'normal' && <section className="space-y-3 rounded-2xl border border-slate-700 bg-[#101d34] p-4"><h3 className="font-bold">Confirm position and time</h3><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Activity<select aria-label="Start from activity" className="tf-input mt-1" value={index} onChange={e => { setConfirmOvertime(false); setIndex(Number(e.target.value)); setTime(method === 'remaining' ? durationInput(activities[Number(e.target.value)].plannedDuration) : '00:00'); }}>{activities.map((item, i) => <option key={item.id} value={i}>{i + 1}. {item.name} ({durationInput(item.plannedDuration)})</option>)}</select></label><label className="block text-sm">Time entry<select aria-label="Time entry" className="tf-input mt-1" value={method} onChange={e => { setConfirmOvertime(false); setMethod(e.target.value); setTime(e.target.value === 'remaining' ? durationInput(selected?.plannedDuration || 0) : '00:00'); }}><option value="elapsed">Time already used</option><option value="remaining">Time remaining</option><option value="clock">Actual activity start clock</option></select></label></div>{method === 'clock' ? <label className="block text-sm">Activity actually started at<input aria-label="Actual activity start clock" type="time" className="tf-input mt-1 font-mono" value={actualStartClock} onChange={e => { setActualStartClock(e.target.value); setConfirmOvertime(false); }} /></label> : <label className="block text-sm">{method === 'elapsed' ? 'Already used' : 'Remaining'} (minutes:seconds)<input aria-label="Start time minutes:seconds" className="tf-input mt-1 font-mono" value={time} onChange={e => { setTime(e.target.value); setConfirmOvertime(false); }} placeholder="02:00" /></label>}</section>}
    {preview !== null && <p className="rounded-xl bg-blue-950/30 p-3 text-sm font-semibold text-blue-200">{preview < 0 ? `Already overtime by ${durationInput(-preview)}` : `Countdown starts at ${durationInput(preview)}`}</p>}
    {preview !== null && preview <= 0 && <label className="flex gap-2 text-xs text-amber-200"><input type="checkbox" checked={confirmOvertime} onChange={e => setConfirmOvertime(e.target.checked)} />I confirm zero/overtime. Continuous advances; Approval waits. Earlier alarms will not replay.</label>}
    <p className="text-xs text-blue-300">{event.runMode || 'continuous'} mode · time-up voice/bell settings are retained.</p>
    {error && <p role="alert" className="text-red-300 text-sm">{error}</p>}
    <div className="flex justify-end gap-3"><button className="tf-button" onClick={onClose}>Cancel</button><button className="tf-button !bg-blue-600" disabled={!selected} onClick={start}>Start programme</button></div>
  </div></div>;
}
