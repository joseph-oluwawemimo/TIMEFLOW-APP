import { useEffect, useRef, useState } from 'react';
import { StorageService } from '../../services/storage';
import { LowerThirdPreset, ObsLowerThirdConfig } from '../../types';
import { DisplayAppearanceControls } from '../settings/DisplayAppearanceControls';

const presets: { id: LowerThirdPreset; name: string }[] = [
  { id: 'broadcast', name: 'Broadcast Banner' }, { id: 'modern', name: 'Modern Pill' },
  { id: 'church_service', name: 'Church Service' }, { id: 'minimal', name: 'Minimal Badge' }, { id: 'fullscreen', name: 'Stage Lower Bar' }
];

export function ObsStudioView() {
  const [config, setConfig] = useState(StorageService.getSettings().obsLowerThird!);
  const [output, setOutput] = useState('lower-third');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [width, setWidth] = useState(800);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const refresh = () => setConfig(StorageService.getSettings().obsLowerThird!);
    window.addEventListener('timeflow-settings-changed', refresh);
    const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
    if (frame.current) observer.observe(frame.current);
    return () => { observer.disconnect(); window.removeEventListener('timeflow-settings-changed', refresh); };
  }, []);
  const update = (delta: Partial<ObsLowerThirdConfig>) => {
    try {
      const latest = StorageService.getSettings();
      StorageService.saveSettings({ ...latest, obsLowerThird: { ...latest.obsLowerThird!, ...delta } }); setError('');
    } catch (e) { setError((e as Error).message); }
  };
  const url = `${window.location.origin}/${output === 'stage' ? '?display=1' : `?obs=${output}`}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMessage('Source URL copied. It stays the same when you change styles.'); }
    catch (e) { setError(`Copy failed. Select the displayed URL instead. ${(e as Error).message}`); }
  };
  return <div className="mx-auto max-w-[1600px] p-5 space-y-5">
    <header><p className="text-blue-300 text-xs uppercase tracking-widest">Production outputs</p><h1 className="text-3xl font-black mt-1">OBS Broadcast</h1><p className="text-sm text-slate-400 mt-2">Live settings, one stable source link, and the actual output—not an imitation preview.</p></header>
    <div className="grid xl:grid-cols-[minmax(0,1fr)_350px] gap-5">
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap gap-2">{[{ id: 'lower-third', name: 'Lower third' }, { id: 'fullscreen', name: 'OBS full screen' }, { id: 'timer', name: 'Timer only' }, { id: 'stage', name: 'Presentation' }].map(item => <button key={item.id} className={`tf-button ${output === item.id ? '!bg-blue-600' : ''}`} onClick={() => setOutput(item.id)}>{item.name}</button>)}</div>
        <div ref={frame} className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-700 bg-[#132139]" style={{ backgroundImage: 'repeating-conic-gradient(#182336 0% 25%,#0a1220 0% 50%)', backgroundSize: '30px 30px' }}>
          <iframe title="Actual output preview" src={url} className="absolute top-0 left-0 border-0" style={{ width: 1920, height: 1080, transformOrigin: 'top left', transform: `scale(${width / 1920})` }} />
        </div>
        <p className="text-xs text-slate-400">1920 × 1080 output. Standby is shown when no programme is active.</p>
        <div className="rounded-2xl border border-slate-700 p-4 space-y-3"><code className="block break-all text-blue-300">{url}</code><div className="flex gap-3"><button className="tf-button" onClick={() => void copy()}>Copy source URL</button><a className="tf-button" href={url} target="_blank" rel="noreferrer">Open output</a></div><p className="text-xs text-slate-400">In OBS: Browser Source → URL above → Width 1920, Height 1080. No refresh is needed for style changes.</p></div>
        {message && <p role="status" className="text-emerald-300 text-sm">{message}</p>}{error && <p role="alert" className="text-red-300">{error}</p>}
      </section>
      <aside className="space-y-5">
        <DisplayAppearanceControls />
        <section className="rounded-2xl border border-slate-700 p-4 space-y-4 bg-[#0b1527]">
          <h2 className="font-bold">Live lower-third style</h2>
          <div className="grid grid-cols-2 gap-2">{presets.map(p => <button key={p.id} className={`tf-button text-left ${config.preset === p.id ? '!bg-blue-600' : ''}`} onClick={() => update({ preset: p.id })}>{p.name}</button>)}</div>
          <label className="block text-xs">Position<select className="tf-input mt-1" value={config.position} onChange={e => update({ position: e.target.value as ObsLowerThirdConfig['position'] })}>{['bottom-left', 'bottom-center', 'bottom-right', 'top-left', 'top-right'].map(p => <option key={p}>{p}</option>)}</select></label>
          <label className="block text-xs">Width {config.widthPercent}%<input aria-label="Lower third width" className="w-full accent-blue-500" type="range" min="40" max="95" value={config.widthPercent} onChange={e => update({ widthPercent: Number(e.target.value) })} /></label>
          <label className="block text-xs">Background opacity {Math.round(config.bgOpacity * 100)}%<input aria-label="Background opacity" className="w-full accent-blue-500" type="range" min="0" max="1" step=".05" value={config.bgOpacity} onChange={e => update({ bgOpacity: Number(e.target.value) })} /></label>
          {([{ key: 'showEventTitle', name: 'Event title' }, { key: 'showCurrentSegment', name: 'Activity title' }, { key: 'showStatus', name: 'Status' }, { key: 'showUsedTime', name: 'Time used' }, { key: 'showBorder', name: 'Border' }] as const).map(({ key, name }) => <label key={key} className="flex justify-between text-sm">{name}<input type="checkbox" checked={config[key]} onChange={e => update({ [key]: e.target.checked })} /></label>)}
        </section>
      </aside>
    </div>
  </div>;
}
