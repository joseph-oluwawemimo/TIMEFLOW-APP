import React, { useEffect, useState } from 'react';
import { SpeechEngine, VoicePlaybackStatus } from '../../services/speechEngine';

export const MicrosoftVoiceStatus: React.FC = () => {
  const [status, setStatus] = useState<VoicePlaybackStatus>({
    state: 'ready', voiceName: SpeechEngine.getSelectedVoiceName(), message: ''
  });
  useEffect(() => SpeechEngine.subscribe(setStatus), []);
  return (
    <div role="status" aria-live="polite" className={`rounded-xl border p-3 text-xs ${status.state === 'error'
      ? 'border-red-500/40 bg-red-500/10 text-red-200'
      : 'border-white/10 bg-black/20 text-slate-300'}`}>
      <div className="font-bold">Selected voice: {status.voiceName}</div>
      {status.message && <p className="mt-1 text-[11px]">{status.message}</p>}
    </div>
  );
};
