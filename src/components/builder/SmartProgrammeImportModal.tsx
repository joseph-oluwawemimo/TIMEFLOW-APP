import React, { useState } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  X,
  ClipboardPaste,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Image as ImageIcon,
  Edit3
} from 'lucide-react';
import { EventModel } from '../../types';
import {
  TIMEFLOW_AI_ARRANGER_PROMPT,
  ParsedProgrammeDraft,
  ParsedDraftRow,
  parseProgrammeSmartPaste,
  validateParsedRow,
  buildEventFromParsedDraft
} from '../../services/programmeTextImporter';
import { formatDurationHuman } from '../../utils/timeFormatters';
import { durationInput, parseDurationInput } from '../../utils/timeInput';
import { StorageService } from '../../services/storage';
import { resolveClockWindow } from '../../services/clockSchedule';

interface SmartProgrammeImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSavedOnly: (event: EventModel) => void;
  onSavedAndExportImage: (event: EventModel) => void;
  onSavedAndEditInBuilder: (event: EventModel) => void;
}

export const SmartProgrammeImportModal: React.FC<SmartProgrammeImportModalProps> = ({
  isOpen,
  onClose,
  onSavedOnly,
  onSavedAndExportImage,
  onSavedAndEditInBuilder
}) => {
  const [rawPaste, setRawPaste] = useState('');
  const [draft, setDraft] = useState<ParsedProgrammeDraft | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [showPromptPreview, setShowPromptPreview] = useState(false);

  if (!isOpen) return null;

  const handleCopyPrompt = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(TIMEFLOW_AI_ARRANGER_PROMPT);
      } else {
        const el = document.getElementById('tf-ai-prompt-box') as HTMLTextAreaElement | null;
        if (el) {
          el.select();
          document.execCommand('copy');
        }
      }
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      setShowPromptPreview(true);
    }
  };

  const handleParseText = (text: string) => {
    setRawPaste(text);
    setSubmitError('');
    if (!text.trim()) {
      setDraft(null);
      return;
    }
    setDraft(parseProgrammeSmartPaste(text));
  };

  const updateRow = (rowId: string, patch: Partial<ParsedDraftRow>) => {
    if (!draft) return;
    setSubmitError('');
    setDraft({
      ...draft,
      rows: draft.rows.map(r => (r.id === rowId ? validateParsedRow({ ...r, ...patch }) : r))
    });
  };

  const addBlankRow = () => {
    if (!draft) return;
    setDraft({
      ...draft,
      rows: [
        ...draft.rows,
        validateParsedRow({
          id: `imp-${Date.now()}`,
          name: 'New Activity',
          durationText: '10:00',
          personInCharge: '',
          notes: '',
          isFlexible: true,
          isSubItem: false,
          rawLine: '',
          errors: [],
          warnings: []
        })
      ]
    });
  };

  const removeRow = (rowId: string) => {
    if (!draft) return;
    const toRemove = new Set<string>([rowId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of draft.rows) {
        if (r.parentId && toRemove.has(r.parentId) && !toRemove.has(r.id)) {
          toRemove.add(r.id);
          changed = true;
        }
      }
    }
    setDraft({
      ...draft,
      rows: draft.rows.filter(r => !toRemove.has(r.id))
    });
  };

  const getRowDepth = (row: ParsedDraftRow): number => {
    if (typeof row.depth === 'number') return row.depth;
    return row.isSubItem ? 1 : 0;
  };

  const indentRow = (index: number) => {
    if (!draft || index <= 0) return;
    const prev = draft.rows[index - 1];
    const nextDepth = Math.min(getRowDepth(prev) + 1, 4);
    const updated = draft.rows.map((r, i) =>
      i === index
        ? validateParsedRow({ ...r, parentId: prev.id, depth: nextDepth, isSubItem: true })
        : r
    );
    setDraft({ ...draft, rows: updated });
  };

  const outdentRow = (index: number) => {
    if (!draft) return;
    const current = draft.rows[index];
    if (!current.parentId) return;
    const parentRow = draft.rows.find(r => r.id === current.parentId);
    const nextParentId = parentRow?.parentId;
    const nextDepth = Math.max(0, getRowDepth(current) - 1);
    const updated = draft.rows.map((r, i) =>
      i === index
        ? validateParsedRow({ ...r, parentId: nextParentId, depth: nextDepth, isSubItem: Boolean(nextParentId) })
        : r
    );
    setDraft({ ...draft, rows: updated });
  };

  const capChildrenToParent = (parentId: string) => {
    if (!draft) return;
    const parent = draft.rows.find(r => r.id === parentId);
    if (!parent) return;
    let parentSecs = 0;
    try { parentSecs = parseDurationInput(parent.durationText); } catch { return; }
    let remaining = parentSecs;
    const updated = draft.rows.map(r => {
      if (r.parentId !== parentId) return r;
      let childSecs = 60;
      try { childSecs = parseDurationInput(r.durationText); } catch { childSecs = 60; }
      const clamped = Math.max(1, Math.min(childSecs, remaining));
      remaining = Math.max(0, remaining - clamped);
      return validateParsedRow({ ...r, durationText: durationInput(clamped) });
    });
    setDraft({ ...draft, rows: updated });
  };

  const expandParentToChildren = (parentId: string) => {
    if (!draft) return;
    const childSum = draft.rows
      .filter(r => r.parentId === parentId)
      .reduce((acc, r) => {
        try { return acc + Math.max(0, parseDurationInput(r.durationText)); } catch { return acc; }
      }, 0);
    if (childSum <= 0) return;
    const updated = draft.rows.map(r =>
      r.id === parentId ? validateParsedRow({ ...r, durationText: durationInput(childSum) }) : r
    );
    setDraft({ ...draft, rows: updated });
  };

  const handleFinalize = (destination: 'save' | 'export' | 'builder') => {
    if (!draft) return;
    try {
      setSubmitError('');
      const event = buildEventFromParsedDraft(draft);
      StorageService.saveEvent(event);
      if (destination === 'export') onSavedAndExportImage(event);
      else if (destination === 'builder') onSavedAndEditInBuilder(event);
      else onSavedOnly(event);
      onClose();
    } catch (err) {
      setSubmitError((err as Error).message);
    }
  };

  const errorCount = draft ? draft.rows.filter(r => r.errors.length > 0).length : 0;
  const totalSeconds = draft
    ? draft.rows.reduce((sum, r) => {
        if (r.isSubItem) return sum;
        try {
          return sum + Math.max(0, parseDurationInput(r.durationText));
        } catch {
          return sum;
        }
      }, 0)
    : 0;

  let windowBudgetText = '';
  if (draft?.startTime && draft?.targetEndTime) {
    try {
      const win = resolveClockWindow({ date: draft.date, startTime: draft.startTime, targetEndTime: draft.targetEndTime });
      if (win.budgetSeconds !== null) {
        const diff = win.budgetSeconds - totalSeconds;
        windowBudgetText = diff === 0
          ? `Exact match for ${formatDurationHuman(win.budgetSeconds)} clock window`
          : diff > 0
          ? `${formatDurationHuman(diff)} open inside ${formatDurationHuman(win.budgetSeconds)} window`
          : `Over window by ${formatDurationHuman(Math.abs(diff))}`;
      }
    } catch (e) {
      windowBudgetText = (e as Error).message;
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Prompt & Smart Paste Event Importer"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-6"
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-blue-500/40 bg-[#0A1120] text-white shadow-2xl">
        {/* HEADER */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black uppercase tracking-tight">
                AI Arranger Prompt & Smart Paste Importer
              </h2>
              <p className="text-xs text-slate-400">
                100% offline. Copy our AI prompt for ChatGPT/Claude/Gemini (with your notes or screenshot), OR paste raw schedule text directly and fix any highlighted title/timer below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close importer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* STEP 1: OFFLINE AI PROMPT */}
          <section className="rounded-2xl border border-[#1E2E4A] bg-[#0D1628] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-blue-300">
                  Step 1 — Copy AI Arranger Prompt (Zero Internet Inside TIMEFLOW)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Paste this prompt + your rough text or handwritten screenshot into any external AI tool, then copy the formatted result.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPromptPreview(v => !v)}
                  className="px-3 py-2 rounded-xl border border-white/15 text-xs font-bold text-slate-300 hover:text-white hover:bg-white/5"
                >
                  {showPromptPreview ? 'Hide Prompt' : 'View Prompt'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-black text-white shadow-md transition-colors"
                >
                  {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPrompt ? 'Prompt Copied!' : 'Copy AI Prompt'}</span>
                </button>
              </div>
            </div>

            {showPromptPreview && (
              <textarea
                id="tf-ai-prompt-box"
                readOnly
                value={TIMEFLOW_AI_ARRANGER_PROMPT}
                rows={8}
                className="w-full rounded-xl border border-[#24395c] bg-[#060A14] p-3 font-mono text-[11px] text-slate-300 focus:outline-none"
              />
            )}
          </section>

          {/* STEP 2: PASTE SCHEDULE */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <ClipboardPaste className="w-4 h-4" />
                <span>Step 2 — Paste AI Output, JSON, or Rough Notes Here</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleParseText(
                      `EVENT: Sunday Worship Service\nDATE: ${new Date().toISOString().slice(0, 10)}\nSTART: 09:00 AM\nEND: 11:00 AM\nMODE: approval\n\n1. Opening Prayer | 05:00 | Anchor: Pastor John\n2. Praise & Worship | 25:00 | Anchor: Choir\n   - Opening High Praise | 15:00 | Anchor: Worship Team\n      * Solo Transition | 03:00\n   - Deep Worship | 10:00\n3. Announcements | [MISSING TIME]\n4. Word / Sermon | 45:00 | Anchor: Lead Pastor | Fixed`
                    )
                  }
                  className="text-[11px] font-bold text-blue-300 hover:text-blue-200 underline"
                >
                  Load Example
                </button>
                {rawPaste && (
                  <button
                    type="button"
                    onClick={() => handleParseText('')}
                    className="text-[11px] font-bold text-slate-400 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <textarea
              aria-label="Paste AI output or event notes"
              value={rawPaste}
              onChange={e => handleParseText(e.target.value)}
              rows={5}
              placeholder={`Paste the AI result or type messy notes line by line, e.g.:\nPraise and worship 25 mins (Sis Grace)\nWord / Sermon 45:00\nClosing Prayer`}
              className="w-full rounded-2xl border border-[#24395c] bg-[#060A14] p-3.5 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </section>

          {/* STEP 3: QUICK REVIEW & INLINE ERROR CORRECTION */}
          {draft && (
            <section className="space-y-4 rounded-2xl border border-[#1E2E4A] bg-[#0B1328] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  {errorCount > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-red-400" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  )}
                  <h3 className="text-xs font-black uppercase tracking-wider text-white">
                    Step 3 — Review & Fix Any Highlighted Titles or Timers ({draft.rows.length} activities · Total {formatDurationHuman(totalSeconds)})
                  </h3>
                </div>
                {errorCount > 0 && (
                  <span className="rounded-full bg-red-950 border border-red-500/60 px-3 py-1 text-[11px] font-black text-red-200">
                    {errorCount} {errorCount === 1 ? 'item needs' : 'items need'} attention
                  </span>
                )}
              </div>

              {/* Event Metadata Quick-Adapt */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Event Title</label>
                  <input
                    type="text"
                    value={draft.eventName}
                    onChange={e => setDraft({ ...draft, eventName: e.target.value })}
                    className="w-full rounded-xl border border-[#1C2B48] bg-[#060A14] px-3 py-2 text-xs font-bold text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Date</label>
                  <input
                    type="date"
                    value={draft.date}
                    onChange={e => setDraft({ ...draft, date: e.target.value })}
                    className="w-full rounded-xl border border-[#1C2B48] bg-[#060A14] px-3 py-2 text-xs font-mono text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Start (optional)</label>
                  <input
                    type="text"
                    value={draft.startTime}
                    onChange={e => setDraft({ ...draft, startTime: e.target.value })}
                    placeholder="09:00 AM"
                    className="w-full rounded-xl border border-[#1C2B48] bg-[#060A14] px-3 py-2 text-xs font-mono text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">End (optional)</label>
                  <input
                    type="text"
                    value={draft.targetEndTime}
                    onChange={e => setDraft({ ...draft, targetEndTime: e.target.value })}
                    placeholder="11:30 AM"
                    className="w-full rounded-xl border border-[#1C2B48] bg-[#060A14] px-3 py-2 text-xs font-mono text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {(windowBudgetText || draft.headerWarnings.length > 0) && (
                <div className="text-xs text-blue-200 bg-blue-950/30 border border-blue-500/30 rounded-xl px-3 py-2">
                  {windowBudgetText && <div>{windowBudgetText}</div>}
                  {draft.headerWarnings.map((w, i) => (
                    <div key={i} className="text-amber-300">{w}</div>
                  ))}
                </div>
              )}

              {/* Activity Rows — Quick Inline Fix for Title, Timer & Anchor */}
              <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                {draft.rows.map((row, idx) => {
                  const hasError = row.errors.length > 0;
                  const depth = getRowDepth(row);
                  let rowSecs = 0;
                  try { rowSecs = parseDurationInput(row.durationText); } catch { rowSecs = 0; }
                  const directChildren = draft.rows.filter(c => c.parentId === row.id);
                  const childrenSum = directChildren.reduce((acc, c) => {
                    try { return acc + Math.max(0, parseDurationInput(c.durationText)); } catch { return acc; }
                  }, 0);
                  const childrenOverflow = directChildren.length > 0 && rowSecs > 0 && childrenSum > rowSecs;
                  return (
                    <div
                      key={row.id}
                      style={{ marginLeft: `${Math.min(depth, 4) * 22}px` }}
                      className={`rounded-xl border p-2.5 transition-colors ${
                        hasError
                          ? 'bg-red-950/25 border-red-500/60'
                          : childrenOverflow
                          ? 'bg-amber-950/25 border-amber-500/60'
                          : 'bg-[#060A14] border-[#1C2B48]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-6 text-center text-[11px] font-mono text-slate-500">
                          {depth > 0 ? '↳' : `${idx + 1}.`}
                        </span>

                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                          depth === 0
                            ? 'bg-slate-800 text-slate-300'
                            : depth === 1
                            ? 'bg-indigo-950 text-indigo-300 border border-indigo-500/30'
                            : 'bg-purple-950 text-purple-300 border border-purple-500/30'
                        }`}>
                          {depth === 0 ? 'ACT' : depth === 1 ? 'SUB' : `SUB-${depth}`}
                        </span>

                        <input
                          aria-label={`Activity ${idx + 1} title`}
                          type="text"
                          value={row.name}
                          onChange={e => updateRow(row.id, { name: e.target.value })}
                          placeholder="Activity title..."
                          className={`flex-1 min-w-[150px] rounded-lg border bg-[#0A1120] px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none ${
                            !row.name.trim() ? 'border-red-500' : 'border-[#1E2E4A] focus:border-blue-500'
                          }`}
                        />

                        <input
                          aria-label={`Activity ${idx + 1} duration`}
                          type="text"
                          value={row.durationText}
                          onChange={e => updateRow(row.id, { durationText: e.target.value })}
                          placeholder="MM:SS"
                          className={`w-24 text-center rounded-lg border bg-[#0A1120] px-2 py-1.5 text-xs font-mono font-bold text-white focus:outline-none ${
                            hasError && row.errors.some(err => /duration|enter/i.test(err))
                              ? 'border-red-500 text-red-200 animate-pulse'
                              : 'border-[#1E2E4A] focus:border-blue-500'
                          }`}
                        />

                        <input
                          aria-label={`Activity ${idx + 1} anchor`}
                          type="text"
                          value={row.personInCharge}
                          onChange={e => updateRow(row.id, { personInCharge: e.target.value })}
                          placeholder="Anchor (optional)"
                          className="w-32 rounded-lg border border-[#1E2E4A] bg-[#0A1120] px-2.5 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                        />

                        <div className="flex items-center gap-1">
                          {depth > 0 && (
                            <button
                              type="button"
                              onClick={() => outdentRow(idx)}
                              title="Promote level out"
                              className="px-1.5 py-1 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200"
                            >
                              ← Out
                            </button>
                          )}
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => indentRow(idx)}
                              title="Nest under previous activity"
                              className="px-1.5 py-1 rounded-lg text-[10px] font-bold bg-indigo-950 hover:bg-indigo-900 text-indigo-300 border border-indigo-500/30"
                            >
                              → Sub
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => updateRow(row.id, { isFlexible: !row.isFlexible })}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase ${
                            row.isFlexible
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {row.isFlexible ? 'Flex' : 'Fixed'}
                        </button>

                        <button
                          type="button"
                          onClick={() => removeRow(row.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-400"
                          title="Remove row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {childrenOverflow && (
                        <div className="mt-1.5 pl-8 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-amber-300">
                          <span>Sub-activities total ({formatDurationHuman(childrenSum)}) exceeds parent ({formatDurationHuman(rowSecs)}).</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => capChildrenToParent(row.id)}
                              className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10px]"
                            >
                              Auto-Cap Sub
                            </button>
                            <button
                              type="button"
                              onClick={() => expandParentToChildren(row.id)}
                              className="px-2 py-0.5 rounded bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/40 text-blue-200 text-[10px]"
                            >
                              Expand Parent
                            </button>
                          </div>
                        </div>
                      )}

                      {hasError && (
                        <div className="mt-1.5 pl-8 text-[11px] font-bold text-red-300 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{row.errors.join(' · ')}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={addBlankRow}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-200"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Row</span>
              </button>
            </section>
          )}

          {submitError && (
            <p role="alert" className="rounded-xl border border-red-500/50 bg-red-950/50 px-4 py-2.5 text-xs font-bold text-red-200">
              {submitError}
            </p>
          )}
        </div>

        {/* FOOTER ACTIONS */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 p-5 bg-[#070D1A]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-white/15 text-xs font-bold text-slate-300 hover:text-white"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!draft || draft.rows.length === 0}
              onClick={() => handleFinalize('builder')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-600/20 hover:bg-blue-600/30 px-4 py-2.5 text-xs font-bold text-blue-200 disabled:opacity-40"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Save & Edit Full Programme</span>
            </button>

            <button
              type="button"
              disabled={!draft || draft.rows.length === 0}
              onClick={() => handleFinalize('export')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs font-black text-black disabled:opacity-40"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Approve & Print Image / PDF</span>
            </button>

            <button
              type="button"
              disabled={!draft || draft.rows.length === 0}
              onClick={() => handleFinalize('save')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2.5 text-xs font-black text-white shadow-lg disabled:opacity-40"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Approve & Save Event</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
