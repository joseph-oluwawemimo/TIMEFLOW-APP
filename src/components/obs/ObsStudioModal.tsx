import React, { useState } from 'react';
import { X, Copy, Check, Tv, ExternalLink, Sliders, ShieldCheck } from 'lucide-react';
import { StorageService } from '../../services/storage';
import { LowerThirdPreset, ObsLowerThirdConfig } from '../../types';

interface ObsStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ObsStudioModal: React.FC<ObsStudioModalProps> = ({ isOpen, onClose }) => {
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const settings = StorageService.getSettings();
  const [lowerThirdConfig, setLowerThirdConfig] = useState<ObsLowerThirdConfig>(
    settings.obsLowerThird || {
      preset: 'broadcast',
      position: 'bottom-center',
      widthPercent: 85,
      fontSize: 'lg',
      fontFamily: 'sans',
      textAlign: 'left',
      bgStyle: 'glass',
      bgOpacity: 0.9,
      showBorder: true,
      timerFormat: 'smart',
      showEventTitle: true,
      showCurrentSegment: true,
      showStatus: true,
      showUsedTime: true,
      accentColor: '#1557D5'
    }
  );

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const timerUrl = `${origin}/?obs=timer`;
  const lowerThirdUrl = `${origin}/?obs=lower-third`;
  const fullScreenUrl = `${origin}/?obs=fullscreen`;

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedType(id);
    setTimeout(() => setCopiedType(null), 2500);
  };

  const handlePresetSelect = (preset: LowerThirdPreset) => {
    const updated = { ...lowerThirdConfig, preset };
    setLowerThirdConfig(updated);
    StorageService.saveSettings({ ...StorageService.getSettings(), obsLowerThird: updated });
  };

  const presets: { id: LowerThirdPreset; name: string; desc: string }[] = [
    { id: 'broadcast', name: 'Broadcast Banner', desc: 'Studio grade with accent strip and segment indicators' },
    { id: 'modern', name: 'Modern Pill', desc: 'Frosted glass pill with brand icon and pulse badge' },
    { id: 'church_service', name: 'Church Service', desc: 'Reverent gold and burgundy typography for worship streams' },
    { id: 'minimal', name: 'Minimal Badge', desc: 'Compact pill badge with current item and countdown' },
    { id: 'fullscreen', name: 'Stage Lower Bar', desc: 'Full-width bottom stage bar with time metrics' }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm select-none">
      <div className="bg-[#0E1526] border border-white/10 rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-blue-600/20 border border-blue-500/30 text-blue-400">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                OBS Studio & Broadcast Output
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  OFFLINE READY
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Overlay real-time synchronized timers directly into OBS Studio, vMix, or Wirecast.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Output URLs */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Browser Source Outputs (Copy & Paste Into OBS)
            </h3>

            {/* 1. Lower Third URL */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Lower Third Overlay</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300">
                      Transparent
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Sits cleanly over camera feeds. Configured with: <span className="text-blue-300 font-semibold">{lowerThirdConfig.preset}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={lowerThirdUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors text-xs flex items-center gap-1"
                    title="Preview in new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    onClick={() => copyToClipboard(lowerThirdUrl, 'lower_third')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-all"
                  >
                    {copiedType === 'lower_third' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedType === 'lower_third' ? 'Copied URL!' : 'Copy URL'}</span>
                  </button>
                </div>
              </div>
              <div className="font-mono text-xs text-slate-400 bg-black/40 p-2.5 rounded-xl border border-white/5 truncate">
                {lowerThirdUrl}
              </div>
            </div>

            {/* 2. Compact Timer URL */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Compact Corner Timer</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300">
                      Transparent
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Corner badge with segment title and synchronized countdown.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={timerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors text-xs flex items-center gap-1"
                    title="Preview in new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    onClick={() => copyToClipboard(timerUrl, 'timer')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-all"
                  >
                    {copiedType === 'timer' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedType === 'timer' ? 'Copied URL!' : 'Copy URL'}</span>
                  </button>
                </div>
              </div>
              <div className="font-mono text-xs text-slate-400 bg-black/40 p-2.5 rounded-xl border border-white/5 truncate">
                {timerUrl}
              </div>
            </div>

            {/* 3. Full-Screen Broadcast Feed URL */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-white">Full-Screen Stage Feed</div>
                  <div className="text-xs text-slate-400">
                    Clean high-resolution timer output without UI buttons.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={fullScreenUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors text-xs flex items-center gap-1"
                    title="Preview in new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    onClick={() => copyToClipboard(fullScreenUrl, 'fullscreen')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-all"
                  >
                    {copiedType === 'fullscreen' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedType === 'fullscreen' ? 'Copied URL!' : 'Copy URL'}</span>
                  </button>
                </div>
              </div>
              <div className="font-mono text-xs text-slate-400 bg-black/40 p-2.5 rounded-xl border border-white/5 truncate">
                {fullScreenUrl}
              </div>
            </div>
          </div>

          {/* Lower Third Presets Selector */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-blue-400" />
              Lower Third Presets
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {presets.map(p => {
                const isSelected = lowerThirdConfig.preset === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => handlePresetSelect(p.id)}
                    className={`p-3.5 rounded-2xl text-left border transition-all ${
                      isSelected
                        ? 'bg-blue-600/20 border-blue-500 text-white shadow-lg'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="font-bold text-sm">{p.name}</div>
                      {isSelected && <Check className="w-4 h-4 text-blue-400" />}
                    </div>
                    <div className="text-xs text-slate-400">{p.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Setup Instructions for OBS */}
          <div className="p-4 rounded-2xl bg-blue-950/40 border border-blue-500/20 space-y-2 text-xs text-slate-300">
            <div className="font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              How to add to OBS Studio in 30 Seconds:
            </div>
            <ol className="list-decimal list-inside space-y-1 text-slate-300 font-sans">
              <li>In OBS Studio, click the <strong className="text-white">+</strong> button under <strong>Sources</strong>.</li>
              <li>Select <strong>Browser</strong> and name it <em>TIMEFLOW Timer</em>.</li>
              <li>Paste the copied URL above into the <strong>URL</strong> field.</li>
              <li>For Lower Third, set <strong>Width: 1920</strong> and <strong>Height: 1080</strong>.</li>
              <li>Click <strong>OK</strong>. The transparent overlay will update in real time with 0ms delay!</li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
