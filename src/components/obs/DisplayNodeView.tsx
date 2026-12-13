import { useState, useEffect, useRef } from 'react';
import { DisplaySyncMessage } from '../../types';
import { DisplaySync } from '../../services/displaySync';
import { reliablePulse } from '../../utils/reliablePulse';
import { deriveTimerDisplayPhase } from '../../utils/timerPhase';
import { CrazeTimerDisplay } from '../common/CrazeTimerDisplay';

const LAST_HOST_ADDR_KEY = 'timeflow_display_node_host_addr';
const LAST_HOST_CODE_KEY = 'timeflow_display_node_host_code';
const DISPLAY_TOKEN_KEY = 'timeflow_display_node_token';

export function DisplayNodeView() {
  const [hostAddr, setHostAddr] = useState(() => localStorage.getItem(LAST_HOST_ADDR_KEY) || '');
  const [code, setCode] = useState(() => localStorage.getItem(LAST_HOST_CODE_KEY) || '');
  const [token, setToken] = useState(() => sessionStorage.getItem(DISPLAY_TOKEN_KEY) || '');
  const [connected, setConnected] = useState(false);
  const [latestState, setLatestState] = useState<DisplaySyncMessage | null>(null);
  const [lastReceivedAt, setLastReceivedAt] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const activePollRef = useRef(false);

  useEffect(() => {
    const interval = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, []);

  // Sync polling loop
  useEffect(() => {
    if (!token || !hostAddr) return;
    let active = true;

    const poll = async () => {
      if (activePollRef.current) return;
      activePollRef.current = true;
      try {
        const cleanHost = hostAddr.replace(/\/+$/, '');
        const res = await fetch(`${cleanHost}/__timeflow/remote/state`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) {
          if (res.status === 401) {
            sessionStorage.removeItem(DISPLAY_TOKEN_KEY);
            setToken('');
            throw new Error('Host pairing expired or was revoked. Re-enter pairing code.');
          }
          throw new Error(`Host responded with HTTP ${res.status}`);
        }
        const data = await res.json();
        if (active) {
          if (data.state) {
            setLatestState(data.state);
            setLastReceivedAt(Date.now());
            setConnected(Boolean(data.hostOnline && data.stateFresh));
            // Broadcast locally so this laptop's OBS browser sources update!
            DisplaySync.broadcast(data.state);
          } else {
            setConnected(Boolean(data.hostOnline));
          }
          setError('');
        }
      } catch (err) {
        if (active) {
          setConnected(false);
          setError((err as Error).message);
          // Broadcast stale indicator to local OBS
          if (latestState) {
            DisplaySync.broadcast({
              ...latestState,
              timerStatus: 'HOLD',
              clockAdjustmentWarning: 'Host Laptop Disconnected · Output Frozen',
              broadcastTimestamp: Date.now()
            });
          }
        }
      } finally {
        activePollRef.current = false;
      }
    };

    void poll();
    const stop = reliablePulse(() => void poll(), 250, 'display node receiver');
    return () => {
      active = false;
      stop();
    };
  }, [token, hostAddr, latestState]);

  const pairWithHost = async () => {
    if (!hostAddr.trim()) { setError('Enter the host laptop network address.'); return; }
    if (!code.trim()) { setError('Enter the 6-digit pairing code shown on the host laptop.'); return; }
    setError('');
    setConnecting(true);

    let cleanAddr = hostAddr.trim();
    if (!cleanAddr.startsWith('http://') && !cleanAddr.startsWith('https://')) {
      cleanAddr = `http://${cleanAddr}`;
    }
    cleanAddr = cleanAddr.split('?')[0].replace(/\/+$/, '');

    try {
      localStorage.setItem(LAST_HOST_ADDR_KEY, cleanAddr);
      localStorage.setItem(LAST_HOST_CODE_KEY, code.trim());

      const res = await fetch(`${cleanAddr}/__timeflow/remote/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim(),
          name: 'Production Laptop (OBS Node)',
          requestDisplay: true
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Pairing failed with status ${res.status}`);
      }

      const data = await res.json();
      sessionStorage.setItem(DISPLAY_TOKEN_KEY, data.token);
      setToken(data.token);
      setHostAddr(cleanAddr);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setConnecting(false);
    }
  };

  const isStale = connected && clock - lastReceivedAt > 3500;

  return (
    <main className="min-h-screen bg-[#070e1c] text-white p-6 max-w-4xl mx-auto space-y-6">
      <header className="rounded-3xl border border-emerald-500/30 bg-[#0d1a2d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">Production Node</p>
            <h1 className="text-3xl font-black mt-1">Multi-Laptop Display Receiver</h1>
            <p className="mt-2 text-sm text-slate-300">
              Synchronize this laptop with the primary TIMEFLOW host. This laptop’s local OBS Browser Sources will receive the live countdown directly.
            </p>
          </div>
          {token && (
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${connected && !isStale ? 'bg-emerald-950/80 border border-emerald-500/40 text-emerald-300' : 'bg-red-950/80 border border-red-500/40 text-red-300 animate-pulse'}`}>
                {connected && !isStale ? '● Synced to Host' : '⚠ Disconnected / Stale'}
              </span>
              <button
                onClick={() => {
                  sessionStorage.removeItem(DISPLAY_TOKEN_KEY);
                  setToken('');
                  setConnected(false);
                }}
                className="tf-button !text-xs !bg-slate-800"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-2xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200">
          <strong>Sync Error:</strong> {error}
        </div>
      )}

      {!token ? (
        <section className="rounded-3xl border border-slate-700 bg-[#0d1627] p-6 space-y-4 max-w-md mx-auto">
          <h2 className="text-xl font-bold">Connect to Host Laptop</h2>
          <p className="text-xs text-slate-400">
            Enter the host laptop’s network address and current 6-digit pairing code from Phone Remote.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-300">Host Network Address</label>
            <input
              type="text"
              placeholder="http://192.168.1.50:5173"
              value={hostAddr}
              onChange={e => setHostAddr(e.target.value)}
              className="tf-input mt-1 w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">Pairing Code</label>
            <input
              type="text"
              maxLength={6}
              placeholder="6-digit code"
              value={code}
              onChange={e => setCode(e.target.value)}
              className="tf-input mt-1 w-full font-mono text-center text-xl tracking-widest"
            />
          </div>

          <button
            onClick={pairWithHost}
            disabled={connecting}
            className="tf-button w-full !bg-emerald-600 font-bold !py-3"
          >
            {connecting ? 'Connecting...' : 'Connect as Display Node'}
          </button>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Live Monitor Preview */}
          <section className="rounded-3xl border border-slate-800 bg-[#0a1220] p-6 text-center space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
              {latestState?.eventTitle || 'Waiting for active event on host...'}
            </p>
            <h2 className="text-3xl font-black text-white">
              {latestState?.currentSegmentName || 'Standby'}
            </h2>
            <div className="py-2 flex justify-center">
              {latestState ? (
                <CrazeTimerDisplay
                  derived={deriveTimerDisplayPhase({
                    timerStatus: isStale ? 'HOLD' : latestState.timerStatus,
                    runMode: latestState.runMode,
                    remainingSeconds: latestState.remainingSeconds,
                    graceRemainingSeconds: latestState.graceRemainingSeconds,
                    plannedDurationSeconds: latestState.plannedDurationSeconds,
                    overtimeSeconds: latestState.overtimeSeconds,
                    timeUpHoldElapsedSeconds: latestState.timeUpHoldElapsedSeconds,
                    timeUpHoldTargetSeconds: latestState.timeUpHoldTargetSeconds,
                    isPaused: isStale || latestState.isPaused,
                    eventConcluded: latestState.eventConcluded
                  })}
                  variant="node"
                />
              ) : (
                <span className="font-craze-timer text-6xl font-black text-emerald-400">--:--</span>
              )}
            </div>
            {isStale && (
              <div role="alert" className="inline-block rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-1 text-xs font-bold text-amber-200">
                ⚠ Host signal delayed. Timer frozen on display.
              </div>
            )}
          </section>

          {/* Local OBS Browser Source URLs */}
          <section className="rounded-3xl border border-slate-800 bg-[#0d1627] p-6 space-y-4">
            <h3 className="text-lg font-bold">This Laptop’s Local OBS URLs</h3>
            <p className="text-xs text-slate-300">
              Add these URLs as <strong>Browser Sources</strong> in OBS Studio on this laptop. They read from this laptop’s local relay and stay synchronized with the host laptop.
            </p>

            <div className="grid gap-3">
              {[
                { label: 'Timer Overlay (Transparent)', path: '/?obs=timer', w: 500, h: 220 },
                { label: 'Lower Third (Broadcast)', path: '/?obs=lower-third', w: 1920, h: 280 },
                { label: 'Full Screen OBS Monitor', path: '/?obs=fullscreen', w: 1920, h: 1080 },
                { label: 'Stage Presentation View', path: '/?display=1', w: 1920, h: 1080 },
              ].map(src => {
                const fullUrl = `${window.location.origin}${src.path}`;
                return (
                  <div key={src.path} className="rounded-2xl border border-slate-800 bg-[#08101d] p-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <strong className="text-sm text-slate-200">{src.label}</strong>
                      <code className="block text-xs text-blue-300 break-all select-all mt-0.5">{fullUrl}</code>
                      <span className="text-[11px] text-slate-500">Recommended OBS size: {src.w} × {src.h}</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => navigator.clipboard.writeText(fullUrl)}
                        className="tf-button !text-xs"
                      >
                        Copy URL
                      </button>
                      <a
                        href={src.path}
                        target="_blank"
                        rel="noreferrer"
                        className="tf-button !text-xs !bg-slate-800"
                      >
                        Preview
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

