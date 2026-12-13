import React, { useState, useEffect } from 'react';
import { Minus, Square, X, Maximize2, Minimize2, Radio } from 'lucide-react';
import { DesktopBridge } from '../../services/desktopBridge';
import { TimerEngine } from '../../services/timerEngine';
import { brandIcon } from '../../assets/branding';
import { ActiveEventSession } from '../../types';

export const DesktopTitleBar: React.FC = () => {
  const [activeSession, setActiveSession] = useState<ActiveEventSession | null>(TimerEngine.getSession());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const isElectron = DesktopBridge.isElectron();

  useEffect(() => {
    const unsub = TimerEngine.subscribe((session) => setActiveSession({ ...session }));
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      unsub();
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  if (!isElectron) {
    return null;
  }

  const hasRunningEvent = Boolean(
    activeSession &&
    ['ACTIVE', 'WARNING', 'TIME_UP', 'GRACE', 'PAUSED', 'HOLD'].includes(activeSession.status)
  );

  return (
    <div className="h-8 bg-[#090D16] text-slate-300 border-b border-white/10 flex items-center justify-between px-3 select-none text-xs z-50 sticky top-0 drag-region">
      {/* Left: Brand & Status */}
      <div className="flex items-center gap-2.5 no-drag">
        <img src={brandIcon} alt="TIMEFLOW" className="h-4 w-4 object-contain" />
        <span className="font-bold tracking-tight text-white flex items-center gap-1.5">
          <span>TIMEFLOW</span>
          <span className="text-[10px] text-slate-500 font-normal hidden sm:inline">— Control The Flow Of Time</span>
        </span>

        {hasRunningEvent && activeSession && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 font-mono text-[10px]">
            <Radio className="w-2.5 h-2.5 animate-pulse text-blue-400" />
            <span className="truncate max-w-[140px] font-semibold">{activeSession.eventName}</span>
          </div>
        )}
      </div>

      {/* Right: Window Controls */}
      <div className="flex items-center">
        {/* Fullscreen Button */}
        <button
          onClick={() => DesktopBridge.toggleFullscreen()}
          className="h-8 px-2.5 text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center"
          title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen (F)'}
        >
          {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
        </button>

        {/* Electron-specific native controls (or styled controls in browser) */}
        {isElectron && (
          <>
            <button
              onClick={() => DesktopBridge.minimize()}
              className="h-8 px-3 text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center"
              title="Minimize"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              onClick={() => DesktopBridge.maximize()}
              className="h-8 px-3 text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center"
              title="Maximize / Restore"
            >
              <Square className="w-2.5 h-2.5" />
            </button>
            <button
              onClick={() => DesktopBridge.close()}
              className="h-8 px-3.5 text-slate-400 hover:text-white hover:bg-red-600 transition-colors flex items-center justify-center"
              title="Close TIMEFLOW"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
