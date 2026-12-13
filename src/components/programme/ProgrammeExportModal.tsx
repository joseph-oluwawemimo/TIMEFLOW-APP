import React, { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { EventModel } from '../../types';
import { buildPersonalProgrammeMessage, buildProgrammeExportRows, programmeFileName } from '../../services/programmeExportData';
import { downloadProgramme, programmePdf, programmePng, renderProgrammePages } from '../../services/programmeExportRenderer';
import { normalizeClock } from '../../services/clockSchedule';

export const ProgrammeExportModal: React.FC<{ event: EventModel; onClose: () => void }> = ({ event, onClose }) => {
  const [startTime, setStartTime] = useState(() => { try { return event.startTime ? normalizeClock(event.startTime) : ''; } catch { return event.startTime || ''; } });
  const [pages, setPages] = useState<HTMLCanvasElement[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [messageIndex, setMessageIndex] = useState(0);
  const [messageStatus, setMessageStatus] = useState('');
  const preview = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeButton.current?.focus(); }, []);
  useEffect(() => {
    let canceled = false; setBusy(true); setError(''); setPageIndex(0);
    void renderProgrammePages(event, startTime).then(generated => { if (!canceled) setPages(generated); }).catch(error => {
      console.error('TIMEFLOW programme generation failed:', error);
      if (!canceled) { setPages([]); setError(error instanceof Error ? error.message : String(error)); }
    }).finally(() => { if (!canceled) setBusy(false); });
    return () => { canceled = true; };
  }, [event, startTime]);
  useEffect(() => {
    if (!preview.current || !pages[pageIndex]) return;
    const canvas = pages[pageIndex]; canvas.style.width = '100%'; canvas.style.height = 'auto';
    canvas.setAttribute('aria-label', `${event.name} order of programme, page ${pageIndex + 1}`);
    preview.current.replaceChildren(canvas);
  }, [pages, pageIndex, event.name]);
  const exportFile = async (format: 'pdf' | 'png') => {
    try {
      const name = programmeFileName(event.name);
      downloadProgramme(format === 'pdf' ? programmePdf(pages) : await programmePng(pages[pageIndex]),
        `${name}-programme${format === 'png' && pages.length > 1 ? `-page-${pageIndex + 1}` : ''}.${format}`);
    } catch (error) {
      console.error('TIMEFLOW programme download failed:', error);
      setError(error instanceof Error ? error.message : String(error));
    }
  };
  const rows = (() => { try { return buildProgrammeExportRows(event, startTime); } catch { return []; } })();
  const personalMessage = rows.length ? buildPersonalProgrammeMessage(event, rows, Math.min(messageIndex, rows.length - 1), Boolean(startTime.trim())) : '';
  const copyMessage = async () => {
    try {
      if (!personalMessage) throw new Error('Choose a programme activity before copying a message.');
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(personalMessage);
      else {
        const field = document.getElementById('timeflow-personal-message') as HTMLTextAreaElement | null;
        if (!field) throw new Error('Message field is unavailable.');
        field.select();
        if (!document.execCommand('copy')) throw new Error('Clipboard access was denied. Select the message and copy it manually.');
      }
      setMessageStatus('Personal message copied.');
    } catch (cause) { console.error('TIMEFLOW message copy failed:', cause); setMessageStatus(cause instanceof Error ? cause.message : String(cause)); }
  };
  const shareMessage = async () => {
    try {
      if (!navigator.share) throw new Error('Device sharing is unavailable here. Use Copy message.');
      await navigator.share({ title: `${event.name} activity`, text: personalMessage });
      setMessageStatus('Sharing options opened.');
    } catch (cause) { console.error('TIMEFLOW message share failed:', cause); setMessageStatus(cause instanceof Error ? cause.message : String(cause)); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="programme-export-heading" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6" onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') onClose(); }}>
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[#1C2B48] bg-[#0B1428] shadow-2xl">
        <div className="flex items-start justify-between border-b border-white/10 p-5">
          <div><h2 id="programme-export-heading" className="text-lg font-black text-white">Order of Programme Generator</h2><p className="mt-1 text-xs text-slate-400">Share the activity order, time slots and people in charge.</p></div>
          <button ref={closeButton} type="button" aria-label="Close programme generator" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid min-h-0 flex-1 overflow-auto md:grid-cols-[260px_1fr]">
          <aside className="space-y-5 border-b border-white/10 p-5 md:border-b-0 md:border-r">
            <div><p className="text-sm font-bold text-white">{event.name}</p><p className="mt-1 text-xs text-slate-400">{event.date} · {rows.length} activities</p></div>
            <label className="block text-xs font-bold text-slate-300">Programme start time (optional)
              <input aria-label="Programme start time" type="text" inputMode="numeric" placeholder="HH:MM, e.g. 09:00" maxLength={5} value={startTime} onChange={event => setStartTime(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#060A14] p-3 text-sm text-white" />
              <span className="mt-1 block text-[11px] font-normal text-slate-500">24-hour time, for example 09:00 or 18:30.</span>
            </label>
            <p className="text-xs leading-relaxed text-slate-400">Leave the start time empty for a relative schedule. Add people in charge beside activities in the Programme Builder.</p>
            <button type="button" disabled={busy || !pages.length} onClick={() => void exportFile('pdf')} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Download className="h-4 w-4" />Download PDF</button>
            <button type="button" disabled={busy || !pages.length} onClick={() => void exportFile('png')} className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-bold text-blue-200 disabled:opacity-50"><ImageIcon className="h-4 w-4" />Download image{pages.length > 1 ? ' (this page)' : ''}</button>
            {rows.length > 0 && <section className="space-y-2 border-t border-white/10 pt-4"><h3 className="text-sm font-bold text-white">Personal activity message</h3><label className="block text-xs text-slate-300">Person and activity<select aria-label="Message recipient activity" className="mt-1 w-full rounded-lg border border-white/15 bg-[#060A14] p-2 text-white" value={Math.min(messageIndex, rows.length - 1)} onChange={e => { setMessageIndex(Number(e.target.value)); setMessageStatus(''); }}>{rows.map((row, index) => <option key={row.id} value={index}>{row.personInCharge || 'Unnamed person'} · {row.name}</option>)}</select></label><textarea id="timeflow-personal-message" aria-label="Personal activity message" readOnly value={personalMessage} rows={7} className="w-full rounded-lg border border-white/15 bg-[#060A14] p-2 text-xs text-slate-200" /><div className="flex gap-2"><button type="button" onClick={() => void copyMessage()} className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white">Copy message</button><button type="button" onClick={() => void shareMessage()} className="flex-1 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-blue-200">Share</button></div>{rows[Math.min(messageIndex, rows.length - 1)].personPhone && <p className="text-xs text-slate-400">Saved phone: {rows[Math.min(messageIndex, rows.length - 1)].personPhone}</p>}{messageStatus && <p role="status" className="text-xs text-blue-200">{messageStatus}</p>}</section>}
            {pages.length > 1 && <div className="flex items-center justify-between text-xs text-slate-300"><button aria-label="Previous programme page" disabled={pageIndex === 0} onClick={() => setPageIndex(pageIndex - 1)} className="rounded-lg border border-white/10 p-2 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button><span>Page {pageIndex + 1} of {pages.length}</span><button aria-label="Next programme page" disabled={pageIndex === pages.length - 1} onClick={() => setPageIndex(pageIndex + 1)} className="rounded-lg border border-white/10 p-2 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button></div>}
            {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
          </aside>
          <div className="bg-[#172039] p-4 sm:p-6">
            {busy && <p role="status" className="py-10 text-center text-sm text-slate-300">Preparing programme…</p>}
            <div ref={preview} aria-label="Programme export preview" className={busy || !pages.length ? 'hidden' : 'mx-auto max-w-[590px] overflow-hidden rounded-lg bg-white shadow-xl'} />
            <table className="sr-only"><caption>{event.name} order of programme</caption><thead><tr><th>Start</th><th>Activity</th><th>Person in charge</th><th>Duration</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.startLabel}</td><td>{row.name}</td><td>{row.personInCharge}</td><td>{row.durationLabel}</td></tr>)}</tbody></table>
          </div>
        </div>
      </div>
    </div>
  );
};
