import React, { useState, useEffect } from 'react';
import { Header } from './components/common/Header';
import { DesktopTitleBar } from './components/common/DesktopTitleBar';
import { HomeDashboard } from './components/dashboard/HomeDashboard';
import { ProgrammeBuilder } from './components/builder/ProgrammeBuilder';
import { LiveControlRoom } from './components/live/LiveControlRoom';
import { EventHistoryView } from './components/history/EventHistoryView';
import { FullScreenPresentationView } from './components/presentation/FullScreenPresentationView';
import { ObsBrowserSourceView } from './components/obs/ObsBrowserSourceView';
import { ObsLowerThirdView } from './components/obs/ObsLowerThirdView';
import { ObsFullScreenView } from './components/obs/ObsFullScreenView';
import { ObsStudioModal } from './components/obs/ObsStudioModal';
import { VoiceCommandStudio } from './components/voice/VoiceCommandStudio';
import { EventManagerView } from './components/events/EventManagerView';
import { ObsStudioView } from './components/obs/ObsStudioView';
import { MobileRemoteControllerView } from './components/remote/MobileRemoteControllerView';
import { SettingsModal } from './components/settings/SettingsModal';
import { InteractiveTourOverlay } from './components/demo/InteractiveTourOverlay';
import { EventModel, ActiveEventSession } from './types';
import { StorageService } from './services/storage';
import { TimerEngine } from './services/timerEngine';
import { RemoteServer } from './services/remoteServerService';
import { defaultSundaySchoolEvent } from './services/demoData';
import { StartupSplash, TransitionAnimation } from './components/common/BrandAnimation';
import { AudioEngine } from './services/audioEngine';
import { Clock, Play } from 'lucide-react';
import { DisplayAppearanceFrame } from './components/display/DisplayAppearanceFrame';
import { StartProgrammeDialog } from './components/live/StartProgrammeDialog';
import { PhoneHostPanel } from './components/remote/PhoneHostPanel';
import { OfflinePlannerView } from './components/planner/OfflinePlannerView';
import { DisplayNodeView } from './components/obs/DisplayNodeView';
import { AppUpdateBanner } from './components/common/AppUpdateBanner';
import { Capacitor } from '@capacitor/core';

export const App: React.FC = () => {
  // Query-based route dispatching for OBS overlays, presentation monitors, and mobile remotes
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const isObsTimer = search.includes('obs=timer');
  const isObsLowerThird = search.includes('obs=lower-third');
  const isObsFullScreen = search.includes('obs=fullscreen');
  const isPresentation = search.includes('display=1') || search.includes('presentation=1');
  const isRemote = search.includes('remote=1');
  const isDisplayNode = search.includes('display-node=1') || search.includes('node=1');
  const isOfflinePlanner = search.includes('planner=1') || Capacitor.isNativePlatform();

  const [currentView, setCurrentView] = useState<'dashboard' | 'events' | 'builder' | 'live' | 'history' | 'obs' | 'remote'>('dashboard');
  const [pendingStartEvent, setPendingStartEvent] = useState<EventModel | null>(null);
  const [phoneHostError, setPhoneHostError] = useState('');
  const [pendingPhoneProposals, setPendingPhoneProposals] = useState(0);
  const [controllerReady, setControllerReady] = useState(false);
  const isLocalController = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

  useEffect(() => RemoteServer.subscribe(status => { setPhoneHostError(status.error); setPendingPhoneProposals(status.pendingProposals); }), []);
  const [editingEvent, setEditingEvent] = useState<EventModel | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);
  const [isVoiceStudioOpen, setIsVoiceStudioOpen] = useState<boolean>(false);
  const [isObsStudioOpen, setIsObsStudioOpen] = useState<boolean>(false);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [pendingSessionPrompt, setPendingSessionPrompt] = useState<ActiveEventSession | null>(null);

  useEffect(() => {
    // Output windows are receivers only. They must never restore or run a timer.
    if (isObsTimer || isObsLowerThird || isObsFullScreen || isPresentation || isRemote || isOfflinePlanner || isDisplayNode || !isLocalController) return;
    let initialized = false;
    const unsubscribe = RemoteServer.subscribe(status => {
      if (!status.connected || initialized) return;
      initialized = true;
      StorageService.init();
      TimerEngine.updateSettings(StorageService.getSettings());
      // A second ordinary tab must not clear the active host's timer.
      if (!TimerEngine.getSession()) {
        const activeSession = StorageService.getActiveSession();
        if (activeSession && ['ACTIVE', 'WARNING', 'TIME_UP', 'GRACE', 'PAUSED', 'HOLD'].includes(activeSession.status)) setPendingSessionPrompt(activeSession);
        else TimerEngine.discardActiveSession();
      }
      setControllerReady(true);
    });
    RemoteServer.registerAsHost();
    return unsubscribe;
  }, [isObsTimer, isObsLowerThird, isObsFullScreen, isPresentation, isRemote, isOfflinePlanner, isLocalController]);

  // Dedicated OBS and Broadcast Output Routes
  if (isObsTimer) {
    return <DisplayAppearanceFrame output="obsTimer"><ObsBrowserSourceView /><TransitionAnimation source="display" compact /></DisplayAppearanceFrame>;
  }
  if (isObsLowerThird) {
    return <DisplayAppearanceFrame output="obsLower"><ObsLowerThirdView /><TransitionAnimation source="display" compact /></DisplayAppearanceFrame>;
  }
  if (isObsFullScreen) {
    return <DisplayAppearanceFrame output="obsFull"><ObsFullScreenView /><TransitionAnimation source="display" /></DisplayAppearanceFrame>;
  }
  if (isPresentation) {
    return <DisplayAppearanceFrame output="stage"><FullScreenPresentationView /></DisplayAppearanceFrame>;
  }
  if (isRemote) {
    return <MobileRemoteControllerView />;
  }
  if (isDisplayNode) {
    return <DisplayNodeView />;
  }
  if (isOfflinePlanner) {
    return <OfflinePlannerView />;
  }
  if (!isLocalController) return <main className="min-h-screen flex items-center justify-center p-6 bg-[#070d1a] text-white"><div className="max-w-sm space-y-4"><h1 className="text-2xl font-bold">TIMEFLOW Phone Remote</h1><p>Use a paired phone remote to watch or control the programme. The laptop controller stays on localhost.</p><a className="tf-button inline-block" href="/?remote=1">Open phone remote</a></div></main>;
  if (!controllerReady) return <main className="min-h-screen flex items-center justify-center p-6 bg-[#070d1a] text-white"><div className="max-w-lg space-y-4"><h1 className="text-2xl font-bold">Connecting laptop controller…</h1><p className="text-sm text-slate-300">Waiting for the local host lease before restoring any timer. Other tabs cannot overwrite your running programme.</p>{phoneHostError && <p role="alert" className="text-amber-200">{phoneHostError}</p>}<p className="text-xs text-slate-400">If another laptop tab is active, use that tab. If this is the only tab, keep it open while it reconnects.</p></div></main>;

  const launchEvent = (event: EventModel, index: number, elapsed: number, allowOvertime = false, runDate = event.date) => {
    void AudioEngine.unlock();
    const runMode = event.runMode ?? StorageService.getSettings().defaultRunMode ?? 'continuous';
    TimerEngine.initEvent(
      event.id,
      event.name,
      runDate,
      event.items,
      runMode,
      event.soundMode ?? 'bell_only',
      event.bellTone ?? 'timeflow_hand_bell',
      event.voiceMode ?? 'tts',
      event
    );
    TimerEngine.startFromActivity(index, elapsed, allowOvertime);
    TimerEngine.startEvent();
    setPendingStartEvent(null);
    setCurrentView('live');
  };
  const handleStartEvent = (event: EventModel) => setPendingStartEvent(event);

  const handleEditEvent = (event: EventModel) => {
    setEditingEvent(event);
    setCurrentView('builder');
  };

  const handleCreateNewEvent = () => {
    setEditingEvent(null);
    setCurrentView('builder');
  };

  const handleLaunchTourDemo = () => {
    handleStartEvent(defaultSundaySchoolEvent);
  };

  return (
    <div className="app-shell min-h-screen bg-[#060A14] text-slate-100 flex flex-col">
      <StartupSplash />
      <TransitionAnimation />
      {/* Native-feel Desktop TitleBar */}
      <DesktopTitleBar />

      <div className="flex-1 flex flex-col relative">
        {/* Universal Header Sidebar */}
        <Header
          currentView={currentView}
          onNavigate={(view) => {
            if (view === 'builder') setEditingEvent(null);
            setCurrentView(view);
          }}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onStartDemoTour={() => setIsTourOpen(true)}
          onOpenVoiceStudio={() => setIsVoiceStudioOpen(true)}
          onSidebarPinnedChange={setSidebarPinned}
        />

        {/* Main View Router */}
        <main className={`min-h-screen pb-16 lg:pb-8 ${sidebarPinned ? 'lg:pl-[252px]' : 'lg:pl-[74px]'}`}>
          <AppUpdateBanner />
          {phoneHostError && <p role="alert" className="m-4 rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-xs text-amber-200">Phone host: {phoneHostError} Laptop timing remains available.</p>}
          {pendingPhoneProposals > 0 && currentView !== 'remote' && <div role="alert" className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/50 bg-blue-950/60 p-4 text-sm"><span><strong>{pendingPhoneProposals} phone program{pendingPhoneProposals === 1 ? '' : 's'} awaiting approval.</strong> Review the proposed order before saving it on this laptop.</span><button className="tf-button !bg-blue-600" onClick={() => setCurrentView('remote')}>Review proposal</button></div>}
          {currentView === 'dashboard' && (
            <HomeDashboard
              onStartEvent={handleStartEvent}
              onEditEvent={handleEditEvent}
              onCreateNewEvent={handleCreateNewEvent}
              onViewHistory={() => setCurrentView('history')}
              onStartDemoTour={() => setIsTourOpen(true)}
              onGoToLive={() => setCurrentView('live')}
              onOpenEventManager={() => setCurrentView('events')}
            />
          )}

          {currentView === 'events' && (
            <EventManagerView
              onStartEvent={handleStartEvent}
              onEditEvent={handleEditEvent}
              onCreateNewEvent={handleCreateNewEvent}
              onOpenVoiceStudio={() => setIsVoiceStudioOpen(true)}
              onGoToLive={() => setCurrentView('live')}
            />
          )}

          {currentView === 'builder' && (
            <ProgrammeBuilder
              initialEvent={editingEvent}
              onSave={() => setCurrentView('events')}
              onCancel={() => setCurrentView('events')}
              onStartRun={handleStartEvent}
            />
          )}

          {currentView === 'live' && (
            <LiveControlRoom
              onCompleteEvent={() => setCurrentView('history')}
              onDiscardEvent={() => setCurrentView('dashboard')}
              onOpenSettings={() => setIsSettingsOpen(true)}
            />
          )}

          {currentView === 'obs' && (
            <ObsStudioView />
          )}
          {currentView === 'remote' && <PhoneHostPanel />}

          {currentView === 'history' && (
            <EventHistoryView />
          )}
        </main>
      </div>
      {pendingStartEvent && <StartProgrammeDialog event={pendingStartEvent} onClose={() => setPendingStartEvent(null)} onStart={(index, elapsed, allowOvertime, runDate) => launchEvent(pendingStartEvent, index, elapsed, allowOvertime, runDate)} />}

      {/* Central Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onOpenVoiceStudio={() => setIsVoiceStudioOpen(true)}
        onOpenObsStudio={() => setIsObsStudioOpen(true)}
      />

      {/* OBS Studio & Broadcast Manager Modal */}
      <ObsStudioModal
        isOpen={isObsStudioOpen}
        onClose={() => setIsObsStudioOpen(false)}
      />

      {/* Commanding Voice Studio Modal */}
      <VoiceCommandStudio
        isOpen={isVoiceStudioOpen}
        onClose={() => setIsVoiceStudioOpen(false)}
      />

      {/* Interactive Tour Walkthrough */}
      <InteractiveTourOverlay
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
        onLaunchDemoEvent={handleLaunchTourDemo}
      />

      {/* Former Running Timer Recovery Prompt */}
      {pendingSessionPrompt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in" role="dialog" aria-modal="true" aria-labelledby="former-timer-title">
          <div className="w-full max-w-md rounded-3xl border border-blue-500/40 bg-[#091122] p-6 shadow-[0_0_50px_rgba(37,99,235,0.3)] text-slate-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-blue-400">
                <Clock className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h3 id="former-timer-title" className="text-lg font-black tracking-tight text-white">Former Timer Session Detected</h3>
                <p className="text-[10px] text-blue-300 font-bold uppercase tracking-wider">Unsaved / Interrupted Timer</p>
              </div>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              A previously running timer was found for <strong className="text-white">"{pendingSessionPrompt.eventName}"</strong>. Should I continue this timer or start fresh?
            </p>
            <div className="p-3 rounded-xl bg-[#060A14] border border-[#1C2B48] flex items-center justify-between text-xs font-mono">
              <span className="text-slate-400">Status: <strong className="text-amber-400">{pendingSessionPrompt.status}</strong></span>
              <span className="text-slate-400">Segment: <strong className="text-white">#{pendingSessionPrompt.activeItemIndex + 1}</strong></span>
              <span className="text-slate-400">Elapsed: <strong className="text-blue-400">{Math.floor(pendingSessionPrompt.totalEventElapsedSeconds / 60)}m {pendingSessionPrompt.totalEventElapsedSeconds % 60}s</strong></span>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  TimerEngine.discardActiveSession();
                  StorageService.clearActiveSession();
                  setPendingSessionPrompt(null);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10 border border-white/10 transition-colors"
              >
                Start New (Discard)
              </button>
              <button
                type="button"
                onClick={() => {
                  TimerEngine.restoreSession(pendingSessionPrompt);
                  setPendingSessionPrompt(null);
                  setCurrentView('live');
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-500 shadow-[0_0_20px_rgba(37,99,235,0.4)] transition-all flex items-center gap-2"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Continue Timer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
