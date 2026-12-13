import React, { useState } from 'react';
import { Zap, Play, Clock, X, ListChecks } from 'lucide-react';
import { EventModel, ProgrammeItem } from '../../types';
import { parseDurationInput, durationInput } from '../../utils/timeInput';

const QUICK_ACTIVITIES = [
  'Praise & Worship',
  'Opening Prayer',
  'Choir Ministration',
  'Word / Sermon',
  'Offering',
  'Testimonies',
  'Announcements',
  'Altar Call',
  'Benediction'
];

const QUICK_MINUTES = [3, 5, 10, 15, 20, 30, 45];

interface EmergencyTimerModalProps {
  mode: 'start' | 'next';
  isOpen: boolean;
  onClose: () => void;
  existingEvents?: EventModel[];
  queuedItems?: ProgrammeItem[];
  onStartEmergency?: (payload: {
    eventName: string;
    firstActivityName: string;
    durationSeconds: number;
    personInCharge?: string;
    queuedItems?: ProgrammeItem[];
  }) => void;
  onStartNext?: (payload: {
    name: string;
    durationSeconds: number;
    personInCharge?: string;
    sourceItemId?: string;
  }) => void;
}

export const EmergencyTimerModal: React.FC<EmergencyTimerModalProps> = ({
  mode,
  isOpen,
  onClose,
  existingEvents = [],
  queuedItems = [],
  onStartEmergency,
  onStartNext
}) => {
  const [eventName, setEventName] = useState(`Live Service — ${new Date().toLocaleDateString()}`);
  const [activityName, setActivityName] = useState(
    queuedItems.length > 0 ? queuedItems[0].name : mode === 'start' ? 'Praise & Worship' : ''
  );
  const [personInCharge, setPersonInCharge] = useState(
    queuedItems.length > 0 ? (queuedItems[0].personInCharge || '') : ''
  );
  const [selectedSourceId, setSelectedSourceId] = useState<string | undefined>(
    queuedItems.length > 0 ? queuedItems[0].id : undefined
  );
  const [durationText, setDurationText] = useState('10:00');
  const [selectedEventQueue, setSelectedEventQueue] = useState<string>('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const pickedEvent = existingEvents.find(e => e.id === selectedEventQueue);
  const effectiveQueue: ProgrammeItem[] = pickedEvent
    ? pickedEvent.items.flatMap(it => (it.children && it.children.length > 0 ? it.children : [it]))
    : queuedItems;

  const handleLoadFromEvent = (evtId: string) => {
    setSelectedEventQueue(evtId);
    const evt = existingEvents.find(e => e.id === evtId);
    if (evt) {
      setEventName(evt.name);
      const flat = evt.items.flatMap(it => (it.children && it.children.length > 0 ? it.children : [it]));
      if (flat.length > 0) {
        setActivityName(flat[0].name);
        setPersonInCharge(flat[0].personInCharge || '');
        setSelectedSourceId(flat[0].id);
        if (flat[0].plannedDuration > 0) {
          setDurationText(durationInput(flat[0].plannedDuration));
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const cleanName = activityName.trim();
      if (!cleanName) throw new Error('Enter an activity name (for example: Praise & Worship).');
      const secs = parseDurationInput(durationText);
      if (secs <= 0) throw new Error('Duration must be at least 00:01.');

      if (mode === 'start' && onStartEmergency) {
        const remainingQueue = selectedSourceId
          ? effectiveQueue.filter(q => q.id !== selectedSourceId)
          : effectiveQueue;
        onStartEmergency({
          eventName: eventName.trim() || `Live Emergency Event`,
          firstActivityName: cleanName,
          durationSeconds: secs,
          personInCharge: personInCharge.trim() || undefined,
          queuedItems: remainingQueue
        });
        onClose();
      } else if (mode === 'next' && onStartNext) {
        onStartNext({
          name: cleanName,
          durationSeconds: secs,
          personInCharge: personInCharge.trim() || undefined,
          sourceItemId: selectedSourceId
        });
        onClose();
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 select-none">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'start' ? 'Emergency Timer' : 'Next Emergency Activity'}
        className="w-full max-w-xl rounded-3xl border border-amber-500/40 bg-[#0A1120] p-6 shadow-2xl space-y-5 text-white max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black uppercase tracking-wide text-white">
                {mode === 'start' ? 'Emergency Timer (On-The-Fly Event)' : 'Next Activity & Duration'}
              </h2>
              <p className="text-xs text-slate-400">
                {mode === 'start'
                  ? 'No full schedule ready? Start live immediately and set each activity time as you go. Pauses between items and builds the report chronologically.'
                  : 'Enter the next activity title and time limit. Previous activity time is saved to the chronological report.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'start' && (
          <div className="space-y-3">
            {existingEvents.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Optional: Load Activity List From Saved Event
                </label>
                <select
                  value={selectedEventQueue}
                  onChange={e => handleLoadFromEvent(e.target.value)}
                  className="tf-input text-xs"
                >
                  <option value="">-- Blank Emergency Event (Type as you go) --</option>
                  {existingEvents.map(evt => (
                    <option key={evt.id} value={evt.id}>
                      {evt.name} ({evt.items.length} items)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Event Title
              </label>
              <input
                type="text"
                className="tf-input text-sm font-bold"
                maxLength={160}
                value={eventName}
                onChange={e => setEventName(e.target.value)}
                placeholder="e.g. Sunday Service"
              />
            </div>
          </div>
        )}

        {/* Queued / Untimed activities waiting from selected event */}
        {effectiveQueue.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-300">
              <ListChecks className="w-3.5 h-3.5" />
              <span>Tap queued activity ({effectiveQueue.length} left)</span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {effectiveQueue.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActivityName(item.name);
                    setPersonInCharge(item.personInCharge || '');
                    setSelectedSourceId(item.id);
                    if (item.plannedDuration > 0) setDurationText(durationInput(item.plannedDuration));
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    selectedSourceId === item.id
                      ? 'bg-blue-600 border-blue-400 text-white'
                      : 'bg-[#111C31] border-[#1E2E4A] text-slate-300 hover:border-blue-500/50'
                  }`}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quick activity chips */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Activity Name {mode === 'next' ? '' : '(1st Segment)'}
          </label>
          <input
            type="text"
            className="tf-input text-base font-bold"
            maxLength={160}
            value={activityName}
            onChange={e => {
              setActivityName(e.target.value);
              setSelectedSourceId(undefined);
            }}
            placeholder="e.g. Praise & Worship, Sermon, Announcements"
            autoFocus
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {QUICK_ACTIVITIES.map(preset => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setActivityName(preset);
                  setSelectedSourceId(undefined);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  activityName === preset
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-[#111C31] border-[#1E2E4A] text-slate-300 hover:text-white'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Duration Quick Picks & Exact Input */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Set Time (MM:SS)</span>
            </label>
            <input
              type="text"
              value={durationText}
              onChange={e => setDurationText(e.target.value)}
              className="w-28 rounded-xl border border-amber-500/40 bg-[#060A14] px-3 py-1.5 text-center font-craze-timer text-xl font-black text-white focus:outline-none focus:border-amber-400"
              placeholder="10:00"
            />
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
            {QUICK_MINUTES.map(min => {
              const targetStr = `${String(min).padStart(2, '0')}:00`;
              return (
                <button
                  key={min}
                  type="button"
                  onClick={() => setDurationText(targetStr)}
                  className={`py-2 rounded-xl text-xs font-black font-mono border transition-all ${
                    durationText === targetStr
                      ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.5)]'
                      : 'bg-[#111C31] border-[#1E2E4A] text-slate-200 hover:border-amber-500/50'
                  }`}
                >
                  {min}m
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            Speaker / Lead (Optional)
          </label>
          <input
            type="text"
            className="tf-input text-xs"
            maxLength={120}
            value={personInCharge}
            onChange={e => setPersonInCharge(e.target.value)}
            placeholder="e.g. Pastor Daniel"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-xs font-semibold text-red-200">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
          <button type="button" onClick={onClose} className="tf-button !bg-slate-800">
            Cancel
          </button>
          <button
            type="submit"
            className="tf-button !bg-amber-500 hover:!bg-amber-400 !text-black !border-amber-300 !px-6 !py-3 font-black flex items-center gap-2 shadow-[0_0_25px_rgba(245,158,11,0.4)]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{mode === 'start' ? 'Start Emergency Timer' : 'Start Next Activity'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
