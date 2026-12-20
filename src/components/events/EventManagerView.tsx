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
  Zap,
  Sparkles,
  Download,
  Upload,
  CheckSquare,
  Square
} from 'lucide-react';
import { EventModel, ProgrammeItem } from '../../types';
import { StorageService } from '../../services/storage';
import { TimerEngine } from '../../services/timerEngine';
import { EmergencyTimerModal } from '../live/EmergencyTimerModal';
import { ConfirmModal } from '../common/ConfirmModal';
import { TimeAllocationCalculatorModal } from '../calculator/TimeAllocationCalculatorModal';
import { ProgrammeExportModal } from '../programme/ProgrammeExportModal';
import { SmartProgrammeImportModal } from '../builder/SmartProgrammeImportModal';
import {
  buildEventTransferExport,
  DuplicateConflictResolution,
  parseTransferPayload,
  resolveAdditiveEventImport,
  triggerJsonDownload
} from '../../services/eventBundleTransfer';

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
  const [isSmartImportOpen, setIsSmartImportOpen] = useState(false);

  // Modal states
  const [itemToDelete, setItemToDelete] = useState<{ id: string; name: string; type: 'event' | 'template' } | null>(null);
  const [calculatorEvent, setCalculatorEvent] = useState<EventModel | null>(null);
  const [exportEvent, setExportEvent] = useState<EventModel | null>(null);
  const [templateNamePrompt, setTemplateNamePrompt] = useState<{ event: EventModel; defaultName: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingConflictImport, setPendingConflictImport] = useState<{
    incomingEvents: EventModel[];
    duplicateCount: number;
    isFullBackup?: boolean;
    rawBackupJson?: string;
  } | null>(null);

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

  const commitImportedEvents = (
    incomingEvents: EventModel[],
    resolution: DuplicateConflictResolution
  ) => {
    const res = resolveAdditiveEventImport(incomingEvents, StorageService.getEvents(), resolution);
    const savedList = [...res.addedEvents, ...res.replacedEvents];
    for (const evt of savedList) {
      StorageService.saveEvent(evt);
    }
    loadAllEvents();
    const totalImported = savedList.length;
    if (totalImported === 1) {
      showToast(`Imported “${savedList[0].name}” alongside existing events.`);
      onEditEvent(savedList[0]);
    } else if (totalImported > 1) {
      showToast(`Imported ${totalImported} events cleanly without overwriting unrelated data.`);
    } else if (res.skippedCount > 0) {
      showToast(`Skipped ${res.skippedCount} duplicate event(s).`);
    }
  };

  const handleImportEventFile = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error('File exceeds the 5 MB import limit.');
      const text = await file.text();
      const parsed = parseTransferPayload(text);
      const existing = StorageService.getEvents();
      const existingIds = new Set(existing.map(e => e.id));
      const duplicateCount = parsed.events.filter(e => existingIds.has(e.id)).length;

      if (parsed.kind === 'full_backup') {
        setPendingConflictImport({
          incomingEvents: parsed.events,
          duplicateCount,
          isFullBackup: true,
          rawBackupJson: parsed.rawJson
        });
        return;
      }

      if (duplicateCount > 0) {
        setPendingConflictImport({
          incomingEvents: parsed.events,
          duplicateCount
        });
        return;
      }

      commitImportedEvents(parsed.events, 'copy');
    } catch (cause) {
      console.error('TIMEFLOW event import failed:', cause);
      showToast(`Import failed: ${(cause as Error).message}`);
    }
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleExportSingleEventFile = (evt: EventModel) => {
    try {
      const out = buildEventTransferExport([evt]);
      triggerJsonDownload(out.filename, out.json);
      showToast(`Exported “${evt.name}” (${out.filename}) ready for WhatsApp/Bluetooth.`);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleExportSelectedBundle = () => {
    try {
      const selected = events.filter(e => selectedIds.includes(e.id));
      const out = buildEventTransferExport(selected);
      triggerJsonDownload(out.filename, out.json);
      showToast(`Exported ${out.count} events into ${out.filename}.`);
      setSelectionMode(false);
      setSelectedIds([]);
    } catch (err) {
      showToast((err as Error).message);
    }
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

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setIsSmartImportOpen(true)}
            className="flex items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-600/20 hover:bg-indigo-600/30 px-4 py-2.5 text-sm font-bold text-indigo-200 transition-all"
            title="Copy offline AI prompt or paste raw notes and export image/PDF"
          >
            <Sparkles className="w-4 h-4 text-indigo-300" />
            <span>AI Prompt / Paste Notes</span>
          </button>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-blue-500/30 bg-[#091022] hover:bg-[#111C31] px-4 py-2.5 text-sm font-bold text-blue-200 transition-colors" title="Import 1 event (.timeflow.json), multiple bundled events (.timeflowpack.json), or extract events from a backup">
            <Upload className="w-4 h-4 text-blue-400" />
            <span>Import Event(s)</span>
            <input type="file" accept=".json,.timeflow.json,.timeflowpack.json,application/json" className="sr-only" onChange={event => { void handleImportEventFile(event.target.files?.[0]); event.target.value = ''; }} />
          </label>
          <button
            type="button"
            onClick={() => {
              setSelectionMode(prev => !prev);
              if (selectionMode) setSelectedIds([]);
            }}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors ${
              selectionMode
                ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                : 'border-[#1C2B48] bg-[#091022] hover:bg-[#111C31] text-slate-200'
            }`}
            title="Select multiple events to export together in one shareable file"
          >
            <CheckSquare className="w-4 h-4 text-amber-400" />
            <span>{selectionMode ? 'Cancel Select' : 'Batch Export'}</span>
          </button>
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
            onClick={() => {
              TimerEngine.openEmergencyStandby(0);
              onGoToLive?.();
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-sm shadow-md transition-all"
            title="Open instant 00:00 emergency timer with arrow keys, Spacebar start, and Loop mode"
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

      {/* Multi-Event Batch Export Bar */}
      {selectionMode && (
        <div className="max-w-7xl mx-auto mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-950/20 px-4 py-3">
          <div className="text-xs font-bold text-amber-200">
            Select one or multiple events below to export together into a shareable file ({selectedIds.length} selected).
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(list.map(e => e.id))}
              className="rounded-xl border border-white/15 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              Select Visible ({list.length})
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={handleExportSelectedBundle}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-1.5 text-xs font-black text-black disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Selected ({selectedIds.length})</span>
            </button>
          </div>
        </div>
      )}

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
              const isSelected = selectedIds.includes(event.id);
              const totalDurationFormatted = calculateTotalMinutes(event.items);

              return (
                <div
                  key={event.id}
                  className={`rounded-2xl bg-[#0A1124] border p-5 transition-all shadow-lg ${
                    isSelected ? 'border-amber-400 ring-2 ring-amber-500/30' : 'border-[#1C2B48] hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Event Identity Info */}
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {selectionMode && (
                          <button
                            type="button"
                            onClick={() => toggleSelectId(event.id)}
                            className={`p-1 rounded-lg border transition-colors ${
                              isSelected ? 'border-amber-400 bg-amber-500/20 text-amber-300' : 'border-slate-600 text-slate-400 hover:text-white'
                            }`}
                            aria-label={`Select ${event.name}`}
                          >
                            {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                          </button>
                        )}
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

                      <button
                        type="button"
                        onClick={() => handleExportSingleEventFile(event)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-xs border border-emerald-500/30 transition-colors"
                        title="Export this single event (.timeflow.json) to send via WhatsApp or Bluetooth"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export File</span>
                      </button>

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

      <SmartProgrammeImportModal
        isOpen={isSmartImportOpen}
        onClose={() => setIsSmartImportOpen(false)}
        onSavedOnly={(evt) => {
          loadAllEvents();
          showToast(`Saved “${evt.name}” (${evt.items.length} activities).`);
        }}
        onSavedAndExportImage={(evt) => {
          loadAllEvents();
          setExportEvent(evt);
        }}
        onSavedAndEditInBuilder={(evt) => {
          loadAllEvents();
          onEditEvent(evt);
        }}
      />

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

      {/* Event Import Conflict / Full-Backup Options Modal */}
      {pendingConflictImport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Resolve event import options"
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-blue-500/40 bg-[#0A1120] p-6 text-white shadow-2xl space-y-4">
            <h3 className="text-lg font-black uppercase tracking-tight text-blue-300">
              {pendingConflictImport.isFullBackup ? 'Full Database Backup Detected' : 'Duplicate Event ID Found'}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              {pendingConflictImport.isFullBackup
                ? `This backup contains ${pendingConflictImport.incomingEvents.length} valid event(s) plus history/settings. You can import just its events alongside your current list, or restore the full database.`
                : `${pendingConflictImport.duplicateCount} of ${pendingConflictImport.incomingEvents.length} incoming event(s) match IDs already saved on this laptop. Choose how to import cleanly:`}
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  const listToSave = pendingConflictImport.incomingEvents;
                  setPendingConflictImport(null);
                  commitImportedEvents(listToSave, 'copy');
                }}
                className="w-full rounded-2xl bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-xs font-black text-white"
              >
                Import as New Copy (Keep Both Safely)
              </button>
              <button
                type="button"
                onClick={() => {
                  const listToSave = pendingConflictImport.incomingEvents;
                  setPendingConflictImport(null);
                  commitImportedEvents(listToSave, 'replace');
                }}
                className="w-full rounded-2xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs font-black text-black"
              >
                Update Matching Event(s) (Keep All Other Events)
              </button>
              {pendingConflictImport.duplicateCount > 0 && !pendingConflictImport.isFullBackup && (
                <button
                  type="button"
                  onClick={() => {
                    const listToSave = pendingConflictImport.incomingEvents;
                    setPendingConflictImport(null);
                    commitImportedEvents(listToSave, 'skip');
                  }}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200"
                >
                  Skip Existing &amp; Import Only New Events
                </button>
              )}
              {pendingConflictImport.isFullBackup && pendingConflictImport.rawBackupJson && (
                <button
                  type="button"
                  onClick={() => {
                    const raw = pendingConflictImport.rawBackupJson!;
                    setPendingConflictImport(null);
                    if (StorageService.importBackup(raw)) {
                      loadAllEvents();
                      showToast('Restored full database backup.');
                    } else {
                      showToast('Failed to restore full backup.');
                    }
                  }}
                  className="w-full rounded-2xl border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/50 px-4 py-2.5 text-xs font-bold text-rose-200"
                >
                  Restore Whole Database (Replaces All Current Data)
                </button>
              )}
              <button
                type="button"
                onClick={() => setPendingConflictImport(null)}
                className="w-full rounded-2xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
