import React, { useState, useEffect } from 'react';
import { 
  X, 
  Mic, 
  Keyboard, 
  Database, 
  Sliders, 
  Check, 
  Download, 
  Upload,
  Tv,
  Monitor,
  Bell,
  Sparkles,
  RefreshCw,
  ArrowUpCircle,
  CheckCircle2,
  AlertCircle,
  ShieldCheck
} from 'lucide-react';
import { AlertSettings, HotkeyConfig, VoiceProfileType, LowerThirdPreset } from '../../types';
import { StorageService } from '../../services/storage';
import { SpeechEngine } from '../../services/speechEngine';
import { TimerEngine } from '../../services/timerEngine';
import { parseTransferPayload, resolveAdditiveEventImport } from '../../services/eventBundleTransfer';
import { DesktopBridge, UpdateStatusData } from '../../services/desktopBridge';
import { MicrosoftVoiceStatus } from '../voice/MicrosoftVoiceStatus';
import { PreferredVoicePicker } from '../voice/PreferredVoicePicker';
import { RingingTonePicker } from '../common/RingingTonePicker';
import { BrandAnimationPreview } from '../common/BrandAnimation';
import { DisplayAppearanceControls } from './DisplayAppearanceControls';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenVoiceStudio?: () => void;
  onOpenObsStudio?: () => void;
}

type TabType = 'timer' | 'voice' | 'alarm' | 'obs' | 'display' | 'hotkeys' | 'data' | 'updates';

export const SettingsModal: React.FC<SettingsModalProps> = ({ 
  isOpen, 
  onClose,
  onOpenVoiceStudio,
  onOpenObsStudio
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('timer');
  const [settings, setSettings] = useState<AlertSettings>(StorageService.getSettings());
  const [hotkeys, setHotkeys] = useState<HotkeyConfig>(StorageService.getHotkeys());
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [showBrandPreview, setShowBrandPreview] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [appVersion, setAppVersion] = useState<string>('1.7.0');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusData | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);
  const [customFeedUrl, setCustomFeedUrl] = useState<string>('');
  const [feedSuccessMessage, setFeedSuccessMessage] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setSettings(StorageService.getSettings());
      setHotkeys(StorageService.getHotkeys());
      setSavedSuccess(false);
      DesktopBridge.getAppVersion().then(setAppVersion);
    }
  }, [isOpen]);

  useEffect(() => {
    const unsubscribe = DesktopBridge.onUpdateStatus((statusData) => {
      setUpdateStatus(statusData);
      setIsCheckingUpdate(false);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const handleCheckForUpdates = async () => {
    setIsCheckingUpdate(true);
    setUpdateStatus({ status: 'checking', message: 'Checking for TIMEFLOW updates...' });
    const res = await DesktopBridge.checkForUpdates();
    if (!res.success && !DesktopBridge.isElectron()) {
      setIsCheckingUpdate(false);
      setUpdateStatus({ status: 'not-available', message: res.message });
    }
  };

  const handleDownloadUpdate = async () => {
    setUpdateStatus(prev => prev ? { ...prev, status: 'downloading', message: 'Starting update download...' } : null);
    await DesktopBridge.downloadUpdate();
  };

  const handleRestartAndInstall = () => {
    DesktopBridge.quitAndInstallUpdate();
  };

  const handleSetCustomFeed = async () => {
    if (!customFeedUrl.trim()) return;
    const res = await DesktopBridge.setUpdateFeedUrl(customFeedUrl.trim());
    if (res.success) {
      setFeedSuccessMessage('Feed URL successfully updated!');
      setTimeout(() => setFeedSuccessMessage(''), 3000);
    } else {
      setFeedSuccessMessage(`Failed: ${res.message || 'Could not set feed URL'}`);
    }
  };

  if (!isOpen) return null;

  const handleSave = () => {
    try {
    StorageService.saveSettings({ ...settings, displayAppearance: StorageService.getSettings().displayAppearance });
    StorageService.saveHotkeys(hotkeys);
    TimerEngine.updateSettings(StorageService.getSettings());
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 600);
    } catch (error) { setSaveError((error as Error).message); }
  };

  const applyLivePreset = (preset: LowerThirdPreset) => {
    try {
      const latest = StorageService.getSettings();
      const obsLowerThird = { ...latest.obsLowerThird!, preset };
      StorageService.saveSettings({ ...latest, obsLowerThird });
      setSettings(previous => ({ ...previous, obsLowerThird })); setSaveError('');
    } catch (error) { setSaveError((error as Error).message); }
  };

  const handleExportBackup = () => {
    const backupJson = StorageService.exportBackup();
    const blob = new Blob([backupJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timeflow_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      try {
        const parsed = parseTransferPayload(content);
        if (parsed.kind === 'events') {
          const res = resolveAdditiveEventImport(parsed.events, StorageService.getEvents(), 'copy');
          for (const evt of res.addedEvents) StorageService.saveEvent(evt);
          alert(`Imported ${res.addedEvents.length} event(s) safely alongside your existing database!`);
          window.location.reload();
          return;
        }
      } catch {
        // Fallback to full database restore attempt below
      }
      if (StorageService.importBackup(content)) {
        alert('Full database backup successfully restored!');
        window.location.reload();
      } else {
        alert('Failed to parse backup or event JSON file.');
      }
    };
    reader.readAsText(file);
  };


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm select-none">
      <div className="w-full max-w-3xl rounded-3xl bg-[#0E1526] border border-white/10 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-wide">
                TIMEFLOW System & Production Settings
              </h2>
              <p className="text-xs text-slate-400">Configure timer policies, voice engine, audio alarms, OBS overlays, and hotkeys.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center border-b border-white/10 px-5 gap-2 overflow-x-auto text-xs font-semibold bg-black/20">
          {[
            { id: 'timer', label: 'Timer', icon: Sliders },
            { id: 'voice', label: 'Voice', icon: Mic },
            { id: 'alarm', label: 'Alarm & Bells', icon: Bell },
            { id: 'obs', label: 'OBS Broadcast', icon: Tv },
            { id: 'display', label: 'Display & Desktop', icon: Monitor },
            { id: 'hotkeys', label: 'Hotkeys', icon: Keyboard },
            { id: 'data', label: 'Backup & Reset', icon: Database },
            { id: 'updates', label: 'Updates & Version', icon: RefreshCw },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`flex items-center gap-2 py-3 px-3 border-b-2 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-blue-500 text-blue-400 font-bold'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* TAB 1: TIMER */}
          {activeTab === 'timer' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h4 className="font-bold text-white text-sm">Timer Display & Overtime Style</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Timer Digits Format</label>
                    <select
                      value={settings.obsLowerThird?.timerFormat || 'smart'}
                      onChange={(e) => setSettings({
                        ...settings,
                        obsLowerThird: { ...settings.obsLowerThird!, timerFormat: e.target.value as any }
                      })}
                      className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-white outline-none"
                    >
                      <option value="smart">Smart (MM:SS, auto HH:MM:SS)</option>
                      <option value="mm:ss">Always MM:SS</option>
                      <option value="hh:mm:ss">Always HH:MM:SS</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">Overtime Display Behavior</label>
                    <div className="p-2 rounded-xl bg-black/40 border border-white/10 text-white font-mono text-xs">
                      Count upward: <span className="text-red-400 font-bold">+00:01, +00:02...</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h4 className="font-bold text-white text-sm">Timing Modes & Progression</h4>
                <p className="text-slate-400 leading-relaxed">
                  Continuous mode is the normal workflow and advances automatically. Choose Approval only when an operator must confirm each next item.
                </p>
                <div className="flex items-center gap-3">
                  <span className="text-slate-300 font-medium">Default Run Mode:</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSettings({ ...settings, defaultRunMode: 'continuous' })}
                      className={`rounded-full border px-3 py-1 font-bold ${settings.defaultRunMode === 'continuous' ? 'border-emerald-500 bg-emerald-600 text-white' : 'border-white/10 bg-black/30 text-slate-400'}`}
                    >
                      Continuous
                    </button>
                    <button
                      onClick={() => setSettings({ ...settings, defaultRunMode: 'approval' })}
                      className={`rounded-full border px-3 py-1 font-bold ${settings.defaultRunMode === 'approval' ? 'border-blue-500 bg-blue-600 text-white' : 'border-white/10 bg-black/30 text-slate-400'}`}
                    >
                      Approval
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: VOICE */}
          {activeTab === 'voice' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-white text-sm">Microsoft Laptop Voice</h4>
                  <p className="text-slate-400 text-xs">Prefers a natural voice when this browser provides one; otherwise uses an installed Windows voice</p>
                </div>
                {onOpenVoiceStudio && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenVoiceStudio();
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Open Voice Studio
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'nigerian_commanding', label: 'Microsoft Nigerian', desc: 'Prefers en-NG; otherwise the best available English voice' },
                  { id: 'commanding_female', label: 'Microsoft Female', desc: 'Female Windows voice; natural when available' },
                  { id: 'commanding_male', label: 'Microsoft Male', desc: 'Male Windows voice; natural when available' }
                ].map(v => (
                  <button
                    key={v.id}
                    onClick={() => {
                      setSettings({ ...settings, voiceProfile: v.id as VoiceProfileType });
                      SpeechEngine.setProfile(v.id as VoiceProfileType);
                    }}
                    className={`p-3 rounded-2xl text-left border transition-all ${
                      settings.voiceProfile === v.id
                        ? 'bg-indigo-600/20 border-indigo-500 text-white shadow'
                        : 'bg-black/30 border-white/10 text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <div className="font-bold text-xs text-white">{v.label}</div>
                    <div className="text-[10px] text-slate-400 mt-1">{v.desc}</div>
                  </button>
                ))}
              </div>

              <PreferredVoicePicker value={settings.preferredVoiceURI} onChange={preferredVoiceURI => setSettings({ ...settings, preferredVoiceURI })} />
              <label className="flex items-center gap-3 rounded-xl border border-white/10 p-3 text-xs font-bold text-slate-300">
                <input type="checkbox" checked={settings.voiceAnnounceTimeUp} onChange={event => {
                  const enabled = event.target.checked;
                  const soundMode = enabled
                    ? settings.soundMode === 'silent' ? 'voice_only' : settings.soundMode === 'sound_only' ? 'sound_and_voice' : settings.soundMode
                    : settings.soundMode === 'voice_only' ? 'silent' : settings.soundMode === 'sound_and_voice' ? 'sound_only' : settings.soundMode;
                  setSettings({ ...settings, voiceAnnounceTimeUp: enabled, soundMode });
                }} />Speak at time-up and when the next activity starts
              </label>
              <MicrosoftVoiceStatus />

              <button
                type="button"
                onClick={() => {
                  SpeechEngine.setConfig(true, settings.voiceVolume, settings.voiceRate, settings.voicePitch, settings.voiceProfile);
                  SpeechEngine.setPreferredVoice(settings.preferredVoiceURI || '');
                  SpeechEngine.testVoice('Praise and worship. Time is over. Hymn. Time is starting.', settings.voiceProfile);
                }}
                className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2 text-xs font-bold text-indigo-300 hover:bg-indigo-500/20"
              >
                Test Microsoft voice
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-black/30 border border-white/10">
                  <label className="block text-slate-400 mb-1">Voice Volume</label>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={settings.voiceVolume}
                    onChange={(e) => setSettings({ ...settings, voiceVolume: parseFloat(e.target.value) })}
                    className="w-full accent-indigo-500"
                  />
                  <div className="text-right font-mono text-slate-400 mt-1">{Math.round(settings.voiceVolume * 100)}%</div>
                </div>

                <div className="p-3 rounded-xl bg-black/30 border border-white/10">
                  <label className="block text-slate-400 mb-1">Speech Speed</label>
                  <input
                    type="range"
                    min="0.6"
                    max="1.4"
                    step="0.05"
                    value={settings.voiceRate}
                    onChange={(e) => setSettings({ ...settings, voiceRate: parseFloat(e.target.value) })}
                    className="w-full accent-indigo-500"
                  />
                  <div className="text-right font-mono text-slate-400 mt-1">{settings.voiceRate}x</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'alarm' && (
            <div className="space-y-5">
              <h4 className="text-sm font-bold text-white">Your ringing tones</h4>
              <RingingTonePicker value={settings.bellTone} onChange={bellTone => setSettings({ ...settings, bellTone })} />
              <label className="block text-xs font-bold text-slate-300">Bell volume
                <input aria-label="Bell volume" type="range" min="0" max="1" step="0.05" value={settings.bellVolume ?? 0.85} onChange={event => setSettings({ ...settings, bellVolume: Number(event.target.value) })} className="mt-3 w-full accent-blue-500" />
                <span className="mt-1 block text-right text-slate-400">{Math.round((settings.bellVolume ?? 0.85) * 100)}%</span>
              </label>
            </div>
          )}

          {/* TAB 4: OBS BROADCAST */}
          {activeTab === 'obs' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-white text-sm">OBS Production & Livestream Integration</h4>
                  <p className="text-slate-400 text-xs">Transparent overlays for OBS Studio, vMix, and switcher systems</p>
                </div>
                {onOpenObsStudio && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenObsStudio();
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs"
                  >
                    <Tv className="w-3.5 h-3.5" /> Open OBS Manager
                  </button>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h5 className="font-bold text-white text-xs uppercase tracking-wider">Lower Third Preset</h5>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'broadcast', label: 'Broadcast Banner' },
                    { id: 'modern', label: 'Modern Pill' },
                    { id: 'church_service', label: 'Church Service' },
                    { id: 'minimal', label: 'Minimal Badge' },
                    { id: 'fullscreen', label: 'Stage Lower Bar' }
                  ].map(p => (
                    <button
                      key={p.id}
                      onClick={() => applyLivePreset(p.id as LowerThirdPreset)}
                      className={`p-2.5 rounded-xl border text-center font-bold text-xs transition-all ${
                        settings.obsLowerThird?.preset === p.id
                          ? 'bg-blue-600 text-white border-blue-500'
                          : 'bg-black/30 border-white/10 text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/30 border border-white/10 font-mono text-[11px] text-slate-400 space-y-1">
                <div>Timer Overlay URL: <span className="text-blue-400 font-bold">{window.location.origin}/?obs=timer</span></div>
                <div>Lower Third URL: <span className="text-blue-400 font-bold">{window.location.origin}/?obs=lower-third</span></div>
                <div>Stage Feed URL: <span className="text-blue-400 font-bold">{window.location.origin}/?obs=fullscreen</span></div>
              </div>
            </div>
          )}

          {/* TAB 5: DISPLAY & DESKTOP */}
          {activeTab === 'display' && (
            <div className="space-y-4">
              <DisplayAppearanceControls />
              <button type="button" onClick={() => setShowBrandPreview(true)} className="rounded-xl bg-blue-600 px-4 py-3 text-xs font-bold text-white">Preview TIMEFLOW animation</button>
              {showBrandPreview && <BrandAnimationPreview splash onFinish={() => setShowBrandPreview(false)} />}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <h4 className="font-bold text-white text-sm">Windows Native Desktop Application</h4>
                <p className="text-slate-400 leading-relaxed text-xs">
                  TIMEFLOW is packaged as a high-performance Windows executable application (<code className="text-blue-300">TIMEFLOW Setup.exe</code>) with offline-first data storage, desktop shortcut, application icon, and native window control.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <h4 className="font-bold text-white text-sm">Full-Screen Stage Monitor</h4>
                <p className="text-slate-400 text-xs">
                  Press <kbd className="px-2 py-0.5 rounded bg-black/50 border border-white/20 text-blue-400 font-mono">F</kbd> anytime on the presentation screen to toggle borderless full-screen display.
                </p>
              </div>
            </div>
          )}

          {/* TAB 6: HOTKEYS */}
          {activeTab === 'hotkeys' && (
            <div className="space-y-3">
              <div className="space-y-2">
                {[
                  { action: 'Pause / Resume Countdown', key: hotkeys.pauseResume },
                  { action: 'Advance to Next Segment', key: hotkeys.nextSegment },
                  { action: 'Quick Grant Grace (+5m)', key: hotkeys.grantGrace.toUpperCase() },
                  { action: 'Add 1 Minute to Segment', key: hotkeys.addMinute },
                  { action: 'Reduce 1 Minute from Segment', key: hotkeys.reduceMinute },
                  { action: 'End Segment Early', key: hotkeys.endEarly.toUpperCase() },
                  { action: 'Restart Segment from 00:00', key: hotkeys.restartSegment.toUpperCase() },
                  { action: 'Toggle Fullscreen', key: hotkeys.fullscreen.toUpperCase() },
                  { action: 'Emergency Stop', key: hotkeys.emergencyStop }
                ].map((hk, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 rounded-xl bg-black/30 border border-white/10">
                    <span className="text-white font-medium">{hk.action}</span>
                    <kbd className="px-2.5 py-1 rounded bg-[#152238] border border-[#1E2E4A] font-mono text-xs text-blue-400 font-bold">
                      {hk.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 7: DATA & BACKUP */}
          {activeTab === 'data' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h4 className="font-bold text-white text-sm">Local Storage Export &amp; Event / Database Import</h4>
                <p className="text-slate-400 text-xs">
                  Export a full database backup, or restore either a whole backup file or individual/bundled `.timeflow.json` event files (added safely without overwriting unrelated data).
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    onClick={handleExportBackup}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Full Database</span>
                  </button>

                  <label className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 border border-white/10 font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Restore Backup or Import Event(s)</span>
                    <input type="file" accept=".json,.timeflow.json,.timeflowpack.json" onChange={handleImportBackup} className="hidden" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: UPDATES & VERSION */}
          {activeTab === 'updates' && (
            <div className="space-y-4">
              {/* Header card with app identity */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-950/40 via-indigo-950/20 to-transparent border border-blue-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/20 border border-white/20 overflow-hidden">
                    <img src="/src/assets/timeflow-icon-dark.png" alt="TIMEFLOW" className="w-9 h-9 object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-extrabold text-white text-base tracking-wide">TIMEFLOW</h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        v{appVersion}
                      </span>
                      {DesktopBridge.isElectron() ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> Desktop Shell
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-500/20 text-slate-300 border border-white/10">
                          Web Mode
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Precision Event Timing & Production Control System
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCheckForUpdates}
                  disabled={isCheckingUpdate}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-50 text-white font-bold transition-all shadow-md shadow-blue-600/30"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                  <span>{isCheckingUpdate ? 'Checking Updates...' : 'Check for Updates'}</span>
                </button>
              </div>

              {/* Status & Download Card */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white text-sm flex items-center gap-2">
                    <ArrowUpCircle className="w-4 h-4 text-blue-400" />
                    <span>Auto-Update Engine Status</span>
                  </h4>
                  {updateStatus?.status === 'downloaded' && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      Update Ready
                    </span>
                  )}
                  {updateStatus?.status === 'available' && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      New Release Available
                    </span>
                  )}
                </div>

                {/* Status description */}
                <div className="p-3.5 rounded-xl bg-black/40 border border-white/5 flex flex-col gap-2">
                  <div className="flex items-start gap-2.5">
                    {updateStatus?.status === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
                    ) : updateStatus?.status === 'downloaded' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
                    )}
                    <div className="flex-1">
                      <p className="text-white font-medium text-xs">
                        {updateStatus?.message || (DesktopBridge.isElectron() ? 'Automated in-place updater is active. Ready to check repository for new releases.' : 'You are running in a web browser. Download the Windows Setup.exe to enable auto-updates.')}
                      </p>
                      {updateStatus?.version && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Detected release version: <span className="text-blue-300 font-mono">v{updateStatus.version}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Progress bar if downloading */}
                  {updateStatus?.status === 'downloading' && (
                    <div className="space-y-1.5 pt-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-300 font-mono">
                        <span>Downloading Update...</span>
                        <span>{Math.round(updateStatus.percent || 0)}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, updateStatus.percent || 0))}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Action buttons depending on state */}
                  {updateStatus?.status === 'available' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleDownloadUpdate}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition-all shadow-md"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Update (v{updateStatus.version})</span>
                      </button>
                    </div>
                  )}

                  {updateStatus?.status === 'downloaded' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleRestartAndInstall}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-all shadow-lg shadow-emerald-600/30"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>Restart & Apply Update Now</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Feed & Server Configuration */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <h4 className="font-bold text-white text-sm">Update Channel & Repository</h4>
                <p className="text-slate-400 text-xs">
                  TIMEFLOW automatically checks GitHub Releases (<span className="font-mono text-blue-300">joseph-oluwawemimo/TIMEFLOW-APP</span>) for signed updates. You can also specify a custom local/LAN update server URL.
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={customFeedUrl}
                    onChange={(e) => setCustomFeedUrl(e.target.value)}
                    placeholder="https://github.com/joseph-oluwawemimo/TIMEFLOW-APP/releases/latest/download"
                    className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleSetCustomFeed}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 border border-white/10 font-bold transition-all whitespace-nowrap"
                  >
                    Set Feed URL
                  </button>
                </div>
                {feedSuccessMessage && (
                  <p className="text-xs text-blue-400 font-medium">{feedSuccessMessage}</p>
                )}
              </div>

              {/* Installer & Packaging specs */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <h4 className="font-bold text-white text-sm">Installer & Binary Information</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
                  <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Package Format</span>
                    <span className="font-mono text-white">NSIS Installer (TIMEFLOW Setup.exe)</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Setup Icon</span>
                    <span className="font-mono text-white">Multi-DPI timeflow.ico (from icon-dark.png)</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Differential Updates</span>
                    <span className="font-mono text-emerald-400 font-bold">Enabled (Delta Block Sync)</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">Local Port & Relay</span>
                    <span className="font-mono text-blue-300">5173 (OBS & Remote Sources)</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {saveError && <p role="alert" className="px-5 py-3 text-sm text-red-300">{saveError}</p>}
        {/* Footer */}
        <div className="flex items-center justify-between p-5 border-t border-white/10 bg-black/30">
          <div className="text-xs text-emerald-400 font-medium">
            {savedSuccess && 'Settings successfully applied!'}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 shadow-md transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Save & Apply</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
