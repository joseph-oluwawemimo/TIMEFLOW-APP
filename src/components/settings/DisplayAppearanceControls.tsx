import { useEffect, useState } from 'react';
import { DisplayOutput, DisplayTypography } from '../../types';
import { StorageService } from '../../services/storage';
import { defaultTypography, normalizeAppearance } from '../../services/displayAppearance';

export function DisplayAppearanceControls() {
  const [profiles, setProfiles] = useState(() => normalizeAppearance(StorageService.getSettings().displayAppearance));
  const [output, setOutput] = useState<DisplayOutput>('stage');
  const [error, setError] = useState('');
  useEffect(() => {
    const refresh = () => setProfiles(normalizeAppearance(StorageService.getSettings().displayAppearance));
    window.addEventListener('timeflow-settings-changed', refresh);
    return () => window.removeEventListener('timeflow-settings-changed', refresh);
  }, []);
  const update = (delta: Partial<DisplayTypography>) => {
    try {
      const latest = StorageService.getSettings();
      const all = normalizeAppearance(latest.displayAppearance);
      const next = { ...all, [output]: { ...all[output], ...delta } };
      StorageService.saveSettings({ ...latest, displayAppearance: next });
      setProfiles(next); setError('');
    } catch (e) { setError((e as Error).message); }
  };
  return <section className="rounded-2xl border border-blue-500/30 bg-[#0d172b] p-4 space-y-4" aria-label="Live display appearance">
    <div><h3 className="font-bold text-white">Live display appearance</h3><p className="text-xs text-slate-400 mt-1">Applies immediately—even while paused. Saved independently for each output.</p></div>
    <label className="block text-sm">Output
      <select aria-label="Appearance output" value={output} onChange={e => setOutput(e.target.value as DisplayOutput)} className="tf-input mt-1">
        <option value="stage">Presentation / projector</option><option value="obsFull">OBS full screen</option><option value="obsLower">OBS lower third</option><option value="obsTimer">OBS timer only</option>
      </select>
    </label>
    {([{ key: 'timerScale', label: 'Timer size' }, { key: 'titleScale', label: 'Activity title size' }, { key: 'eventTitleScale', label: 'Event title size' }] as const).map(({ key, label }) => <label key={key} className="block text-xs text-slate-300">
      <span className="flex justify-between">{label}<strong>{Math.round(profiles[output][key] * 100)}%</strong></span>
      <input aria-label={label} type="range" min="0.5" max="2" step="0.05" value={profiles[output][key]} onChange={e => update({ [key]: Number(e.target.value) })} className="w-full mt-2 accent-blue-500" />
    </label>)}
    <label className="block text-xs">Timer boldness<select aria-label="Timer boldness" value={profiles[output].timerWeight} onChange={e => update({ timerWeight: Number(e.target.value) })} className="tf-input mt-1">
      {[400, 500, 600, 700, 800, 900].map(n => <option key={n} value={n}>{n === 400 ? 'Regular' : n === 700 ? 'Bold' : n === 900 ? 'Heavy' : String(n)}</option>)}
    </select></label>
    <button className="tf-button" onClick={() => update(defaultTypography)}>Reset this output</button>
    <a className="ml-3 text-xs text-blue-300 underline" target="_blank" rel="noreferrer" href={output === 'stage' ? '/?display=1' : `/?obs=${output === 'obsFull' ? 'fullscreen' : output === 'obsLower' ? 'lower-third' : 'timer'}`}>Open actual output preview</a>
    {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
  </section>;
}
