import React, { useState, useEffect } from 'react';
import { 
  Play, 
  Plus, 
  Copy, 
  Trash2, 
  Edit3, 
  Clock, 
  Layers, 
  Sparkles, 
  Calendar,
  ShieldAlert,
  Zap
} from 'lucide-react';
import { EventModel, ActiveEventSession } from '../../types';
import { StorageService } from '../../services/storage';
import { TimerEngine } from '../../services/timerEngine';
import { formatDurationHuman } from '../../utils/timeFormatters';
import { calculateTotalPlannedSeconds, countTotalSegments } from '../../utils/treeFlattener';
import { ConfirmModal } from '../common/ConfirmModal';
import { brandIcon } from '../../assets/branding';
import { EmergencyTimerModal } from '../live/EmergencyTimerModal';
import { SmartProgrammeImportModal } from '../builder/SmartProgrammeImportModal';
import { ProgrammeExportModal } from '../programme/ProgrammeExportModal';

interface HomeDashboardProps {
  onStartEvent: (event: EventModel) => void;
  onEditEvent: (event: EventModel) => void;
  onCreateNewEvent: () => void;
  onViewHistory: () => void;
  onStartDemoTour: () => void;
  onGoToLive: () => void;
  onOpenEventManager?: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  onStartEvent,
  onEditEvent,
  onCreateNewEvent,
  onViewHistory,
  onStartDemoTour,
  onGoToLive,
  onOpenEventManager
}) => {
  const [events, setEvents] = useState<EventModel[]>([]);
  const [interruptedSession, setInterruptedSession] = useState<ActiveEventSession | null>(null);
  const [showRecoveryDetails, setShowRecoveryDetails] = useState<boolean>(false);

  // In-app confirmation modal states
  const [isDiscardModalOpen, setIsDiscardModalOpen] = useState(false);
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState(false);
  const [isSmartImportOpen, setIsSmartImportOpen] = useState(false);
  const [exportEvent, setExportEvent] = useState<EventModel | null>(null);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; name: string } | null>(null);

  const loadData = () => {
    const all = StorageService.getEvents();
    setEvents(all);
    const session = StorageService.getActiveSession();
    if (session && session.status !== 'COMPLETED') {
      setInterruptedSession(session);
    } else {
      setInterruptedSession(null);
    }
  };

  useEffect(() => {
    loadData();
    const unsubscribe = TimerEngine.subscribe((sess) => {
      if (sess && sess.status !== 'COMPLETED') {
        setInterruptedSession(sess);
      } else {
        setInterruptedSession(null);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleResumeSession = () => {
    if (interruptedSession) {
      TimerEngine.restoreSession(interruptedSession);
      onGoToLive();
    }
  };

  const handleDiscardSession = () => {
    setIsDiscardModalOpen(true);
  };

  const confirmDiscardSession = () => {
    TimerEngine.discardActiveSession();
    StorageService.clearActiveSession();
    setInterruptedSession(null);
    setIsDiscardModalOpen(false);
  };

  const handleDuplicate = (event: EventModel) => {
    const duplicated: EventModel = {
      ...event,
      id: `event-${Date.now()}`,
      name: `${event.name} (Copy)`,
      isTemplate: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    StorageService.saveEvent(duplicated);
    loadData();
  };

  const handleDelete = (id: string, name: string) => {
    setItemToDelete({ id, name });
  };

  const confirmDeleteEvent = () => {
    if (!itemToDelete) return;
    StorageService.deleteEvent(itemToDelete.id);
    setEvents(prev => prev.filter(e => e.id !== itemToDelete.id));
    setItemToDelete(null);
  };

  const userEvents = events.filter(e => !e.isTemplate);
  const templateEvents = events.filter(e => e.isTemplate);

  return (
    <div className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fadeIn font-sans">
      {/* Brand Hero Showcase (Dark Pro Studio Theme) */}
      <section className="relative overflow-hidden rounded-[28px] border border-[#1C2B48] bg-[#0A101D] p-6 sm:p-10 shadow-2xl">
        <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-blue-600/10 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-amber-500/10 blur-[90px]" />

        <div className="relative z-10 grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-500/10 border border-blue-500/20 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-blue-400">
              <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
              PRO BROADCAST FLOW CONTROL
            </div>

            <h1 className="mt-5 max-w-2xl text-4xl sm:text-5xl font-black leading-[1.05] tracking-[-0.04em] text-white font-display">
              Run every moment <span className="text-[#2563EB] glow-blue">with precision.</span>
            </h1>

            <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-slate-400">
              Build your programme, orchestrate live stage confidence monitors, and keep every transition in tight synchronization.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                onClick={onCreateNewEvent}
                className="flex items-center gap-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-[0_0_25px_rgba(37,99,235,0.4)] transition-all transform hover:scale-[1.02]"
              >
                <Plus className="h-4 w-4" />
                <span>Create New Event</span>
              </button>

              <button
                onClick={() => {
                  TimerEngine.openEmergencyStandby(0);
                  onGoToLive();
                }}
                className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500 hover:bg-amber-400 px-5 py-3.5 text-sm font-black text-black shadow-[0_0_22px_rgba(245,158,11,0.35)] transition-all transform hover:scale-[1.02]"
                title="Open instant 00:00 emergency timer with arrow keys, Spacebar start, and Loop mode"
              >
                <Zap className="h-4 w-4 fill-current" />
                <span>Emergency Timer</span>
              </button>

              <button
                onClick={() => setIsSmartImportOpen(true)}
                className="flex items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-600/20 hover:bg-indigo-600/30 px-4 py-3.5 text-sm font-bold text-indigo-200 transition-all"
                title="Copy AI Prompt or paste raw event notes offline"
              >
                <Sparkles className="h-4 w-4 text-indigo-300" />
                <span>AI Prompt / Paste</span>
              </button>

              {onOpenEventManager && (
                <button
                  onClick={onOpenEventManager}
                  className="flex items-center gap-2 rounded-xl border border-[#1E2E4A] bg-[#111C31] hover:bg-[#172542] px-5 py-3.5 text-sm font-bold text-slate-200 hover:text-white transition-all shadow-md"
                >
                  <Layers className="h-4 w-4 text-blue-400" />
                  <span>Event Manager</span>
                </button>
              )}

              <button
                onClick={onStartDemoTour}
                className="flex items-center gap-1.5 rounded-xl bg-[#111C31] hover:bg-[#172542] border border-[#1E2E4A] px-3.5 py-3 text-xs font-bold text-slate-300 hover:text-white transition-all"
                title="Interactive Walkthrough"
              >
                <span>Tour</span>
              </button>

              <button
                onClick={onViewHistory}
                className="px-3 py-3 text-xs font-semibold text-slate-400 hover:text-blue-400 transition-colors"
              >
                View History
              </button>
            </div>
          </div>

          {/* Right Card: Telemetry & Overview */}
          <div className="relative mx-auto w-full max-w-[460px]">
            <div className="rounded-[26px] bg-[#0E1729] border border-[#1C2B48] p-6 text-white shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#1C2B48] pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#2563EB] flex items-center justify-center shadow-md">
                    <img src={brandIcon} alt="TIMEFLOW" className="h-6 w-6 object-contain" />
                  </div>
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-blue-400">COMMAND OVERVIEW</div>
                    <div className="text-sm font-extrabold text-white">Live Event Control</div>
                  </div>
                </div>
                <span className="rounded-full bg-[#051E17] border border-[#10B981]/40 px-3 py-1 text-[10px] font-bold text-[#22C55E]">
                  ● OFFLINE READY
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl bg-[#070D1A] border border-[#1E2E4A] p-3.5">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">My Events</div>
                  <div className="mt-1 text-2xl font-black text-white">{userEvents.length}</div>
                  <div className="mt-2 h-1 rounded-full bg-[#2563EB]" />
                </div>
                <div className="rounded-2xl bg-[#070D1A] border border-[#1E2E4A] p-3.5">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Modes</div>
                  <div className="mt-1 text-2xl font-black text-white">02</div>
                  <div className="mt-2 text-[9px] font-bold text-blue-400">Auto + Approval</div>
                </div>
                <div className="rounded-2xl bg-[#070D1A] border border-[#1E2E4A] p-3.5">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Templates</div>
                  <div className="mt-1 text-2xl font-black text-white">{templateEvents.length}</div>
                  <div className="mt-2 text-[9px] font-bold text-[#F5B034]">Ready to Run</div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#070D1A] border border-[#1E2E4A] p-4 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Signal Integrity</div>
                  <div className="mt-1 text-sm font-bold text-white">Continuous Broadcast Ready</div>
                </div>
                <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  Ready
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CRASH RECOVERY / INTERRUPTED EVENT BANNER */}
      {interruptedSession && (
        <div className="rounded-2xl border border-amber-500/40 bg-[#1A1408] p-5 shadow-lg backdrop-blur-md transition-all">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <ShieldAlert className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-amber-200">Interrupted Event Session Detected</h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30">
                    {interruptedSession.status}
                  </span>
                </div>
                <p className="text-sm text-slate-300 mt-1">
                  Event: <strong className="text-white">{interruptedSession.eventName}</strong> · Segment #{interruptedSession.activeItemIndex + 1}
                  {' · '}
                  Elapsed: <span className="font-mono text-amber-300">{formatDurationHuman(interruptedSession.itemElapsedSeconds)}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={handleResumeSession}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-500 shadow transition-colors uppercase tracking-wider"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Resume Event</span>
              </button>

              <button
                onClick={() => setShowRecoveryDetails(!showRecoveryDetails)}
                className="px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-300 bg-[#111C31] hover:bg-[#172542] border border-[#1E2E4A]"
              >
                {showRecoveryDetails ? 'Hide Details' : 'Review Details'}
              </button>

              <button
                onClick={handleDiscardSession}
                className="px-3.5 py-2.5 rounded-xl text-xs font-semibold text-red-300 hover:bg-red-500/20 border border-red-500/30 transition-colors"
              >
                Discard
              </button>
            </div>
          </div>

          {showRecoveryDetails && (
            <div className="mt-4 pt-4 border-t border-amber-500/20 text-xs text-slate-300 space-y-1 font-mono">
              <p>Session ID: {interruptedSession.eventId}</p>
              <p>Date: {interruptedSession.eventDate}</p>
              <p>Completed Segments Recorded: {interruptedSession.completedSegmentRecords.length}</p>
              <p>Grace Granted: {interruptedSession.itemGraceGrantedSeconds}s</p>
              <p>Schedule Mode: {interruptedSession.scheduleMode}</p>
            </div>
          )}
        </div>
      )}

      {/* SAVED USER EVENTS SECTION */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-blue-400" />
            <h2 className="text-xl font-bold text-white tracking-tight">Saved Events</h2>
            <span className="text-xs text-slate-400 font-mono">({userEvents.length})</span>
          </div>

          <button
            onClick={onCreateNewEvent}
            className="flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Event</span>
          </button>
        </div>

        {userEvents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1E2E4A] p-10 text-center space-y-3 bg-[#0A101D]">
            <Clock className="w-10 h-10 text-slate-600 mx-auto" />
            <h3 className="text-sm font-semibold text-slate-300">No Custom Events Created Yet</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Create your custom event programme or launch one of the pre-built templates below.
            </p>
            <button
              onClick={onCreateNewEvent}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-600 transition-all shadow-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Event</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {userEvents.map(event => {
              const totalSec = calculateTotalPlannedSeconds(event.items);
              const segCount = countTotalSegments(event.items);

              return (
                <div
                  key={event.id}
                  className="group relative rounded-2xl bg-[#0A101D] border border-[#1C2B48] hover:border-blue-500/50 p-5 transition-all shadow-md hover:shadow-xl hover:shadow-blue-500/5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-white group-hover:text-blue-400 transition-colors text-base line-clamp-1">
                        {event.name}
                      </h3>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => handleDuplicate(event)}
                          className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
                          title="Duplicate Event"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(event.id, event.name)}
                          className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800"
                          title="Delete Event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 line-clamp-2 min-h-[32px]">
                      {event.notes || 'Ready to run.'}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-mono text-slate-400 border-t border-[#1C2B48]">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-blue-400" />
                        <span>{formatDurationHuman(totalSec)}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-slate-500" />
                        <span>{segCount} segments</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 mt-3 flex items-center justify-between gap-2 border-t border-[#1C2B48]/60">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onEditEvent(event)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 bg-[#111C31] hover:bg-[#172542] border border-[#1E2E4A] transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={() => handleDelete(event.id, event.name)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 border border-[#1E2E4A]/40 hover:border-rose-500/30 transition-colors"
                        title="Delete / Remove Event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      onClick={() => onStartEvent(event)}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-extrabold text-white bg-[#2563EB] hover:bg-blue-600 shadow transition-all hover:scale-105"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Start Run</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* TEMPLATES & DEMO SHOWCASE SECTION */}
      <div className="space-y-4 pt-4 border-t border-[#1C2B48]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#F5B034]" />
            <h2 className="text-xl font-bold text-white tracking-tight">Event Templates & Demos</h2>
            <span className="text-xs text-slate-400 font-mono">({templateEvents.length})</span>
          </div>
          <span className="text-xs text-slate-500">Duplicate any template to customize</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {templateEvents.map(tpl => {
            const totalSec = calculateTotalPlannedSeconds(tpl.items);
            const segCount = countTotalSegments(tpl.items);
            const isDemo = tpl.id.includes('demo');

            return (
              <div
                key={tpl.id}
                className={`relative rounded-2xl p-5 border flex flex-col justify-between transition-all shadow-md ${
                  isDemo
                    ? 'bg-gradient-to-br from-[#0A101D] to-[#14233D] border-[#F5B034]/40 hover:border-[#F5B034]'
                    : 'bg-[#0A101D] border-[#1C2B48] hover:border-slate-600'
                }`}
              >
                {isDemo && (
                  <div className="absolute top-3.5 right-3.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider text-[#F5B034] bg-[#F5B034]/10 border border-[#F5B034]/30 uppercase">
                    Interactive Demo
                  </div>
                )}

                <div className="space-y-2.5">
                  <h3 className="font-bold text-white text-base line-clamp-1 pr-24">
                    {tpl.name}
                  </h3>
                  <p className="text-xs text-slate-400 line-clamp-2">
                    {tpl.description}
                  </p>

                  <div className="flex items-center gap-3 pt-2 text-xs font-mono text-slate-400 border-t border-[#1C2B48]/50">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-blue-400" />
                      {formatDurationHuman(totalSec)}
                    </span>
                    <span>·</span>
                    <span className="flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-slate-500" />
                      {segCount} segments
                    </span>
                  </div>
                </div>

                <div className="pt-4 mt-3 flex items-center justify-between gap-2 border-t border-[#1C2B48]/80">
                  <button
                    onClick={() => handleDuplicate(tpl)}
                    className="flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicate</span>
                  </button>

                  <button
                    onClick={() => onStartEvent(tpl)}
                    className={`flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      isDemo
                        ? 'text-slate-950 bg-[#F5B034] hover:bg-[#F5B034]/90 shadow-md font-extrabold'
                        : 'text-white bg-[#2563EB] hover:bg-blue-600'
                    }`}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{isDemo ? 'Launch Demo' : 'Run Template'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Discard Session Confirmation Modal */}
      <ConfirmModal
        isOpen={isDiscardModalOpen}
        title="Discard Interrupted Event?"
        message="Are you sure you want to end and discard this active event session? The current run state will be completely cleared from memory and storage."
        confirmText="Discard Event"
        cancelText="Cancel"
        variant="warning"
        onConfirm={confirmDiscardSession}
        onCancel={() => setIsDiscardModalOpen(false)}
      />

      {/* Delete Event Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(itemToDelete)}
        title={`Delete "${itemToDelete?.name}"?`}
        message="Are you sure you want to delete this event? This will permanently remove the record from your storage."
        confirmText="Delete Event"
        cancelText="Cancel"
        variant="danger"
        onConfirm={confirmDeleteEvent}
        onCancel={() => setItemToDelete(null)}
      />

      {/* Emergency On-The-Fly Timer Launcher */}
      <EmergencyTimerModal
        mode="start"
        isOpen={isEmergencyModalOpen}
        onClose={() => setIsEmergencyModalOpen(false)}
        existingEvents={events}
        onStartEmergency={(payload) => {
          TimerEngine.initEmergencyEvent(payload);
          onGoToLive();
        }}
      />

      <SmartProgrammeImportModal
        isOpen={isSmartImportOpen}
        onClose={() => setIsSmartImportOpen(false)}
        onSavedOnly={() => loadData()}
        onSavedAndExportImage={(evt) => {
          loadData();
          setExportEvent(evt);
        }}
        onSavedAndEditInBuilder={(evt) => {
          loadData();
          onEditEvent(evt);
        }}
      />

      {exportEvent && <ProgrammeExportModal event={exportEvent} onClose={() => setExportEvent(null)} />}
    </div>
  );
};
