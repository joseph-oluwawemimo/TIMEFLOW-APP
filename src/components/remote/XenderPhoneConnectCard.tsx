import React, { useState } from 'react';
import { Wifi, ArrowLeft, QrCode, Radio, Zap } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { brandIcon } from '../../assets/branding';
import { getRemoteHostBaseUrl, remoteRequest, setRemoteHostBaseUrl } from '../../services/remoteApi';

interface XenderPhoneConnectCardProps {
  initialCode?: string;
  onPaired: (token: string, laptopBaseUrl: string) => void;
  onBack?: () => void;
}

const LAST_NAME_KEY = 'timeflow_phone_client_name';

export const XenderPhoneConnectCard: React.FC<XenderPhoneConnectCardProps> = ({
  initialCode = '',
  onPaired,
  onBack
}) => {
  const needsHostAddr = typeof window !== 'undefined' && (Capacitor.isNativePlatform() || ['localhost', '127.0.0.1'].includes(window.location.hostname));
  const [hostAddr, setHostAddr] = useState(() => getRemoteHostBaseUrl() || '');
  const [name, setName] = useState(() => localStorage.getItem(LAST_NAME_KEY) || 'Director Phone');
  const [code, setCode] = useState(initialCode);
  const [requestControl, setRequestControl] = useState(true);
  const [pairing, setPairing] = useState(false);
  const [error, setError] = useState('');

  const handleLinkPasteOrEdit = (val: string) => {
    const trimmed = val.trim();
    // Support full pasted link e.g. http://192.168.0.107:5173/?remote=1#code=123456
    const hashCodeMatch = /#code=(\d{6})/i.exec(trimmed);
    if (hashCodeMatch) {
      setCode(hashCodeMatch[1]);
    }
    const baseMatch = /^(https?:\/\/[^/?#]+)/i.exec(trimmed);
    if (baseMatch) {
      setHostAddr(baseMatch[1]);
    } else {
      setHostAddr(val);
    }
  };

  const handleConnect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    const cleanCode = code.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Enter the 6-digit pairing PIN from your laptop TIMEFLOW screen.');
      return;
    }
    if (needsHostAddr && !hostAddr.trim()) {
      setError('Enter the laptop Wi-Fi / Hotspot address (for example: http://192.168.0.105:5173) or paste the phone link.');
      return;
    }
    setPairing(true);
    try {
      const cleanName = name.trim() || 'Phone Controller';
      localStorage.setItem(LAST_NAME_KEY, cleanName);
      let base = '';
      if (hostAddr.trim()) {
        const cleanAddr = hostAddr.trim().split('?')[0].split('#')[0].replace(/\/+$/, '');
        base = /^https?:\/\//i.test(cleanAddr) ? cleanAddr : `http://${cleanAddr}`;
        setRemoteHostBaseUrl(base);
      }
      const res = await remoteRequest<{ token: string }>(
        '/pair',
        undefined,
        { code: cleanCode, name: cleanName, requestControl },
        base
      );
      onPaired(res.token, base);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPairing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060A14] text-white flex flex-col justify-between select-none">
      {/* Sleek Xender-style Top Header Bar */}
      <header className="bg-gradient-to-r from-[#0B1C3A] to-[#0E2752] border-b border-blue-500/20 px-4 py-3.5 flex items-center justify-between shadow-lg">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-white transition-colors"
              aria-label="Back to standalone app"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <h1 className="text-base font-black tracking-tight text-white leading-none">Connect</h1>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-300 mt-1">
              TIMEFLOW Local Radar
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-3 py-1 text-[10px] font-black text-emerald-300 uppercase">
          <Wifi className="w-3 h-3" />
          <span>Offline LAN</span>
        </div>
      </header>

      {/* Center Radar Discovery Canvas + Sleek Pairing Inputs */}
      <main className="flex-1 flex flex-col items-center justify-center p-5 space-y-6">
        {/* Xender-Style Concentric Radar Rings */}
        <div className="relative flex items-center justify-center w-56 h-56 my-2">
          <div className="absolute inset-0 rounded-full bg-blue-500/[0.06] border border-blue-400/10 animate-ping" style={{ animationDuration: '3.2s' }} />
          <div className="absolute inset-4 rounded-full bg-blue-500/[0.10] border border-blue-400/15" />
          <div className="absolute inset-10 rounded-full bg-blue-500/[0.16] border border-blue-400/25" />
          <div className="relative z-10 w-24 h-24 rounded-full bg-gradient-to-br from-[#0F244A] to-[#09152E] border-2 border-blue-400/60 shadow-[0_0_35px_rgba(37,99,235,0.45)] flex flex-col items-center justify-center">
            <img src={brandIcon} alt="TIMEFLOW" className="w-11 h-11 object-contain" />
            <span className="text-[9px] font-black tracking-widest text-blue-200 mt-0.5">READY</span>
          </div>

          {/* Saved Host Quick Tap Node on Radar Ring */}
          {hostAddr && (
            <button
              type="button"
              onClick={() => void handleConnect()}
              className="absolute -top-2 right-2 z-20 inline-flex items-center gap-1.5 rounded-full bg-[#10254A] border border-emerald-400/50 px-3 py-1.5 text-[10px] font-black text-emerald-200 shadow-lg hover:bg-emerald-950/80 transition-all"
              title="Tap to connect to saved laptop"
            >
              <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
              <span>{hostAddr.replace(/^https?:\/\//i, '')}</span>
            </button>
          )}
        </div>

        {/* Sleek Glassmorphic Form */}
        <form onSubmit={handleConnect} className="w-full max-w-sm rounded-3xl border border-[#1E2E4A] bg-[#0B1326]/90 p-5 space-y-3.5 shadow-2xl">
          {needsHostAddr && (
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-blue-300 mb-1">
                Laptop Address or Pasted QR Link
              </label>
              <div className="relative">
                <input
                  type="text"
                  aria-label="Laptop address or QR link"
                  value={hostAddr}
                  onChange={e => handleLinkPasteOrEdit(e.target.value)}
                  placeholder="192.168.0.105:5173 or paste link"
                  className="w-full rounded-xl border border-[#1E2E4A] bg-[#060A14] pl-3.5 pr-9 py-2.5 text-xs font-mono text-white focus:border-blue-500 focus:outline-none"
                />
                <QrCode className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-[1fr_115px] gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Your Device Name
              </label>
              <input
                aria-label="Phone name"
                type="text"
                maxLength={60}
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Pastor Daniel"
                className="w-full rounded-xl border border-[#1E2E4A] bg-[#060A14] px-3 py-2.5 text-xs font-bold text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                6-Digit PIN
              </label>
              <input
                aria-label="Pairing code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="587612"
                className="w-full rounded-xl border border-[#1E2E4A] bg-[#060A14] px-2.5 py-2.5 text-center font-mono text-sm font-black tracking-[0.18em] text-amber-300 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 pt-0.5">
            <input
              type="checkbox"
              checked={requestControl}
              onChange={e => setRequestControl(e.target.checked)}
              className="accent-blue-500"
            />
            <span>Full remote timer & programme control (with laptop mirror)</span>
          </label>

          <button
            type="submit"
            disabled={pairing || !name.trim() || code.replace(/\D/g, '').length !== 6}
            className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-45 py-3 text-sm font-black uppercase tracking-wider text-white shadow-[0_0_25px_rgba(37,99,235,0.4)] transition-all"
          >
            {pairing ? 'Connecting…' : 'Connect to Laptop'}
          </button>

          {error && <p role="alert" className="rounded-xl border border-red-500/40 bg-red-950/50 p-2.5 text-xs font-semibold text-red-200">{error}</p>}
        </form>
      </main>

      {/* Bottom High-Speed LAN Strip (Matching Xender bottom bar) */}
      <footer className="border-t border-white/10 bg-[#080E1C] px-5 py-3 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2 font-bold text-emerald-300">
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>High-Speed Local Wi-Fi / Hotspot Mode</span>
        </div>
        <span className="font-mono text-[10px] text-slate-500">NO INTERNET NEEDED</span>
      </footer>
    </div>
  );
};
