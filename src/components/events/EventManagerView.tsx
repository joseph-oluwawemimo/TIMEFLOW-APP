import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Layers,
  Clock,
  Play,
  Edit3,
  Copy,
  Trash2,
  Bookmark,
  Plus,
  Search,
  Volume2,
  Mic,
  Monitor,
  CheckCircle,
  Calculator,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Zap
} from 'lucide-react';
import { EventModel, ProgrammeItem } from '../../types';
import { StorageService } from '../../services/storage';
import { TimerEngine } from '../../services/timerEngine';
import { EmergencyTimerModal } from '../live/EmergencyTimerModal';
import { ConfirmModal } from '../common/ConfirmModal';
import { TimeAllocationCalculatorModal } from '../calculator/TimeAllocationCalculatorModal';
import { ProgrammeExportModal } from '../programme/ProgrammeExportModal';
import { resolveClockWindow } from '../../services/clockSchedule';
import { validateProgrammeBudget } from '../../services/programmeBudget';

interface EventManagerViewProps {
  onStartEvent: (event: EventModel) => void;
  onEditEvent: (event: EventModel) => void;
  onCreateNewEvent: () => void;
  onOpenVoiceStudio?: () => void;
  onGoToLive?: () => void;
}

export const EventManagerView: React.FC<EventManagerViewProps> = ({
  onStartEvent,
  onEditEvent,
  onCreateNewEvent,
  onOpenVoiceStudio,
  onGoToLive
}) => {
  const [activeTab, setActiveTab] = useState<'events' | 'templates' | 'previous'>('events');
  const [events, setEvents] = useState<EventModel[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);

  // Modal states
  const [itemToDelete, setItemToDelete] = useState<{ id: string; name: string; type: 'event' | 'template' } | null>(null);
  const [calculatorEvent, setCalculatorEvent] = useState<EventModel | null>(null);
  const [exportEvent, setExportEvent] = useState<EventModel | null>(null);
  const [templateNamePrompt, setTemplateNamePrompt] = useState<{ event: EventModel; defaultName: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadAllEvents = () => {
    const all = StorageService.getEvents();
    setEvents(all);
  };

  useEffect(() => {
    loadAllEvents();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const importPhoneProgramme = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Programme file exceeds the 2 MB import limit.');
      let parsed: unknown;
      try { parsed = JSON.parse(await file.text()); } catch (cause) { throw new Error(`Programme file is invalid JSON: ${(cause as Error).message}`); }
      const imported = parsed as EventModel;
      if (!imported || typeof imported.id !== 'string' || !imported.id || typeof imported.name !== 'string' || !imported.name.trim() || !Array.isArray(imported.items) || !imported.items.length) throw new Error('The file needs a programme ID, title, and activities.');
      resolveClockWindow(imported);
      validateProgrammeBudget(imported.items);
      if (StorageService.getEventById(imported.id)) throw new Error(`“${imported.name}” is already saved here. Open that copy instead of overwriting it.`);
      StorageService.saveEvent(imported);
      loadAllEvents();
      showToast(`Imported “${imported.name}” from the planner.`);
      onEditEvent(imported);
    } catch (cause) { console.error('TIMEFLOW phone programme import failed:', cause); showToast(`Import failed: ${(cause as Error).message}`); }
  };

  // Filter lists based on tab
  const savedEvents = events.filter(e => !e.isTemplate && (!e.lastRunDate || new Date(e.date).getTime() >= Date.now() - 86400000));
  const templates = events.filter(e => e.isTemplate);
  const previousEvents = events.filter(e => !e.isTemplate && (e.lastRunDate || new Date(e.date).getTime() < Date.now() - 86400000));

  const getCurrentList = () => {
    let list: EventModel[] = [];
    if (activeTab === 'events') list = savedEvents;
    else if (activeTab === 'templates') list = templates;
    else list = previousEvents;

    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(e => 
      e.name.toLowerCase().includes(q) || 
      e.items.some(i => i.name.toLowerCase().includes(q))
    );
  };

  // --- ACTIONS ---

  // 1. Loading a Template: CRITICAL: Original template remains untouched!
  // Creates a decoupled working copy: "Template Name — [Today's Date]"
  const handleLoadTemplate = (template: EventModel) => {
    const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const cleanBaseName = template.name.replace(/Template/gi, '').trim();
    
    // Deep clone items with fresh IDs
    const clonedItems: ProgrammeItem[] = template.items.map((item, idx) => ({
      ...item,
      id: `item-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`,
      children: item.children ? item.children.map((c, cIdx) => ({
        ...c,
        id: `subitem-${Date.now()}-${cIdx}-${Math.random().toString(36).substr(2, 4)}`
      })) : undefined
    }));

    const workingCopy: EventModel = {
      ...template,
      id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      name: `${cleanBaseName} — ${today}`,
      date: new Date().toISOString().split('T')[0],
      isTemplate: false,
      templateSourceId: template.id,
      items: clonedItems,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    StorageService.saveEvent(workingCopy);
    loadAllEvents();
    showToast(`Created working copy: "${workingCopy.name}" from template.`);
    onEditEvent(workingCopy);
  };

  // 2. Save As Template
  const handleInitiateSaveAsTemplate = (event: EventModel) => {
    const cleanName = event.name.replace(/—.*$/g, '').trim();
    setTemplateNamePrompt({
      event,
      defaultName: `${cleanName} Template`
    });
  };

  const handleConfirmSaveAsTemplate = (templateName: string) => {
    if (!templateNamePrompt) return;
    const src = templateNamePrompt.event;
    
    const newTemplate: EventModel = {
      ...src,
      id: `template-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      name: templateName.trim() || `${src.name} Template`,
      isTemplate: true,
      templateSourceId: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    StorageService.saveTemplate(newTemplate);
    loadAllEvents();
    setTemplateNamePrompt(null);
    showToast(`Saved reusable template: "${newTemplate.name}"`);
  };

  // 3. Duplicate Event
  const handleDuplicate = (event: EventModel) => {
    const duplicate: EventModel = {
      ...event,
      id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      name: `${event.name} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    StorageService.saveEvent(duplicate);
    loadAllEvents();
    showToast(`Duplicated "${event.name}"`);
  };

  // 4. Delete with ConfirmModal
  const handleDeleteConfirm = () => {
    if (!itemToDelete) return;
    StorageService.deleteEvent(itemToDelete.id);
    setEvents(prev => prev.filter(e => e.id !== itemToDelete.id));
    showToast(`Deleted "${itemToDelete.name}" successfully.`);
    setItemToDelete(null);
  };

  // 5. Activity Reordering inside Event
  const handleMoveActivity = (event: EventModel, index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= event.items.length) return;

    const newItems = [...event.items];
    const [moved] = newItems.splice(index, 1);
    newItems.splice(targetIdx, 0, moved);

    const updatedEvent = { ...event, items: newItems, updatedAt: new Date().toISOString() };
    StorageService.saveEvent(updatedEvent);
    setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
    showToast(`Reordered "${moved.name}"`);
  };

  const calculateTotalMinutes = (items: ProgrammeItem[]) => {
    const sec = items.reduce((sum, i) => sum + i.plannedDuration, 0);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const list = getCurrentList();

  return (
    <div className="min-h-screen bg-[#060A14] text-slate-100 p-4 sm:p-6 lg:p-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-8 z-50 flex items-center gap-2 px-4 py-3 rounded-xl bg-[#0F223D] border border-blue-500/40 text-blue-200 shadow-2xl animate-in slide-in-from-top-4 duration-200">
          <CheckCircle className="w-5 h-5 text-blue-400" />
          <span className="text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Top Header & Core Action Controls */}
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#1C2B48]">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-[0_0_20px_rgba(37,99,235,0.4)]">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                EVENT MANAGER
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                Centralized management for schedules, reusable templates, previous events, and behavioral controls.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-blue-500/30 bg-[#091022] px-4 py-2.5 text-sm font-bold text-blue-200">Import phone program<input type="file" accept=".json,.timeflow.json,application/json" className="sr-only" onChange={event => { void importPhoneProgramme(event.target.files?.[0]); event.target.value = ''; }} /></label>
          {onOpenVoiceStudio && (
            <button
              onClick={onOpenVoiceStudio}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#091022] hover:bg-[#111C31] text-indigo-400 border border-indigo-500/30 font-bold text-sm shadow-md transition-all"
            >
              <Mic className="w-4 h-4" />
              <span>Voice Studio</span>
            </button>
          )}

          <button
            onClick={() => setIsEmergencyOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-sm shadow-md transition-all"
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>Emergency Timer</span>
          </button>

          <button
            onClick={onCreateNewEvent}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm shadow-[0_0_20px_rgba(37,99,235,0.35)] transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Event</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs Bar */}
      <div className="max-w-7xl mx-auto mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#091022] border border-[#1C2B48] w-fit">
          <button
            onClick={() => setActiveTab('events')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
              activeTab === 'events'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Saved Events ({savedEvents.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('templates')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
              activeTab === 'templates'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            <span>Event Templates ({templates.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('previous')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
              activeTab === 'previous'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Previous Events ({previousEvents.length})</span>
          </button>
        </div>

        {/* Search Filter Input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeTab}...`}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#091022] border border-[#1C2B48] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>
      </div>

      {/* Main List Table / Cards View */}
      <div className="max-w-7xl mx-auto mt-6">
        {list.length === 0 ? (
          <div className="p-12 rounded-2xl bg-[#0A1124] border border-[#1C2B48] text-center">
            <Calendar className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-300">
              No {activeTab} found
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              {activeTab === 'templates'
                ? 'You can create reusable templates like "Sunday Service Template" or save any schedule as a template.'
                : activeTab === 'previous'
                ? 'Previous completed events will automatically appear here for rapid duplication or reuse.'
                : 'Create your first event schedule to begin precision countdown timing.'}
            </p>
            {activeTab === 'events' && (
              <button
                onClick={onCreateNewEvent}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>Create Schedule</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {list.map((event) => {
              const isExpanded = expandedEventId === event.id;
              const totalDurationFormatted = calculateTotalMinutes(event.items);

              return (
                <div
                  key={event.id}
                  className="rounded-2xl bg-[#0A1124] border border-[#1C2B48] p-5 hover:border-slate-700 transition-all shadow-lg"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Event Identity Info */}
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-lg font-bold text-white tracking-tight">
                          {event.name}
                        </span>
                        {event.isTemplate ? (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 border border-amber-500/30 text-[#F5B034]">
                            TEMPLATE
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/10 border border-blue-500/30 text-blue-400">
                            {event.date}
                          </span>
                        )}
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300">
                          {event.items.length} Activities
                        </span>
                      </div>

                      {/* Behavior Summary Matrix (Requirement 39 & 40) */}
                      <div className="mt-2.5 flex items-center gap-4 text-xs text-slate-400 flex-wrap">
                        <div className="flex items-center gap-1.5 text-slate-300 font-mono">
                          <Clock className="w-3.5 h-3.5 text-blue-400" />
                          <span>Duration: <strong>{totalDurationFormatted}</strong></span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                          <span>Alarm: <strong>{event.soundMode === 'off' ? 'OFF' : 'RINGING TONE'}</strong></span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Mic className="w-3.5 h-3.5 text-indigo-400" />
                          <span>Voice: <strong>{event.voiceMode ? event.voiceMode.toUpperCase() : 'TTS'}</strong></span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Monitor className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Display: <strong>{event.displayMode ? event.displayMode.replace('_', ' ').toUpperCase() : 'FULL CONFIDENCE'}</strong></span>
                        </div>
                      </div>
                    </div>

                    {/* Operational Action Buttons (Requirement 18: Zero fake buttons) */}
                    <div className="flex items-center gap-2 flex-wrap lg:justify-end">
                      {event.isTemplate ? (
                        /* LOAD TEMPLATE: Creates working copy without modifying original */
                        <button
                          onClick={() => handleLoadTemplate(event)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-all"
                          title="Load this template as a fresh editable event"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Load Template</span>
                        </button>
                      ) : (
                        /* START LIVE EVENT */
                        <button
                          onClick={() => onStartEvent(event)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-all"
                          title="Launch timer in Live Control Room"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Start Live</span>
                        </button>
                      )}

                      {/* EDIT */}
                      <button
                        onClick={() => onEditEvent(event)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-colors"
                        title="Edit schedule and activities"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button type="button" onClick={() => setExportEvent(event)} className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs font-bold text-blue-200">Generate Programme</button>

                      {/* CALCULATE TIME (Requirement 12-15) */}
                      <button
                        onClick={() => setCalculatorEvent(event)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#091D26] hover:bg-[#0E2C3A] text-emerald-400 font-semibold text-xs border border-emerald-500/30 transition-colors"
                        title="Open Time Allocation Calculator for this event"
                      >
                        <Calculator className="w-3.5 h-3.5" />
                        <span>Calculate Time</span>
                      </button>

                      {/* SAVE AS TEMPLATE (Requirement 4) */}
                      {!event.isTemplate && (
                        <button
                          onClick={() => handleInitiateSaveAsTemplate(event)}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1D1707] hover:bg-[#2A200B] text-amber-400 font-semibold text-xs border border-amber-500/30 transition-colors"
                          title="Save this event as a reusable template"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>Save as Template</span>
                        </button>
                      )}

                      {/* DUPLICATE */}
                      <button
                        onClick={() => handleDuplicate(event)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors"
                        title="Duplicate Event"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {/* DELETE (Requirement 17) */}
                      <button
                        onClick={() => setItemToDelete({ id: event.id, name: event.name, type: event.isTemplate ? 'template' : 'event' })}
                        className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-colors"
                        title="Delete Event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Expand / Collapse Activities Accordion */}
                      <button
                        onClick={() => setExpandedEventId(isExpanded ? null : event.id)}
                        className="p-2 rounded-xl bg-slate-800/60 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                        title={isExpanded ? 'Collapse activity list' : 'View activities'}
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Activities List with Live Reordering (Requirement 6 & 40) */}
                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-[#1C2B48] animate-in fade-in duration-150">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center justify-between">
                        <span>Activities Run-Order ({event.items.length} items)</span>
                        <span className="text-[11px] text-slate-500 font-normal">Use arrows to reorder activities</span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[#1C2B48] text-slate-400">
                              <th className="py-2 px-3 w-12 font-semibold">#</th>
                              <th className="py-2 px-3 font-semibold">Activity Name</th>
                              <th className="py-2 px-3 w-28 font-semibold">Type</th>
                              <th className="py-2 px-3 w-28 font-semibold">Duration</th>
                              <th className="py-2 px-3 w-40 font-semibold">Speaker / Role</th>
                              <th className="py-2 px-3 w-24 text-right font-semibold">Reorder</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#16223B]">
                            {event.items.map((item, idx) => {
                              const m = Math.floor(item.plannedDuration / 60);
                              const s = item.plannedDuration % 60;
                              const dur = `${m}:${s < 10 ? '0' : ''}${s}`;

                              return (
                                <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                                  <td className="py-2.5 px-3 text-slate-500 font-mono">{idx + 1}</td>
                                  <td className="py-2.5 px-3 font-medium text-white">
                                    {item.name}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold ${
                                      item.type === 'transition' ? 'bg-blue-500/20 text-blue-300' : 'bg-slate-700 text-slate-300'
                                    }`}>
                                      {item.type}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-blue-300 font-bold">{dur}</td>
                                  <td className="py-2.5 px-3 text-slate-300 text-xs">
                                    {item.speaker?.name ? (
                                      <span>{item.speaker.name} <span className="text-slate-500 text-[10px]">({item.speaker.role})</span></span>
                                    ) : item.notes ? (
                                      <span className="text-slate-400 italic text-[11px] truncate block max-w-[140px]">{item.notes}</span>
                                    ) : (
                                      <span className="text-slate-600">—</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        onClick={() => handleMoveActivity(event, idx, 'up')}
                                        disabled={idx === 0}
                                        className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-white disabled:opacity-20 disabled:hover:bg-transparent"
                                        title="Move up"
                                      >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => handleMoveActivity(event, idx, 'down')}
                                        disabled={idx === event.items.length - 1}
                                        className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-white disabled:opacity-20 disabled:hover:bg-transparent"
                                        title="Move down"
                                      >
                                        <ArrowDown className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal (Requirement 17) */}
      <ConfirmModal
        isOpen={Boolean(itemToDelete)}
        title={`Delete "${itemToDelete?.name}"?`}
        message={`Are you sure you want to delete this ${itemToDelete?.type}? This will permanently remove the record from storage and cannot be undone.`}
        confirmText="Delete Permanently"
        cancelText="Cancel"
        variant="danger"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setItemToDelete(null)}
      />

      {/* Save As Template Modal Prompt (Requirement 4) */}
      {templateNamePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl bg-[#0B132B] border border-[#1E2E4A] p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white tracking-tight">
              Save as Reusable Template
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Enter a descriptive name for this template. It will be available under Event Templates for future services.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Template Name
              </label>
              <input
                type="text"
                defaultValue={templateNamePrompt.defaultName}
                id="template-name-input"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060A14] border border-[#1C2B48] text-white text-sm focus:outline-none focus:border-blue-500"
                autoFocus
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setTemplateNamePrompt(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 text-sm font-semibold hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('template-name-input') as HTMLInputElement;
                  handleConfirmSaveAsTemplate(el?.value || templateNamePrompt.defaultName);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold shadow-lg"
              >
                Save Template
              </button>
            </div>
          </div>
        </div>
      )}

      {exportEvent && <ProgrammeExportModal event={exportEvent} onClose={() => setExportEvent(null)} />}

      {/* Embedded Event Calculator Modal (Requirement 12-15) */}
      {calculatorEvent && (
        <TimeAllocationCalculatorModal
          isOpen={Boolean(calculatorEvent)}
          onClose={() => setCalculatorEvent(null)}
          onApplyCalculatedItems={(calculatedItems) => {
            const updatedItems = calculatorEvent.items.map(item => {
              const matched = calculatedItems.find(ci => ci.id === item.id);
              if (matched) {
                return { ...item, plannedDuration: matched.durationSeconds };
              }
              return item;
            });
            const updatedEvent = {
              ...calculatorEvent,
              items: updatedItems,
              updatedAt: new Date().toISOString()
            };
            StorageService.saveEvent(updatedEvent);
            setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
            setCalculatorEvent(null);
            showToast(`Applied time calculation to "${updatedEvent.name}"`);
          }}
        />
      )}

      <EmergencyTimerModal
        mode="start"
        isOpen={isEmergencyOpen}
        onClose={() => setIsEmergencyOpen(false)}
        existingEvents={events}
        onStartEmergency={(payload) => {
          TimerEngine.initEmergencyEvent(payload);
          onGoToLive?.();
        }}
      />
    </div>
  );
};
