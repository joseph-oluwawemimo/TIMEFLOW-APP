import React, { useState, useEffect } from 'react';
import { 
  History, 
  Download, 
  Trash2, 
  Calendar, 
  ShieldAlert, 
  Printer 
} from 'lucide-react';
import { EventRecord } from '../../types';
import { StorageService } from '../../services/storage';
import { formatDurationHuman } from '../../utils/timeFormatters';
import { TimerEngine } from '../../services/timerEngine';
import { createRevisedPreset } from '../../services/revisedPreset';

export const EventHistoryView: React.FC = () => {
  const [history, setHistory] = useState<EventRecord[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<EventRecord | null>(null);
  const [groupLoopedTurns, setGroupLoopedTurns] = useState<boolean>(false);
  const [presetSaved, setPresetSaved] = useState(false);
  const [presetError, setPresetError] = useState('');

  const loadHistory = () => {
    const list = StorageService.getHistory();
    setHistory(list);
    if (list.length > 0 && !selectedRecord) {
      setSelectedRecord(list[0]);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleDelete = (id: string) => {
    if (window.confirm('Delete this event record?')) {
      StorageService.deleteHistoryRecord(id);
      const remaining = history.filter(h => h.id !== id);
      setHistory(remaining);
      setSelectedRecord(remaining[0] || null);
    }
  };

  const handleExportJSON = (record: EventRecord) => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(record, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${record.eventName.replace(/\s+/g, '_')}_Report.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handlePrint = () => {
    window.print();
  };
  const saveRevisedPreset = () => {
    const session = TimerEngine.getSession();
    if (!session || session.status !== 'COMPLETED' || session.eventId !== selectedRecord?.eventId) { setPresetError('The completed live order is no longer available.'); return; }
    if (!window.confirm('Save this completed live order as a new template? Your original saved programme will not change.')) return;
    try { const preset = createRevisedPreset(session, StorageService.getEventById(session.eventId)); StorageService.saveEvent(preset); setPresetSaved(true); setPresetError(''); }
    catch (cause) { console.error('TIMEFLOW could not save revised order as new preset:', cause); setPresetError((cause as Error).message); }
  };

  if (history.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4 animate-fadeIn">
        <History className="w-12 h-12 text-slate-600 mx-auto" />
        <h2 className="text-xl font-bold text-white">No Completed Events Yet</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          When you complete a live event run, TIMEFLOW automatically generates a comprehensive post-event timing and performance analytics report here.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1E2E4A] pb-5">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide flex items-center gap-2">
            <History className="w-5 h-5 text-blue-400" />
            <span>Event Performance & Audit History</span>
          </h1>
          <p className="text-xs text-slate-400">
            Segment-by-segment planned vs actual variances, grace logs, and operator override records.
          </p>
        </div>

        {selectedRecord && (
          <div className="flex items-center gap-2">
            {TimerEngine.getSession()?.status === 'COMPLETED' && TimerEngine.getSession()?.eventId === selectedRecord.eventId && <button disabled={presetSaved} onClick={saveRevisedPreset} className="rounded-lg border border-blue-500/40 bg-blue-600/30 px-3 py-1.5 text-xs font-bold text-blue-100 disabled:opacity-50">{presetSaved ? 'Revised template saved' : 'Save live order as new template'}</button>}
            <button
              onClick={() => handleExportJSON(selectedRecord)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-200 bg-[#152238] hover:bg-[#1E2E4A] border border-[#1E2E4A] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-200 bg-[#152238] hover:bg-[#1E2E4A] border border-[#1E2E4A] transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        )}
      </div>
      {presetError && <p role="alert" className="rounded-xl border border-red-400/40 p-3 text-sm text-red-300">{presetError}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* LEFT: RECORD SELECTOR LIST */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Completed Runs ({history.length})
          </h2>
          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {history.map(rec => {
              const isSelected = selectedRecord?.id === rec.id;
              const isOvertime = rec.difference > 0;

              return (
                <div
                  key={rec.id}
                  onClick={() => setSelectedRecord(rec)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-[#152238] border-blue-500 shadow-md'
                      : 'bg-[#111C31] border-[#1E2E4A] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-white text-sm truncate">{rec.eventName}</h3>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(rec.id);
                      }}
                      className="text-slate-500 hover:text-red-400 p-0.5"
                      title="Delete Record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400 font-mono">
                    <Calendar className="w-3 h-3" />
                    <span>{new Date(rec.startedAt).toLocaleDateString()}</span>
                  </div>

                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-[#1E2E4A] text-xs font-mono">
                    <span className="text-slate-400">Actual: {formatDurationHuman(rec.actualTotalDuration)}</span>
                    <span className={isOvertime ? 'text-red-400' : 'text-emerald-400'}>
                      {isOvertime ? `+${formatDurationHuman(rec.difference)}` : formatDurationHuman(rec.difference)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT (3 cols): SELECTED RECORD DETAILS */}
        {selectedRecord ? (
          <div className="lg:col-span-3 space-y-6">
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              <div className="p-4 rounded-xl bg-[#111C31] border border-[#1E2E4A] space-y-1">
                <span className="text-xs font-semibold text-slate-400 uppercase">Planned Duration</span>
                <div className="text-lg sm:text-2xl font-black font-mono text-white">
                  {formatDurationHuman(selectedRecord.plannedTotalDuration)}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#111C31] border border-[#1E2E4A] space-y-1">
                <span className="text-xs font-semibold text-slate-400 uppercase">Actual Duration</span>
                <div className="text-lg sm:text-2xl font-black font-mono text-white">
                  {formatDurationHuman(selectedRecord.actualTotalDuration)}
                  {!!selectedRecord.preTrackingElapsedSeconds && <p className="text-[11px] font-normal text-amber-300 mt-2">Measured by TIMEFLOW only. Schedule comparison includes a {formatDurationHuman(selectedRecord.preTrackingElapsedSeconds)} late-start offset (not measured).</p>}
                  {!!selectedRecord.preTrackingItemNames?.length && <p className="text-[11px] font-normal text-slate-400 mt-1">Before tracking: {selectedRecord.preTrackingItemNames.join(', ')}</p>}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#111C31] border border-[#1E2E4A] space-y-1">
                <span className="text-xs font-semibold text-slate-400 uppercase">Total Difference</span>
                <div className={`text-lg sm:text-2xl font-black font-mono ${
                  selectedRecord.difference > 0 ? 'text-red-400' : 'text-emerald-400'
                }`}>
                  {selectedRecord.difference > 0 ? `+${formatDurationHuman(selectedRecord.difference)}` : formatDurationHuman(selectedRecord.difference)}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#111C31] border border-[#1E2E4A] space-y-1">
                <span className="text-xs font-semibold text-slate-400 uppercase">Grace Granted</span>
                <div className="text-lg sm:text-2xl font-black font-mono text-[#F5B942]">
                  +{formatDurationHuman(selectedRecord.totalGraceGranted)}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#111C31] border border-amber-500/30 bg-amber-500/5 space-y-1">
                <span className="text-xs font-semibold text-amber-400 uppercase flex items-center justify-between">
                  <span>Approval Extra Time</span>
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                </span>
                <div className="text-lg sm:text-2xl font-black font-mono text-amber-300">
                  {selectedRecord.totalApprovalExtraTime && selectedRecord.totalApprovalExtraTime > 0
                    ? `+${formatDurationHuman(selectedRecord.totalApprovalExtraTime)}`
                    : '0s'}
                </div>
              </div>
            </div>

            {/* SEGMENT PERFORMANCE TABLE */}
            <div className="p-5 rounded-2xl bg-[#111C31] border border-[#1E2E4A] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white tracking-wide uppercase">
                    Segment-By-Segment Execution Performance
                  </h2>
                  <span className="text-[11px] font-mono text-slate-400">
                    Approval Mode Extra Time Logged & Verified
                  </span>
                </div>

                {selectedRecord.segmentRecords.some(seg => Boolean(seg.loopGroupId)) && (
                  <div className="inline-flex items-center gap-1 rounded-xl bg-[#091122] border border-[#1E2E4A] p-1 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setGroupLoopedTurns(false)}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        !groupLoopedTurns ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Show Every Turn
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupLoopedTurns(true)}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        groupLoopedTurns ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Combine Looped Turns
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1E2E4A] text-slate-400 font-mono uppercase text-[11px]">
                      <th className="pb-3 font-semibold">Activity</th>
                      <th className="pb-3 font-semibold">Type</th>
                      <th className="pb-3 font-semibold text-right">Planned</th>
                      <th className="pb-3 font-semibold text-right">Actual</th>
                      <th className="pb-3 font-semibold text-right">Difference</th>
                      <th className="pb-3 font-semibold text-right">Grace</th>
                      <th className="pb-3 font-semibold text-right text-amber-400">Approval Extra</th>
                      <th className="pb-3 font-semibold text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2E4A]/60">
                    {(() => {
                      const rows = (() => {
                        if (!groupLoopedTurns) return selectedRecord.segmentRecords;
                        const grouped: typeof selectedRecord.segmentRecords = [];
                        const seenGroups = new Map<string, number>();
                        for (const seg of selectedRecord.segmentRecords) {
                          if (!seg.loopGroupId) {
                            grouped.push(seg);
                            continue;
                          }
                          const existingIdx = seenGroups.get(seg.loopGroupId);
                          if (existingIdx === undefined) {
                            seenGroups.set(seg.loopGroupId, grouped.length);
                            grouped.push({ ...seg, loopTurnNumber: 1 });
                          } else {
                            const prev = grouped[existingIdx];
                            const turnCount = (prev.loopTurnNumber || 1) + 1;
                            grouped[existingIdx] = {
                              ...prev,
                              loopTurnNumber: turnCount,
                              plannedDuration: prev.plannedDuration + seg.plannedDuration,
                              actualDuration: prev.actualDuration + seg.actualDuration,
                              difference: prev.difference + seg.difference,
                              graceGranted: prev.graceGranted + seg.graceGranted,
                              approvalExtraTime: (prev.approvalExtraTime || 0) + (seg.approvalExtraTime || 0),
                              extraTimeUsed: (prev.extraTimeUsed || 0) + (seg.extraTimeUsed || 0)
                            };
                          }
                        }
                        return grouped.map(item =>
                          item.loopGroupId && (item.loopTurnNumber || 0) > 1
                            ? { ...item, name: `${item.name} (${item.loopTurnNumber} turns combined)` }
                            : item
                        );
                      })();
                      return rows.map((seg, idx) => {
                        const isOver = seg.difference > 0;
                        const isUnder = seg.difference < 0;
                        const displayName = !groupLoopedTurns && seg.loopTurnNumber
                          ? `${seg.name} (Turn #${seg.loopTurnNumber})`
                          : seg.name;

                        return (
                          <tr key={idx} className="hover:bg-[#152238]/40 transition-colors">
                            <td className="py-3 font-medium text-white">
                              <div>{displayName}</div>
                            {!!seg.preTrackingSeconds && <div className="text-[11px] text-amber-300">Joined after {formatDurationHuman(seg.preTrackingSeconds)} already used. Actual shows time measured by TIMEFLOW.</div>}
                            {seg.speakerName && (
                              <div className="text-[11px] text-slate-500">Speaker: {seg.speakerName}</div>
                            )}
                          </td>
                          <td className="py-3 font-mono uppercase text-[10px] text-slate-400">
                            {seg.type}
                          </td>
                          <td className="py-3 text-right font-mono text-slate-300">
                            {formatDurationHuman(seg.plannedDuration)}
                          </td>
                          <td className="py-3 text-right font-mono text-white font-bold">
                            {formatDurationHuman(seg.actualDuration)}
                          </td>
                          <td className="py-3 text-right font-mono font-bold">
                            {isOver ? (
                              <span className="text-red-400">+{formatDurationHuman(seg.difference)}</span>
                            ) : isUnder ? (
                              <span className="text-emerald-400">{formatDurationHuman(seg.difference)}</span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="py-3 text-right font-mono text-[#F5B942]">
                            {seg.graceGranted > 0 ? `+${formatDurationHuman(seg.graceGranted)}` : '—'}
                          </td>
                          <td className="py-3 text-right font-mono font-bold">
                            {seg.approvalExtraTime && seg.approvalExtraTime > 0 ? (
                              <span className="text-amber-400">+{formatDurationHuman(seg.approvalExtraTime)}</span>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                          <td className="py-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${
                              seg.status === 'completed'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : seg.status === 'ended_early'
                                ? 'bg-blue-500/20 text-blue-300'
                                : 'bg-slate-700 text-slate-300'
                            }`}>
                              {seg.status.replace('_', ' ')}
                            </span>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>

            {/* OPERATOR OVERRIDES & AUDIT LOG */}
            {selectedRecord.overrideLogs && selectedRecord.overrideLogs.length > 0 && (
              <div className="p-5 rounded-2xl bg-[#111C31] border border-[#1E2E4A] space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  <span>Operator Actions & Overrides Audit Trail</span>
                </div>

                <div className="space-y-1.5 font-mono text-xs max-h-40 overflow-y-auto">
                  {selectedRecord.overrideLogs.map(log => (
                    <div key={log.id} className="p-2 rounded bg-[#0B1220] text-slate-300 border border-[#1E2E4A]/50">
                      <span className="text-slate-500">[{log.timestamp}]</span>{' '}
                      <strong className="text-blue-400">{log.action}</strong>: {log.details}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
