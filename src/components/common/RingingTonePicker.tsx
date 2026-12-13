import React, { useEffect, useRef, useState } from 'react';
import { Plus, Play } from 'lucide-react';
import { BellTone, RingingTone } from '../../types';
import { RingingToneService } from '../../services/ringingToneService';
import { AudioEngine, RingingPlaybackStatus } from '../../services/audioEngine';

export const RingingTonePicker: React.FC<{ value?: BellTone; onChange: (value: BellTone) => void; label?: string; compact?: boolean }> = ({ value, onChange, label = 'Ringing tone', compact }) => {
  const [tones, setTones] = useState<RingingTone[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<RingingPlaybackStatus>({ state: 'ready', message: '' });
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try { setTones(RingingToneService.getTones()); } catch (error) { setError(String(error)); }
    return AudioEngine.subscribe(setStatus);
  }, []);
  const importTone = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('Choose an audio file up to 2 MB.');
      const duration = await AudioEngine.inspectAudio(await file.arrayBuffer());
      const tone = await RingingToneService.importFile(file, duration);
      setTones(RingingToneService.getTones()); onChange(tone.id);
    } catch (error) {
      console.error('TIMEFLOW ringing-tone import failed:', error);
      setError(error instanceof Error ? error.message : String(error));
    } finally { setBusy(false); if (fileInput.current) fileInput.current.value = ''; }
  };
  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <select
          aria-label={label}
          value={RingingToneService.normalizeId(value)}
          onChange={event => onChange(event.target.value as BellTone)}
          className="h-7 max-w-[140px] truncate rounded-lg border border-[#1C2B48] bg-[#0B1328] px-2 text-xs font-semibold text-slate-200 focus:border-blue-500 focus:outline-none"
        >
          {tones.map(tone => <option key={tone.id} value={tone.id}>{tone.name}</option>)}
        </select>

        {status.state === 'playing' ? (
          <button
            type="button"
            onClick={() => AudioEngine.stopAllRecordedAudio()}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/20 text-red-300 hover:bg-red-500/30 transition-colors"
            title="Stop Playing"
          >
            <span className="h-2.5 w-2.5 rounded-sm bg-red-400" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => AudioEngine.previewTone(value)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#1E2E4A] bg-[#111C31] text-amber-300 hover:bg-[#182642] hover:text-amber-200 transition-colors"
            title="Preview Ringing Tone"
          >
            <Play className="h-3 w-3 fill-current" />
          </button>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-blue-500/30 bg-blue-600/20 text-blue-300 hover:bg-blue-600/40 transition-colors disabled:opacity-50"
          title="Add Custom Ringing Tone (MP3, WAV, M4A)"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <input ref={fileInput} aria-label="Upload ringing tone" type="file" accept="audio/*,.mp3,.mpeg,.wav,.ogg,.m4a" className="hidden" onChange={event => void importTone(event.target.files?.[0])} />
        {error && <span className="text-[10px] text-red-400 max-w-[120px] truncate" title={error}>{error}</span>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label className="block text-xs font-bold text-slate-300">{label}
        <select aria-label={label} value={RingingToneService.normalizeId(value)} onChange={event => onChange(event.target.value as BellTone)} className="mt-2 w-full rounded-xl border border-[#1C2B48] bg-[#060A14] px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          {tones.map(tone => <option key={tone.id} value={tone.id}>{tone.name}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => AudioEngine.previewTone(value)} className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-white/5 transition-colors">
          <Play className="h-3.5 w-3.5" />
          Preview Bell
        </button>
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className="flex items-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500 transition-colors disabled:opacity-50">
          <Plus className="h-3.5 w-3.5" />
          {busy ? 'Importing…' : 'Add ringing tone'}
        </button>
        {status.state === 'playing' && (
          <button type="button" onClick={() => AudioEngine.stopAllRecordedAudio()} className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20">
            Stop audio
          </button>
        )}
        <input ref={fileInput} aria-label="Upload ringing tone" type="file" accept="audio/*,.mp3,.mpeg,.wav,.ogg,.m4a" className="hidden" onChange={event => void importTone(event.target.files?.[0])} />
      </div>
      <p className="text-[11px] text-slate-500">Your hand bell is the default. Add MP3, WAV, OGG or M4A clips up to 2 MB; saved on this device.</p>
      {(error || status.message) && <p role={error || status.state === 'error' ? 'alert' : 'status'} className={`text-xs ${error || status.state === 'error' ? 'text-red-300' : 'text-slate-400'}`}>{error || status.message}</p>}
    </div>
  );
};
