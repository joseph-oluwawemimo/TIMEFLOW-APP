import React, { useEffect, useState } from 'react';
import {
  Bell, Calendar, History, Layers, LayoutGrid, Mic, Monitor,
  PanelLeftClose, PanelLeftOpen, Settings as SettingsIcon, Tv, Smartphone
} from 'lucide-react';
import { TimerEngine } from '../../services/timerEngine';
import { ActiveEventSession } from '../../types';
import { DisplaySync } from '../../services/displaySync';
import { brandIcon } from '../../assets/branding';

type WorkspaceView = 'dashboard' | 'events' | 'builder' | 'live' | 'history' | 'obs' | 'remote';

interface HeaderProps {
  currentView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  onOpenSettings: () => void;
  onStartDemoTour: () => void;
  onOpenVoiceStudio?: () => void;
  onSidebarPinnedChange: (pinned: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onNavigate,
  onOpenSettings,
  onStartDemoTour,
  onOpenVoiceStudio,
  onSidebarPinnedChange
}) => {
  const [activeSession, setActiveSession] = useState<ActiveEventSession | null>(TimerEngine.getSession());
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isPinnedOpen, setIsPinnedOpen] = useState<boolean>(() => localStorage.getItem('timeflow_sidebar_pinned') === 'true');
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const isExpanded = isPinnedOpen || isHovered;
  const navigate = (view: WorkspaceView) => {
    if (!isPinnedOpen) setIsHovered(false);
    onNavigate(view);
  };

  useEffect(() => {
    onSidebarPinnedChange(isPinnedOpen);
  }, [isPinnedOpen, onSidebarPinnedChange]);

  useEffect(() => {
    const unsub = TimerEngine.subscribe((session) => setActiveSession(session ? { ...session } : null));
    const updateClock = () => setCurrentTime(new Date().toLocaleTimeString([], {
      hour: '2-digit', minute: '2-digit', hour12: true
    }));
    updateClock();
    const clockInterval = setInterval(updateClock, 1000);
    return () => {
      unsub();
      clearInterval(clockInterval);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('timeflow_sidebar_pinned', String(isPinnedOpen));
  }, [isPinnedOpen]);

  const hasRunningEvent = Boolean(
    activeSession && ['ACTIVE', 'TIME_UP', 'GRACE', 'PAUSED', 'HOLD'].includes(activeSession.status)
  );

  const navigation = [
    { id: hasRunningEvent ? 'live' : 'dashboard', label: hasRunningEvent ? 'Live Control' : 'Dashboard', icon: LayoutGrid },
    { id: 'events', label: 'Event Manager', icon: Layers },
    { id: 'builder', label: 'Programme Builder', icon: Calendar },
    { id: 'obs', label: 'OBS Broadcast', icon: Tv },
    { id: 'remote', label: 'Phone Remote', icon: Smartphone },
    { id: 'history', label: 'Run History', icon: History }
  ] as const;

  const navButtonClass = (active: boolean) => `group flex h-11 w-full items-center rounded-2xl transition-all ${
    isExpanded ? 'gap-3 px-3' : 'justify-center'
  } ${active
    ? 'bg-[#2563EB] text-white shadow-[0_0_20px_rgba(37,99,235,0.45)]'
    : 'text-slate-400 hover:bg-[#111C31] hover:text-white'
  }`;

  const labelClass = `min-w-0 whitespace-nowrap text-sm font-bold transition-all duration-200 ${
    isExpanded ? 'translate-x-0 opacity-100' : 'pointer-events-none w-0 -translate-x-2 overflow-hidden opacity-0'
  }`;

  return (
    <>
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-[#1C2B48] bg-[#070D1A] py-5 shadow-2xl transition-[width] duration-200 lg:flex ${
          isExpanded ? 'w-[252px]' : 'w-[74px]'
        }`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-5 px-2">
          <button
            onClick={() => navigate('dashboard')}
            className={`flex h-12 items-center rounded-2xl p-1 transition-all ${isExpanded ? 'gap-3 px-2' : 'justify-center'}`}
            title="TIMEFLOW Dashboard"
          >
            <span className="flex h-11 w-11 flex-none items-center justify-center">
              <img src={brandIcon} alt="TIMEFLOW" className="h-9 w-9 object-contain drop-shadow-[0_0_12px_rgba(255,255,255,0.25)]" />
            </span>
            <span className={labelClass}>
              <span className="block text-left text-base font-black tracking-tight text-white">TIMEFLOW</span>
              <span className="block text-left text-[8px] uppercase tracking-[0.18em] text-blue-300">Control time</span>
            </span>
          </button>

          <nav className="flex flex-col gap-2.5" aria-label="Primary navigation">
            {navigation.map(({ id, label, icon: Icon }) => {
              const active = currentView === id || (id === 'live' && currentView === 'dashboard' && hasRunningEvent);
              return (
                <button key={id} onClick={() => navigate(id)} className={navButtonClass(active)} title={label}>
                  <Icon className="h-5 w-5 flex-none" />
                  <span className={labelClass}>{label}</span>
                </button>
              );
            })}

            <button onClick={() => DisplaySync.openDisplayWindow()} className={navButtonClass(false)} title="Open Stage Display">
              <Monitor className="h-5 w-5 flex-none" />
              <span className={labelClass}>Stage Display</span>
            </button>

            {onOpenVoiceStudio && (
              <button onClick={onOpenVoiceStudio} className={navButtonClass(false)} title="Microsoft Voice">
                <Mic className="h-5 w-5 flex-none" />
                <span className={labelClass}>Microsoft Voice</span>
              </button>
            )}
          </nav>
        </div>

        <div className="space-y-2 px-2">
          {isExpanded && (
            <div className="mx-1 mb-2 rounded-xl border border-[#1C2B48] bg-[#0D1527] px-3 py-2 text-xs">
              <div className="font-mono font-bold text-white">{currentTime || '00:00'}</div>
              <div className="mt-0.5 truncate text-[10px] text-slate-500">{activeSession?.eventName || 'System ready'}</div>
            </div>
          )}
          <button onClick={onOpenSettings} className={navButtonClass(false)} title="Settings">
            <SettingsIcon className="h-5 w-5 flex-none" />
            <span className={labelClass}>Settings</span>
          </button>
          <button
            onClick={() => { setIsPinnedOpen(value => !value); setIsHovered(false); }}
            className={navButtonClass(false)}
            title={isPinnedOpen ? 'Use icon-only sidebar' : 'Keep sidebar expanded'}
          >
            {isPinnedOpen ? <PanelLeftClose className="h-5 w-5 flex-none" /> : <PanelLeftOpen className="h-5 w-5 flex-none" />}
            <span className={labelClass}>{isPinnedOpen ? 'Icon-only mode' : 'Keep expanded'}</span>
          </button>
        </div>
      </aside>

      <header className={`sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#1C2B48] bg-[#070D1A]/95 px-4 backdrop-blur-md lg:px-8 ${isPinnedOpen ? 'lg:ml-[252px]' : 'lg:ml-[74px]'}`}>
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('dashboard')} className="flex h-9 w-9 items-center justify-center lg:hidden">
            <img src={brandIcon} alt="TIMEFLOW" className="h-8 w-8 object-contain" />
          </button>
          <div>
            <div className="text-base font-black leading-none tracking-tight text-white sm:text-lg">TIMEFLOW</div>
            <div className="mt-1 text-[8px] font-bold uppercase tracking-[0.22em] text-slate-400 sm:text-[9px]">CONTROL THE FLOW OF TIME</div>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <div className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${
            hasRunningEvent ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-400' : 'border-[#1E2E4A] bg-[#0E1729] text-slate-400'
          }`}>
            <span className={`h-2 w-2 rounded-full ${hasRunningEvent ? 'animate-pulse bg-emerald-500' : 'bg-slate-500'}`} />
            {hasRunningEvent ? 'LIVE' : 'READY'}
          </div>
          <div className="font-mono text-sm font-bold text-white sm:text-base">{currentTime || '00:00'}</div>
          <div className="hidden max-w-[200px] truncate text-sm font-semibold text-slate-200 sm:block">{activeSession?.eventName || 'No active event'}</div>
          <button onClick={onStartDemoTour} className="relative rounded-xl p-2 text-slate-400 hover:bg-[#111C31] hover:text-white" title="Guided tour">
            <Bell className="h-4 w-4" />
          </button>
          <button onClick={onOpenSettings} className="flex h-8 w-8 items-center justify-center rounded-full border border-[#1E2E4A] bg-[#111C31] text-xs font-bold text-slate-200" title="Settings">JD</button>
        </div>
      </header>

      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[#1C2B48] bg-[#070D1A]/95 px-1 py-2 backdrop-blur-md sm:px-4 lg:hidden">
        {[
          { id: 'dashboard' as const, label: 'Dashboard', icon: LayoutGrid },
          { id: 'events' as const, label: 'Events', icon: Layers },
          { id: 'live' as const, label: 'Live', icon: Tv },
          { id: 'builder' as const, label: 'Builder', icon: Calendar },
          { id: 'remote' as const, label: 'Phone', icon: Smartphone }
        ].map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => navigate(id)} className={`flex flex-col items-center gap-1 rounded-xl p-1.5 text-xs font-bold sm:p-2 ${currentView === id ? 'text-blue-400' : 'text-slate-400'}`}>
            <Icon className="h-4 w-4" /><span className="text-[9px]">{label}</span>
          </button>
        ))}
        <button onClick={onOpenSettings} className="flex flex-col items-center gap-1 rounded-xl p-1.5 text-xs font-bold text-slate-400 sm:p-2">
          <SettingsIcon className="h-4 w-4" /><span className="text-[9px]">Settings</span>
        </button>
      </div>
    </>
  );
};
