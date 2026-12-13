import { useState } from 'react';
import { TimerEngine } from '../../services/timerEngine';
import { DisplaySyncMessage, MobileRemoteActionType } from '../../types';
import { LiveActionDialog, LiveDialogMode } from './LiveActionDialog';
import { DisplayAppearanceControls } from '../settings/DisplayAppearanceControls';

export function LiveProgrammeTools() {
  const [dialog, setDialog] = useState<{ mode: LiveDialogMode; sessionId?: string; itemId?: string; state: DisplaySyncMessage } | null>(null);
  const open = (mode: LiveDialogMode) => {
    const session = TimerEngine.getSession(); const current = TimerEngine.getCurrentItem();
    if (!session || !current) return;
    const state = { currentItemId: current.id, remainingSeconds: current.plannedDuration - session.itemElapsedSeconds, graceRemainingSeconds: session.itemGraceGrantedSeconds - session.itemGraceElapsedSeconds,
      timerStatus: session.status, programme: TimerEngine.getFlattenedItems().map(item => ({ id: item.id, name: item.name, duration: item.plannedDuration })) } as DisplaySyncMessage;
    setDialog({ mode, sessionId: session.sessionId, itemId: current.id, state });
  };
  const apply = (action: MobileRemoteActionType, payload: any) => {
    const session = TimerEngine.getSession();
    if (session?.sessionId !== dialog?.sessionId || TimerEngine.getCurrentItem()?.id !== dialog?.itemId) throw new Error('The current activity changed while the dialog was open. Close and reopen it.');
    if (action === 'INSERT_ACTIVITY') TimerEngine.insertLiveActivity(payload);
    else if (action === 'SET_REMAINING') TimerEngine.setRemainingTime(payload);
    else if (action === 'ADD_TIME') TimerEngine.extendCurrentTime(payload);
    else if (action === 'JOIN_ACTIVITY') TimerEngine.joinActivity(TimerEngine.getFlattenedItems().findIndex(item => item.id === payload.itemId), payload.elapsedSeconds, payload.allowOvertime === true);
  };
  return <section className="rounded-2xl border border-slate-700 p-4 space-y-3 bg-[#0b1425]">
    <div className="flex flex-wrap items-center gap-2"><span className="text-xs uppercase tracking-wider text-blue-300 font-bold mr-2">Live programme</span><button className="tf-button" onClick={() => open('insert')}>Insert activity</button><button className="tf-button" onClick={() => open('remaining')}>Set remaining time</button><button className="tf-button" onClick={() => open('extra')}>Custom extra time</button><button className="tf-button" onClick={() => open('join')}>Start from activity</button></div>
    <p className="text-xs text-slate-400">Edits apply only to this run. The saved preset is protected.</p>
    <details><summary className="text-sm text-blue-300 cursor-pointer">Display size & boldness</summary><div className="mt-3 max-w-lg"><DisplayAppearanceControls /></div></details>
    {dialog && <LiveActionDialog mode={dialog.mode} state={dialog.state} onApply={apply} onClose={() => setDialog(null)} />}
  </section>;
}
