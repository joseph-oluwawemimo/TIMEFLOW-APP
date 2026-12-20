import { useEffect, useState } from 'react';
import { Wifi, Copy, Laptop, Zap, ShieldCheck } from 'lucide-react';
import { brandIcon } from '../../assets/branding';
import { RemoteServer } from '../../services/remoteServerService';
import { EventModel, ProgrammeItem } from '../../types';
import { formatSeconds } from '../../utils/timeFormatters';

function proposalItems(items: ProgrammeItem[], depth = 0): { item: ProgrammeItem; depth: number }[] {
  return items.flatMap(item => [{ item, depth }, ...proposalItems(item.children || [], depth + 1)]);
}

interface PhoneInfo {
  enabled: boolean; code: string; codeExpiresAt: number; addresses: string[]; hostOnline: boolean;
  clients: { id: string; name: string; role: string; pending: boolean; lastSeen: number }[];
  proposals: { id: string; clientName: string; event: EventModel; createdAt: number }[];
  proposalResults: { id: string; clientName: string; programmeName: string; status: 'applied' | 'failed'; decision?: 'approved' | 'rejected'; message?: string; error?: string }[];
  handoffs?: { id: string; clientName: string; session: any; createdAt: number }[];
  handoffResults?: { id: string; clientName: string; sessionName: string; status: 'applied' | 'failed'; decision?: 'approved' | 'rejected'; message?: string; error?: string }[];
}
export function PhoneHostPanel() {
  const [info, setInfo] = useState<PhoneInfo | null>(null); const [address, setAddress] = useState('');
  const [qr, setQr] = useState(''); const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true, inFlight = false;
    const refresh = async () => { if (inFlight) return; inFlight = true; try {
      const next = await RemoteServer.hostRequest('info'); if (active) { setInfo(next); setError(previous => previous.startsWith('Phone host connection:') ? '' : previous); }
    } catch (e) { if (active) setError(`Phone host connection: ${(e as Error).message}`); } finally { inFlight = false; } };
    void refresh(); const interval = window.setInterval(() => void refresh(), 1000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);
  const selected = address || info?.addresses[0] || '';
  const link = selected && info?.code ? `${selected}#code=${info.code}` : '';
  useEffect(() => { let active = true; setQr(''); if (link) void import('qrcode').then(qrCode => qrCode.toDataURL(link, { width: 260, margin: 3, errorCorrectionLevel: 'M' })).then(value => { if (active) setQr(value); }).catch(e => { if (active) setError(`QR generation failed: ${e.message}. Use the link and code.`); }); return () => { active = false; }; }, [link]);
  const request = async (route: string, body: unknown) => {
    setBusy(true); try { await RemoteServer.hostRequest(route, body); setInfo(await RemoteServer.hostRequest('info')); setError(''); if (route === 'proposal') setMessage((body as { action: string }).action === 'approve' ? 'Approval received. Waiting for the laptop save result below.' : 'Proposal declined. The phone will receive the decision.'); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return <div className="max-w-5xl mx-auto p-5 space-y-6">
    <header><p className="text-xs text-blue-300 uppercase tracking-widest">Laptop pairing centre</p><h1 className="text-3xl font-black mt-1">Phone Remote</h1><p className="text-sm text-slate-400 mt-2">Viewers monitor, controllers operate the timer, and programme managers can also edit the order and saved drafts. Approve manager access only for trusted organisers.</p></header>
    {error && <p role="alert" className="p-3 rounded-xl border border-red-400/30 text-red-300 text-sm">{error}</p>}
    <section className="rounded-3xl bg-[#090F1D] border border-[#1E2E4A] overflow-hidden shadow-2xl">
      {/* Sleek Xender-style Dark Header */}
      <div className="bg-gradient-to-r from-[#0C1D3D] to-[#112A58] border-b border-blue-500/20 px-6 py-4 flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600/25 border border-blue-400/40 flex items-center justify-center text-blue-300">
            <Laptop className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-black text-base text-white">
              {info?.enabled ? 'Connect Your Phone (Host Ready)' : 'Phone Connect & Live Sync'}
            </h2>
            <p className="text-xs text-blue-200/80">
              Scan from your phone browser or connect from the TIMEFLOW Mobile app over local Wi-Fi / hotspot.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="tf-button !bg-blue-600 hover:!bg-blue-500 text-white font-black" disabled={busy || !info} onClick={() => void request('config', { enabled: true })}>
            {info?.enabled ? 'New pairing code' : 'Enable phone access'}
          </button>
          {info?.enabled && (
            <button className="tf-button !bg-red-950 hover:!bg-red-900 border-red-500/40" disabled={busy} onClick={() => void request('config', { enabled: false })}>
              Disable & revoke all
            </button>
          )}
        </div>
      </div>

      {info?.enabled ? (
        <div className="p-6 grid lg:grid-cols-[340px_1fr] gap-8 items-center">
          {/* LEFT: XENDER-STYLE FLOATING WHITE QR CARD OVER CONCENTRIC HALO */}
          <div className="relative flex items-center justify-center py-4">
            <div className="absolute w-72 h-72 rounded-full bg-blue-500/10 border border-blue-400/15" />
            <div className="relative z-10 w-64 rounded-3xl bg-white p-5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] text-center space-y-3">
              {qr ? (
                <img alt="Phone pairing QR code" src={qr} width={220} height={220} className="mx-auto rounded-xl" />
              ) : (
                <div className="py-12 px-4 bg-slate-100 rounded-xl text-xs font-semibold text-slate-600">
                  {info.code ? 'Select a laptop network address to generate QR code.' : 'Pairing PIN expired. Click New pairing code.'}
                </div>
              )}
              <div className="inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                <img src={brandIcon} alt="TIMEFLOW" className="w-4 h-4 object-contain" />
                <span className="text-xs font-black tracking-tight">
                  TIMEFLOW-HOST_{info.code || '----'}
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT: QUICK CONNECTION DETAILS & COPY */}
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-blue-300">
                Quick 6-Digit Connection PIN
              </p>
              <div className="mt-1 text-4xl sm:text-5xl font-mono tracking-[0.22em] font-black text-white">
                {info.code || 'Expired'}
              </div>
              <p className="text-xs text-slate-400 mt-1">Valid for 15 minutes · Works completely without internet</p>
            </div>

            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
              Laptop network address
              <select aria-label="Laptop network address" className="tf-input mt-1.5 font-mono text-xs" value={selected} onChange={e => setAddress(e.target.value)}>
                {info.addresses.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>

            {!info.addresses.length && (
              <p className="text-amber-300 text-sm rounded-xl border border-amber-500/30 bg-amber-950/30 p-3">
                No LAN IPv4 address found. Connect both laptop and phone to the same Wi-Fi or turn on laptop hotspot.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {link && (
                <button
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-xs font-black text-white shadow"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      setMessage('Connection link copied! Paste into TIMEFLOW Mobile Connect or phone browser.');
                    } catch (e) {
                      setError(`Copy failed: ${(e as Error).message}. Select the link manually.`);
                    }
                  }}
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Phone Link</span>
                </button>
              )}
              <code className="text-[11px] text-blue-200/90 break-all bg-[#060A14] border border-[#1E2E4A] px-3 py-2 rounded-xl flex-1 min-w-[200px]">
                {link || selected || 'Waiting for LAN address...'}
              </code>
            </div>

            <p className="text-xs text-amber-200/90 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Keep TIMEFLOW open on the laptop. You can project Stage Display while operating everything from your phone.</span>
            </p>
          </div>
        </div>
      ) : (
        <div className="p-6 text-sm text-slate-400 flex flex-wrap items-center justify-between gap-4">
          <span>Click <strong className="text-white">Enable phone access</strong> to open the QR code and radar PIN for local phone connection & remote mirroring.</span>
        </div>
      )}

      {/* Sleek Bottom High-Speed LAN Mode Strip */}
      <div className="border-t border-white/10 bg-[#060B16] px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex items-center gap-2 font-bold text-emerald-300">
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>High-Speed Local Network Mode</span>
        </div>
        <div className="inline-flex items-center gap-2 text-slate-400">
          <Wifi className="w-3.5 h-3.5 text-blue-400" />
          <span>{info?.clients?.length || 0} paired phone{(info?.clients?.length || 0) === 1 ? '' : 's'}</span>
        </div>
      </div>

      {message && <p role="status" className="m-4 rounded-xl bg-emerald-950/50 border border-emerald-500/40 p-3 text-emerald-300 text-sm">{message}</p>}
    </section>
    <section className="rounded-3xl border border-blue-500/30 bg-blue-950/10 p-5 space-y-4">
      <div><h2 className="text-xl font-bold">New programme proposals</h2><p className="text-sm text-slate-400 mt-1">Review an order sent from a programme-manager phone. Approval saves it on this laptop; you can then start it from the Events page.</p></div>
      {!info?.proposals?.length && <p className="text-sm text-slate-400">No phone programmes are waiting for approval.</p>}
      {info?.proposals?.map(proposal => <article key={proposal.id} className="rounded-2xl border border-blue-500/30 bg-[#0b1629] p-4 space-y-3">
        <div><p className="text-xs uppercase tracking-widest text-blue-300">From {proposal.clientName}</p><h3 className="text-lg font-bold">{proposal.event.name}</h3><p className="text-xs text-slate-400">{proposal.event.date} · {proposal.event.items.length} top-level activities · {proposal.event.runMode || 'continuous'} mode</p></div>
        <details className="rounded-xl border border-slate-700 p-3" open><summary className="cursor-pointer text-sm font-semibold">Review order and timing</summary><ol className="mt-3 space-y-2">{proposalItems(proposal.event.items).map(({ item, depth }) => <li key={item.id} className="flex justify-between gap-3 text-sm" style={{ paddingLeft: depth * 14 }}><span>{item.name}{item.personInCharge && <small className="block text-slate-400">{item.personInCharge}</small>}</span><span className="font-mono whitespace-nowrap">{formatSeconds(item.plannedDuration)}</span></li>)}</ol></details>
        <div className="flex flex-wrap gap-2"><button className="tf-button !bg-blue-600" disabled={busy} onClick={() => void request('proposal', { id: proposal.id, action: 'approve' })}>Approve & save</button><button className="tf-button !text-red-300" disabled={busy} onClick={() => void request('proposal', { id: proposal.id, action: 'reject' })}>Decline</button></div>
      </article>)}
      {!!info?.proposalResults?.length && <div className="space-y-2 border-t border-slate-700 pt-4"><h3 className="text-sm font-bold">Recent decisions and save results</h3>{info.proposalResults.map(result => <p key={result.id} role="status" className={`rounded-xl border p-3 text-sm ${result.status === 'applied' ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200' : result.decision === 'rejected' ? 'border-slate-600 bg-slate-900 text-slate-300' : 'border-red-500/40 bg-red-950/20 text-red-200'}`}><strong>{result.programmeName}</strong> · {result.status === 'applied' ? 'Saved on laptop' : result.decision === 'rejected' ? 'Declined' : 'Save failed'}<span className="block text-xs mt-1">{result.message || result.error || `Submitted by ${result.clientName}`}</span></p>)}</div>}
    </section>
    <section className="rounded-3xl border border-amber-500/40 bg-amber-950/15 p-5 space-y-4">
      <div><h2 className="text-xl font-bold text-amber-300">Live event handoff requests</h2><p className="text-sm text-slate-400 mt-1">When an organiser started the event on their phone before the laptop arrived, they can hand off the running event here. Accepting immediately transfers authority to this laptop without resetting the timer.</p></div>
      {!info?.handoffs?.length && <p className="text-sm text-slate-400">No phone is currently requesting live event handoff.</p>}
      {info?.handoffs?.map(handoff => {
        const session = handoff.session;
        const currentItem = session?.items?.[session?.activeItemIndex];
        const remaining = currentItem ? Math.max(0, currentItem.plannedDuration - (session?.itemElapsedSeconds || 0)) : 0;
        return <article key={handoff.id} className="rounded-2xl border border-amber-500/40 bg-[#0b1629] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-widest text-amber-400">Live running session from {handoff.clientName}</p>
              <h3 className="text-xl font-black text-white">{session?.eventName || 'Untitled live event'}</h3>
              <p className="text-xs text-slate-300 mt-1">Current activity: <strong>{currentItem?.name || 'Active'}</strong> · {formatSeconds(remaining)} remaining · {session?.runMode || 'continuous'} mode</p>
            </div>
            <div className="flex gap-2">
              <button className="tf-button !bg-amber-600 font-bold" disabled={busy} onClick={() => void request('handoff', { id: handoff.id, action: 'approve' })}>Accept & become host</button>
              <button className="tf-button !text-red-300" disabled={busy} onClick={() => void request('handoff', { id: handoff.id, action: 'reject' })}>Decline</button>
            </div>
          </div>
        </article>;
      })}
      {!!info?.handoffResults?.length && <div className="space-y-2 border-t border-slate-700 pt-4"><h3 className="text-sm font-bold">Recent handoff decisions</h3>{info.handoffResults.map(result => <p key={result.id} role="status" className={`rounded-xl border p-3 text-sm ${result.status === 'applied' ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200' : 'border-red-500/40 bg-red-950/20 text-red-200'}`}><strong>{result.sessionName}</strong> · {result.status === 'applied' ? 'Laptop accepted host authority' : 'Declined'}<span className="block text-xs mt-1">{result.message || result.error || `From ${result.clientName}`}</span></p>)}</div>}
    </section>
    <section className="rounded-3xl border border-slate-700 p-5 space-y-4"><h2 className="font-bold">Paired phones & control requests</h2>
      {!info?.clients.length && <p className="text-sm text-slate-400">No phones paired. Scan the QR code or open the link and enter the code.</p>}
      {info?.clients.map(phone => <div key={phone.id} className="rounded-2xl border border-slate-700 p-4 flex flex-wrap items-center justify-between gap-3">
        <div><strong>{phone.name}</strong><p className="text-xs text-slate-400 mt-1">{phone.pending ? 'Requesting control · currently view only' : phone.role === 'manager' ? 'Approved programme manager' : phone.role === 'controller' ? 'Approved controller' : phone.role === 'display' ? 'Production display node' : 'View only'} · {Date.now() - phone.lastSeen < 5000 ? 'Online' : 'Not recently connected'}</p></div>
        <div className="flex flex-wrap gap-2">{phone.role !== 'controller' && <button className="tf-button !bg-blue-600" disabled={busy} onClick={() => void request('client', { id: phone.id, action: 'approve' })}>Approve control</button>}{phone.role !== 'manager' && <button className="tf-button !bg-violet-700" disabled={busy} onClick={() => void request('client', { id: phone.id, action: 'manager' })}>Programme manager</button>}{phone.role !== 'display' && <button className="tf-button !bg-emerald-800" disabled={busy} onClick={() => void request('client', { id: phone.id, action: 'display' })}>Display node</button>}{(phone.role !== 'viewer' || phone.pending) && <button className="tf-button" disabled={busy} onClick={() => void request('client', { id: phone.id, action: 'view' })}>View only</button>}<button className="tf-button !text-red-300" disabled={busy} onClick={() => void request('client', { id: phone.id, action: 'revoke' })}>Revoke access</button></div>
      </div>)}
    </section>
  </div>;
}
