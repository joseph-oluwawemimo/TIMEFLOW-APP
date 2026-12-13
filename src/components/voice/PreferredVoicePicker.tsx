import React, { useEffect, useState } from 'react';
import { SpeechEngine } from '../../services/speechEngine';

export const PreferredVoicePicker: React.FC<{ value?: string; onChange: (value: string) => void }> = ({ value, onChange }) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => SpeechEngine.subscribe(() => {
    setVoices([...SpeechEngine.getAvailableVoices()].filter(voice => voice.lang.toLowerCase().startsWith('en')).sort((a, b) => Number(b.name.includes('Natural')) - Number(a.name.includes('Natural'))));
  }), []);
  return (
    <label className="block text-xs font-bold text-slate-300">Laptop voice
      <select aria-label="Laptop voice" value={value || ''} onChange={event => { SpeechEngine.setPreferredVoice(event.target.value); onChange(event.target.value); }} className="mt-2 w-full rounded-xl border border-white/10 bg-[#060A14] p-3 text-sm text-white">
        <option value="">Automatic - prefer a natural Microsoft voice</option>
        {voices.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
      </select>
      <span className="mt-2 block text-[11px] font-normal text-slate-400">Only voices this browser actually provides are listed. Announcements occur at time-up; the next name is spoken when the programme advances.</span>
    </label>
  );
};
