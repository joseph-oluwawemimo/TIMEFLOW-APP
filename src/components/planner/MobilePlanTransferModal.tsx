import { useState } from 'react';
import { EventModel } from '../../types';

interface MobilePlanTransferModalProps {
  event: EventModel;
  onClose: () => void;
  onSuccess?: () => void;
}

const LAST_LAPTOP_ADDR_KEY = 'timeflow_last_laptop_address';
const LAST_LAPTOP_CODE_KEY = 'timeflow_last_laptop_code';

export function MobilePlanTransferModal({ event, onClose, onSuccess }: MobilePlanTransferModalProps) {
  const [address, setAddress] = useState(() => localStorage.getItem(LAST_LAPTOP_ADDR_KEY) || '');
  const [code, setCode] = useState(() => localStorage.getItem(LAST_LAPTOP_CODE_KEY) || '');
  const [status, setStatus] = useState<'idle' | 'pairing' | 'sending' | 'waiting' | 'approved' | 'failed'>('idle');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const sendProposal = async () => {
    if (!address.trim()) { setError('Enter the laptop network address (e.g. http://192.168.1.50:5173).'); return; }
    if (!code.trim()) { setError('Enter the 6-digit pairing code shown on the laptop.'); return; }
    setError('');
    setStatus('pairing');
    setMessage('Connecting to laptop...');

    let cleanAddr = address.trim();
    if (!cleanAddr.startsWith('http://') && !cleanAddr.startsWith('https://')) {
      cleanAddr = `http://${cleanAddr}`;
    }
    // Remove trailing slashes and query
    cleanAddr = cleanAddr.split('?')[0].replace(/\/+$/, '');

    try {
      localStorage.setItem(LAST_LAPTOP_ADDR_KEY, cleanAddr);
      localStorage.setItem(LAST_LAPTOP_CODE_KEY, code.trim());

      // 1. Pair with laptop
      const pairRes = await fetch(`${cleanAddr}/__timeflow/remote/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim(), name: 'Manager Phone (Plan Transfer)', requestControl: true })
      });
      if (!pairRes.ok) {
        const errJson = await pairRes.json().catch(() => ({}));
        throw new Error(errJson.error || `Pairing failed with status ${pairRes.status}`);
      }
      const pairData = await pairRes.json();
      const token = pairData.token;

      // 2. Propose programme
      setStatus('sending');
      setMessage(`Sending “${event.name}” for laptop operator approval...`);

      const commandId = `plan-proposal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const cmdRes = await fetch(`${cleanAddr}/__timeflow/remote/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          id: commandId,
          action: 'CREATE_PROGRAMME',
          payload: { event }
        })
      });

      if (!cmdRes.ok) {
        const errJson = await cmdRes.json().catch(() => ({}));
        throw new Error(errJson.error || `Transfer request failed (HTTP ${cmdRes.status})`);
      }

      setStatus('waiting');
      setMessage(`Waiting for laptop operator to approve “${event.name}” in Phone Remote...`);

      // 3. Poll for approval decision
      const pollStart = Date.now();
      const pollInterval = window.setInterval(async () => {
        try {
          if (Date.now() - pollStart > 120000) {
            window.clearInterval(pollInterval);
            setStatus('failed');
            setError('Transfer timed out waiting for approval. Check the laptop Phone Remote panel.');
            return;
          }
          const res = await fetch(`${cleanAddr}/__timeflow/remote/result?id=${encodeURIComponent(commandId)}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.status === 'applied') {
              window.clearInterval(pollInterval);
              setStatus('approved');
              setMessage(data.message || `Laptop approved and saved “${event.name}”!`);
              onSuccess?.();
            } else if (data.status === 'failed') {
              window.clearInterval(pollInterval);
              setStatus('failed');
              setError(data.error || 'The laptop operator declined this programme proposal.');
            }
          }
        } catch (e) {
          // network blip during poll, keep trying
        }
      }, 1000);

    } catch (err) {
      setStatus('failed');
      setError((err as Error).message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md rounded-3xl border border-blue-500/30 bg-[#0d1627] p-6 text-white space-y-5 shadow-2xl">
        <header>
          <p className="text-xs font-bold uppercase tracking-widest text-blue-400">Local Wi-Fi / Hotspot Transfer</p>
          <h2 className="mt-1 text-2xl font-black">Send Programme to Laptop</h2>
          <p className="mt-1 text-xs text-slate-400">
            Transfer <strong>“{event.name}”</strong> over your local network for approval on the laptop. No internet required.
          </p>
        </header>

        {error && (
          <div role="alert" className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {message && status !== 'failed' && (
          <div role="status" className={`rounded-xl border p-3 text-sm ${status === 'approved' ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200' : 'border-blue-500/40 bg-blue-950/30 text-blue-200'}`}>
            {status === 'waiting' && <span className="inline-block animate-pulse mr-2">⏳</span>}
            {message}
          </div>
        )}

        {status !== 'approved' ? (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-300">
                Laptop Network Address
              </label>
              <input
                type="text"
                placeholder="http://192.168.1.50:5173"
                value={address}
                onChange={e => setAddress(e.target.value)}
                disabled={status === 'waiting' || status === 'sending'}
                className="tf-input mt-1 w-full"
              />
              <p className="mt-1 text-xs text-slate-400">
                Shown in TIMEFLOW &gt; Phone Remote on the projection laptop.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-300">
                Pairing Code
              </label>
              <input
                type="text"
                maxLength={6}
                placeholder="6-digit code"
                value={code}
                onChange={e => setCode(e.target.value)}
                disabled={status === 'waiting' || status === 'sending'}
                className="tf-input mt-1 w-full font-mono text-center text-xl tracking-widest"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                className="tf-button flex-1 !bg-blue-600 font-bold"
                onClick={sendProposal}
                disabled={status === 'waiting' || status === 'sending'}
              >
                {status === 'waiting' ? 'Waiting for Approval...' : 'Send to Laptop'}
              </button>
              <button
                type="button"
                className="tf-button !text-slate-300"
                onClick={onClose}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="pt-2">
            <button
              type="button"
              className="tf-button w-full !bg-emerald-600 font-bold"
              onClick={onClose}
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
