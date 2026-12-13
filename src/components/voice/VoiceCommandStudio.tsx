import React, { useState, useEffect } from 'react';
import {
  X,
  Mic,
  Sparkles,
  Play,
  Square,
  RefreshCw,
  Check,
  Trash2,
  Radio,
  CheckCircle
} from 'lucide-react';
import { SpeechEngine } from '../../services/speechEngine';
import { StorageService } from '../../services/storage';
import { RecordingService, AudioRecordResult } from '../../services/recordingService';
import { VoiceProfileType, VoiceRecording } from '../../types';
import { ConfirmModal } from '../common/ConfirmModal';
import { MicrosoftVoiceStatus } from './MicrosoftVoiceStatus';
import { PreferredVoicePicker } from './PreferredVoicePicker';

interface VoiceCommandStudioProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VoiceCommandStudio: React.FC<VoiceCommandStudioProps> = ({ isOpen, onClose }) => {
  const currentSettings = StorageService.getSettings();
  const [activeTab, setActiveTab] = useState<'tts_packs' | 'record' | 'my_recordings'>('tts_packs');

  // TTS Settings
  const [profile, setProfile] = useState<VoiceProfileType>(currentSettings.voiceProfile || 'nigerian_commanding');
  const [volume, setVolume] = useState<number>(currentSettings.voiceVolume ?? 0.9);
  const [rate, setRate] = useState<number>(currentSettings.voiceRate ?? 1.0);
  const [preferredVoiceURI, setPreferredVoiceURI] = useState(currentSettings.preferredVoiceURI || '');
  const [recordings, setRecordings] = useState<VoiceRecording[]>([]);

  // Generator inputs
  const [eventName, setEventName] = useState<string>('Praise & Worship');
  const [durationMinutes, setDurationMinutes] = useState<number>(20);
  const [instruction, setInstruction] = useState<string>('Please be seated promptly and join in reverence.');
  const [generatedPhrase, setGeneratedPhrase] = useState<string>(
    'Attention please. Praise and worship begins now. You have twenty minutes. Please be seated promptly and join in reverence.'
  );
  const [isPlayingTts, setIsPlayingTts] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);

  // Recording State (Requirement 33 & 34)
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordedDuration, setRecordedDuration] = useState<number>(0);
  const [activeRecordResult, setActiveRecordResult] = useState<AudioRecordResult | null>(null);
  const [recordingName, setRecordingName] = useState<string>('Praise & Worship Start');
  const [recordingTrigger, setRecordingTrigger] = useState<'start' | 'warning' | 'time_up' | 'custom'>('start');
  const [isPlayingRecording, setIsPlayingRecording] = useState<string | null>(null);
  const [deleteRecordingTarget, setDeleteRecordingTarget] = useState<VoiceRecording | null>(null);

  useEffect(() => {
    setRecordings(StorageService.getRecordings());
  }, [isOpen]);

  // Timer for recording duration
  useEffect(() => {
    let interval: number;
    if (isRecording) {
      interval = window.setInterval(() => {
        setRecordedDuration(prev => prev + 1);
      }, 1000);
    } else {
      setRecordedDuration(0);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  if (!isOpen) return null;

  const handleProfileChange = (newProfile: VoiceProfileType) => {
    setProfile(newProfile);
    SpeechEngine.setProfile(newProfile);
    saveSettings({ voiceProfile: newProfile });
  };

  const handleGenerate = () => {
    const text = SpeechEngine.generateAnnouncementText(eventName, durationMinutes, instruction);
    setGeneratedPhrase(text);
  };

  const handlePreviewTts = () => {
    setIsPlayingTts(true);
    SpeechEngine.setConfig(true, volume, rate, 1.0, profile);
    SpeechEngine.speak(generatedPhrase);
    setTimeout(() => setIsPlayingTts(false), 4500);
  };

  const handleStopTts = () => {
    SpeechEngine.stop();
    setIsPlayingTts(false);
  };

  const saveSettings = (partial: Partial<typeof currentSettings>) => {
    const updated = {
      ...currentSettings,
      voiceProfile: profile,
      voiceVolume: volume,
      voiceRate: rate,
      ...partial
    };
    StorageService.saveSettings(updated);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  // --- RECORDING ACTIONS (Requirement 33 & 34) ---
  const handleStartRecord = async () => {
    try {
      setActiveRecordResult(null);
      await RecordingService.startRecording();
      setIsRecording(true);
    } catch (err: any) {
      alert(err.message || 'Microphone error');
    }
  };

  const handleStopRecord = async () => {
    try {
      const res = await RecordingService.stopRecording();
      setIsRecording(false);
      setActiveRecordResult(res);
    } catch (err: any) {
      setIsRecording(false);
      alert(err.message || 'Recording stopped with error');
    }
  };

  const handlePlayActiveRecording = () => {
    if (!activeRecordResult) return;
    setIsPlayingRecording('preview');
    RecordingService.playAudio(activeRecordResult.dataUri, () => {
      setIsPlayingRecording(null);
    });
  };

  const handleSaveActiveRecording = () => {
    if (!activeRecordResult) return;
    const newRec: VoiceRecording = {
      id: `rec-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: recordingName.trim() || 'Custom Announcement',
      durationSeconds: activeRecordResult.durationSeconds,
      audioDataUri: activeRecordResult.dataUri,
      triggerType: recordingTrigger,
      createdAt: new Date().toLocaleDateString()
    };
    StorageService.saveRecording(newRec);
    setRecordings(StorageService.getRecordings());
    setActiveRecordResult(null);
    setActiveTab('my_recordings');
  };

  const handleDeleteRecording = () => {
    if (!deleteRecordingTarget) return;
    StorageService.deleteRecording(deleteRecordingTarget.id);
    setRecordings(prev => prev.filter(r => r.id !== deleteRecordingTarget.id));
    setDeleteRecordingTarget(null);
  };

  const handlePlaySavedRecording = (rec: VoiceRecording) => {
    if (isPlayingRecording === rec.id) {
      RecordingService.stopPlayback();
      setIsPlayingRecording(null);
      return;
    }
    setIsPlayingRecording(rec.id);
    RecordingService.playAudio(rec.audioDataUri, () => {
      setIsPlayingRecording(null);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm select-none">
      <div className="bg-[#0B1328] border border-[#1C2B48] rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#1C2B48] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-400">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                MICROSOFT VOICE & ANNOUNCEMENT STUDIO
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
                  LAPTOP VOICE
                </span>
                {isSaved && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 font-bold animate-pulse">
                    SAVED ✓
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-400">
                Uses the Microsoft voices available on your laptop, with Nigerian English preferred.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Microsoft Voice Studio"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 pt-4 border-b border-[#1C2B48] flex items-center gap-2 bg-[#080E1E]">
          <button
            onClick={() => setActiveTab('tts_packs')}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-bold transition-all border-b-2 ${
              activeTab === 'tts_packs'
                ? 'border-blue-500 text-white bg-blue-600/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Microsoft Voices
          </button>

          <button
            onClick={() => setActiveTab('record')}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-bold transition-all border-b-2 ${
              activeTab === 'record'
                ? 'border-red-500 text-white bg-red-600/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Record Custom Voice
          </button>

          <button
            onClick={() => setActiveTab('my_recordings')}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-bold transition-all border-b-2 ${
              activeTab === 'my_recordings'
                ? 'border-indigo-500 text-white bg-indigo-600/10'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            My Recordings Library ({recordings.length})
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* TAB 1: NATURAL OFFLINE VOICE PACKS & TTS */}
          {activeTab === 'tts_packs' && (
            <div className="space-y-6">
              <PreferredVoicePicker value={preferredVoiceURI} onChange={value => { setPreferredVoiceURI(value); saveSettings({ preferredVoiceURI: value }); }} />
              <MicrosoftVoiceStatus />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center justify-between">
                  <span>Choose a Microsoft voice profile</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {([
                    { id: 'nigerian_commanding', name: 'Microsoft Nigerian', description: 'Nigerian English when available; otherwise the best available Microsoft English voice.' },
                    { id: 'commanding_female', name: 'Microsoft Female', description: 'A clear female Microsoft English voice from this laptop.' },
                    { id: 'commanding_male', name: 'Microsoft Male', description: 'A firm male Microsoft English voice from this laptop.' }
                  ] as const).map(voice => (
                    <div
                      key={voice.id}
                      className="p-4 rounded-2xl bg-[#0F1932] border border-[#1E2E4A] flex flex-col justify-between gap-3 shadow-md"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold text-white tracking-tight">{voice.name}</span>
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                            profile === voice.id
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-slate-700 text-slate-300'
                          }`}>
                            {profile === voice.id ? 'Selected' : 'Available profile'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 leading-relaxed">{voice.description}</div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#1C2B48] flex-wrap">
                        <button
                          onClick={() => {
                            SpeechEngine.setConfig(true, volume, rate, 1, voice.id);
                            SpeechEngine.testVoice('Praise and worship. Time is over. Hymn. Time is starting.', voice.id);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Test Voice</span>
                        </button>

                        <button
                          onClick={() => handleProfileChange(voice.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                          title="Set as active profile"
                        >
                          Set Default
                        </button>

                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* TTS Speed & Volume Sliders */}
              <div className="p-4 rounded-2xl bg-[#091022] border border-[#1C2B48] grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs font-bold uppercase text-slate-400 mb-1.5">
                    <span>Voice Volume</span>
                    <span className="text-blue-400 font-mono">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={volume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setVolume(v);
                      saveSettings({ voiceVolume: v });
                    }}
                    className="w-full accent-blue-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-bold uppercase text-slate-400 mb-1.5">
                    <span>Speech Rate (Pacing)</span>
                    <span className="text-blue-400 font-mono">{rate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.3"
                    step="0.05"
                    value={rate}
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      setRate(r);
                      saveSettings({ voiceRate: r });
                    }}
                    className="w-full accent-blue-500"
                  />
                </div>
              </div>

              {/* Announcement Generator & Preview */}
              <div className="p-5 rounded-2xl bg-[#0F1932] border border-[#1E2E4A] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                    <Sparkles className="w-4 h-4 text-blue-400" />
                    <span>Stage Announcement Generator</span>
                  </div>
                  <button
                    onClick={handleGenerate}
                    className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-semibold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Regenerate Text</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                      Event / Segment Title
                    </label>
                    <input
                      type="text"
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#060A14] border border-[#1C2B48] text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                      Allocated Minutes
                    </label>
                    <input
                      type="number"
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-[#060A14] border border-[#1C2B48] text-white text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Audience Instruction / Guidance
                  </label>
                  <input
                    type="text"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#060A14] border border-[#1C2B48] text-white text-xs"
                    placeholder="e.g. Please be seated promptly and join in reverence."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Announcement Script Output
                  </label>
                  <textarea
                    rows={2}
                    value={generatedPhrase}
                    onChange={(e) => setGeneratedPhrase(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#060A14] border border-[#1C2B48] text-white text-xs font-sans leading-relaxed focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  {isPlayingTts ? (
                    <button
                      onClick={handleStopTts}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Voice</span>
                    </button>
                  ) : (
                    <button
                      onClick={handlePreviewTts}
                      className="flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Speak Announcement</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: RECORD YOUR OWN VOICE (Requirement 33 & 34) */}
          {activeTab === 'record' && (
            <div className="p-6 rounded-2xl bg-[#0F1932] border border-[#1E2E4A] space-y-6">
              <div className="text-center max-w-lg mx-auto">
                <h3 className="text-lg font-bold text-white tracking-tight">
                  Studio Microphone Voice Recorder
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Record custom voice cues directly on this device. Cleaned audio will be automatically normalized and saved to your offline library.
                </p>
              </div>

              {/* Big Visual Recording Display */}
              <div className="p-8 rounded-3xl bg-[#070D1A] border border-[#1C2B48] flex flex-col items-center justify-center text-center">
                {isRecording ? (
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-20 h-20 rounded-full bg-rose-600 flex items-center justify-center shadow-[0_0_30px_rgba(225,29,72,0.6)] animate-pulse">
                      <Mic className="w-10 h-10 text-white" />
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-widest text-rose-400 animate-pulse">
                        RECORDING AUDIO...
                      </div>
                      <div className="font-mono text-3xl font-black text-white mt-1">
                        00:{recordedDuration.toString().padStart(2, '0')}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 border border-slate-700">
                      <Mic className="w-8 h-8" />
                    </div>
                    <div className="text-xs text-slate-400">
                      {activeRecordResult ? 'Recording complete. Review or save below.' : 'Click "Start Recording" to capture audio.'}
                    </div>
                  </div>
                )}

                {/* Recorder Controls */}
                <div className="mt-6 flex items-center gap-3">
                  {!isRecording ? (
                    <button
                      onClick={handleStartRecord}
                      className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg transition-all"
                    >
                      <Radio className="w-4 h-4" />
                      <span>{activeRecordResult ? 'Record Again' : 'Start Recording'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={handleStopRecord}
                      className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs shadow-lg transition-all"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Stop Recording</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Review & Save Panel */}
              {activeRecordResult && !isRecording && (
                <div className="p-4 rounded-2xl bg-[#091022] border border-blue-500/30 space-y-4 animate-in fade-in duration-200">
                  <div className="text-xs font-bold uppercase text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4" />
                    <span>Audio Captured ({activeRecordResult.durationSeconds}s)</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                        Recording Title
                      </label>
                      <input
                        type="text"
                        value={recordingName}
                        onChange={(e) => setRecordingName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#060A14] border border-[#1C2B48] text-white text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                        Trigger Assignment
                      </label>
                      <select
                        value={recordingTrigger}
                        onChange={(e) => setRecordingTrigger(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl bg-[#060A14] border border-[#1C2B48] text-white text-xs"
                      >
                        <option value="start">Event / Segment Start</option>
                        <option value="warning">5-Minute Warning</option>
                        <option value="time_up">Time Up (Conclude)</option>
                        <option value="custom">General Custom Cue</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      onClick={handlePlayActiveRecording}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isPlayingRecording === 'preview' ? 'Playing...' : 'Play Back'}</span>
                    </button>

                    <button
                      onClick={handleSaveActiveRecording}
                      className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save to My Recordings</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: MY RECORDINGS LIBRARY (Requirement 36) */}
          {activeTab === 'my_recordings' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Custom Saved Announcements
                </h3>
                <button
                  onClick={() => setActiveTab('record')}
                  className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-semibold"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Record New Announcement</span>
                </button>
              </div>

              {recordings.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#0A1124] border border-[#1C2B48] text-center">
                  <Mic className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                  <div className="text-sm font-bold text-slate-300">No recordings saved yet</div>
                  <p className="text-xs text-slate-500 mt-1">
                    Record your own voice to play at segment start, warnings, or time-up.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {recordings.map((rec) => {
                    const isPlaying = isPlayingRecording === rec.id;

                    return (
                      <div
                        key={rec.id}
                        className="p-3.5 rounded-xl bg-[#0F1932] border border-[#1E2E4A] flex items-center justify-between gap-3 hover:border-slate-700 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handlePlaySavedRecording(rec)}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                              isPlaying
                                ? 'bg-rose-600 text-white shadow-md'
                                : 'bg-blue-600/20 text-blue-400 hover:bg-blue-600/30'
                            }`}
                          >
                            {isPlaying ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                          </button>

                          <div>
                            <div className="text-xs font-bold text-white">{rec.name}</div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                              <span>Duration: {rec.durationSeconds}s</span>
                              <span>•</span>
                              <span className="capitalize text-indigo-400 font-semibold">{rec.triggerType} trigger</span>
                              <span>•</span>
                              <span>{rec.createdAt}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setDeleteRecordingTarget(rec)}
                            className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors"
                            title="Delete recording"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={Boolean(deleteRecordingTarget)}
          title={`Delete "${deleteRecordingTarget?.name}"?`}
          message="Are you sure you want to permanently delete this voice recording from your library?"
          confirmText="Delete Recording"
          cancelText="Cancel"
          variant="danger"
          onConfirm={handleDeleteRecording}
          onCancel={() => setDeleteRecordingTarget(null)}
        />
      </div>
    </div>
  );
};
