import { EventModel, ProgrammeItem, RemoteCommandMessage } from '../types';
import { TimerEngine } from './timerEngine';
import { StorageService } from './storage';
import { resolveClockWindow } from './clockSchedule';
import { remoteRequest, RemoteApiError } from './remoteApi';
import { reliablePulse } from '../utils/reliablePulse';

type HostStatus = { connected: boolean; error: string; pendingProposals: number };
class RemoteServerService {
  private token = '';
  private stopPulse: (() => void) | null = null;
  private busy = false;
  private results: any[] = [];
  private applied = new Map<string, any>();
  private listeners = new Set<(state: HostStatus) => void>();
  private status: HostStatus = { connected: false, error: '', pendingProposals: 0 };
  private instanceId = `laptop-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  private catalogDirty = true;
  private historyDirty = true;
  private onCatalogChange = () => { this.catalogDirty = true; };
  private onHistoryChange = () => { this.historyDirty = true; };
  private onStorageChange = (event: StorageEvent) => {
    if (event.key === 'timeflow_events_v1') this.catalogDirty = true;
    if (event.key === 'timeflow_history_v1') this.historyDirty = true;
  };
  public subscribe(listener: (state: HostStatus) => void): () => void {
    this.listeners.add(listener); listener(this.status); return () => { this.listeners.delete(listener); };
  }
  private report(connected: boolean, error = '', pendingProposals = this.status.pendingProposals) {
    if (error && error !== this.status.error) console.error('TIMEFLOW phone host:', error);
    if (this.status.connected === connected && this.status.error === error && this.status.pendingProposals === pendingProposals) return;
    this.status = { connected, error, pendingProposals }; this.listeners.forEach(listener => listener(this.status));
  }
  public registerAsHost(): void {
    if (this.stopPulse) return;
    window.addEventListener('timeflow-events-changed', this.onCatalogChange);
    window.addEventListener('timeflow-history-changed', this.onHistoryChange);
    window.addEventListener('storage', this.onStorageChange);
    const pulse = async () => {
      if (this.busy) return;
      this.busy = true;
      try {
        if (!this.token) this.token = (await remoteRequest('/host/register', undefined, { instanceId: this.instanceId })).token;
        if (this.catalogDirty) {
          await remoteRequest('/host/catalog', this.token, { events: StorageService.getEvents() });
          this.catalogDirty = false;
        }
        if (this.historyDirty) {
          await remoteRequest('/host/history', this.token, { history: StorageService.getHistory() });
          this.historyDirty = false;
        }
        const sent = this.results;
        const response = await remoteRequest('/host/poll', this.token, { results: sent });
        this.results = this.results.filter(result => !sent.includes(result));
        for (const command of response.commands) {
          const old = this.applied.get(command.id);
          if (old) { this.results.push(old); continue; }
          let result;
          try { result = { id: command.id, ok: true, message: this.executeHostCommand(command) }; }
          catch (e) { console.error('TIMEFLOW rejected phone command:', command.action, command.id, e); result = { id: command.id, ok: false, error: (e as Error).message }; }
          this.applied.set(command.id, result); this.results.push(result);
          if (this.applied.size > 500) this.applied.delete(this.applied.keys().next().value!);
        }
        this.report(true, '', response.pendingProposals || 0);
      } catch (e) {
        this.report(false, (e as Error).message);
        if (e instanceof RemoteApiError && e.status === 401) { this.token = ''; this.catalogDirty = true; }
      } finally { this.busy = false; }
    };
    void pulse(); this.stopPulse = reliablePulse(() => void pulse(), 250, 'phone host');
  }
  public async hostRequest(route: string, body?: unknown): Promise<any> {
    if (!this.token) throw new Error(this.status.error || 'Phone host is connecting. Try again shortly.');
    return remoteRequest(`/host/${route}`, this.token, body);
  }
  public executeHostCommand(command: RemoteCommandMessage): string {
    if (command.action === 'SAVE_DRAFT' || command.action === 'CREATE_PROGRAMME') {
      const isCreate = command.action === 'CREATE_PROGRAMME';
      const input = command.payload as { event?: EventModel; expectedUpdatedAt?: string };
      const event = input?.event;
      if (!event || typeof event.id !== 'string' || !event.id || (!isCreate && typeof input.expectedUpdatedAt !== 'string')) throw new Error('Programme payload is invalid.');
      const original = StorageService.getEventById(event.id);
      if (isCreate && original) throw new Error('A programme with this ID already exists on the laptop. Create a fresh proposal.');
      if (!isCreate && !original) throw new Error('Saved programme no longer exists on the laptop.');
      if (!isCreate && original!.updatedAt !== input.expectedUpdatedAt) throw new Error('The saved programme changed on the laptop. Reload it before editing.');
      if (typeof event.name !== 'string' || !event.name.trim() || event.name.length > 160) throw new Error('Programme title is required.');
      if (!Array.isArray(event.items) || !event.items.length || event.items.length > 200) throw new Error('Programme must have 1–200 root activities.');
      resolveClockWindow(event);
      const seen = new Set<string>(); let count = 0;
      const validate = (items: ProgrammeItem[]): number => items.reduce((total, item) => {
        count++;
        if (count > 500) throw new Error('Programme exceeds 500 activities.');
        if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) throw new Error('Duplicate or invalid activity ID.');
        seen.add(item.id);
        if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160) throw new Error(`Invalid activity title: ${item.id}.`);
        if (!Number.isInteger(item.plannedDuration) || item.plannedDuration < 1 || item.plannedDuration > 86400) throw new Error(`Invalid duration for ${item.name}.`);
        if (typeof item.isFlexible !== 'boolean' || typeof item.personInCharge === 'string' && item.personInCharge.length > 120 || typeof item.personPhone === 'string' && item.personPhone.length > 32) throw new Error(`Invalid activity fields for ${item.name}.`);
        if (item.children && !item.children.length) throw new Error(`Group ${item.name} has no activities.`);
        if (item.children?.length) { const childTotal = validate(item.children); if (childTotal > item.plannedDuration) throw new Error(`Children of ${item.name} exceed its allowance.`); }
        return total + item.plannedDuration;
      }, 0);
      validate(event.items);
      StorageService.saveEvent({ ...(original || { id: event.id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }), name: event.name.trim(), date: event.date, runMode: event.runMode === 'approval' ? 'approval' : 'continuous', startTime: event.startTime, targetEndTime: event.targetEndTime,
        latestEndTime: event.latestEndTime, targetEndNextDay: event.targetEndNextDay, latestEndNextDay: event.latestEndNextDay,
        notes: event.notes, items: event.items });
      console.info(`TIMEFLOW phone manager ${isCreate ? 'created approved programme' : 'saved draft'}:`, event.id, command.clientName);
      return isCreate ? 'Laptop approved and saved the new programme. It is ready to start from the laptop.' : 'Saved programme updated on laptop. The active run, if any, was not changed.';
    }
    if (command.action === 'PROPOSE_HANDOFF') {
      const liveSession = command.payload?.liveSession;
      if (!liveSession || typeof liveSession !== 'object' || !liveSession.sessionId) {
        throw new Error('Live handoff payload does not contain an active session.');
      }
      TimerEngine.restoreSession(liveSession);
      TimerEngine.logRemoteAction(command.clientName || 'Manager phone', 'transferred live host to this laptop');
      return `Laptop accepted live handoff of “${liveSession.eventName}”. Laptop is now authoritative host.`;
    }
    TimerEngine.synchronizeNow();
    const session = TimerEngine.getSession();
    const item = TimerEngine.getCurrentItem();
    if (command.action === 'DISMISS_END_HOLD') {
      if (!session) throw new Error('No session to dismiss.');
      TimerEngine.dismissEndHold();
      return 'Ended final display hold.';
    }
    if (!session || session.status === 'COMPLETED') throw new Error('No live programme is active.');
    if (command.action !== 'START_EMERGENCY_NEXT' && (command.sessionId !== session.sessionId || command.itemId !== item?.id || command.revision !== (session.controlRevision || 0))) {
      throw new Error('The activity or timer controls changed. Refresh before trying again.');
    }
    const p = command.payload;
    switch (command.action) {
      case 'PAUSE': TimerEngine.pauseTimer(); break;
      case 'RESUME': TimerEngine.resumeTimer(); break;
      case 'NEXT_EVENT': TimerEngine.nextSegment(); break;
      case 'SKIP_EVENT': TimerEngine.skipCurrentSegment(); break;
      case 'RESTART_EVENT': TimerEngine.restartCurrentSegment(); break;
      case 'STOP': TimerEngine.emergencyStop(); break;
      case 'ADD_TIME': TimerEngine.extendCurrentTime(p); break;
      case 'SET_REMAINING': TimerEngine.setRemainingTime(p); break;
      case 'SET_RUN_MODE':
        if (p !== 'approval' && p !== 'continuous') throw new Error('Invalid run mode.');
        TimerEngine.setRunMode(p); break;
      case 'JOIN_ACTIVITY': {
        const index = TimerEngine.getFlattenedItems().findIndex(item => item.id === p?.itemId);
        TimerEngine.joinActivity(index, p?.elapsedSeconds, p?.allowOvertime === true); break;
      }
      case 'INSERT_ACTIVITY': TimerEngine.insertLiveActivity(p); break;
      case 'START_EMERGENCY_NEXT':
        TimerEngine.startNextEmergencyActivity({
          name: String(p?.name || ''),
          durationSeconds: Number(p?.durationSeconds || 0),
          personInCharge: p?.personInCharge,
          sourceItemId: p?.sourceItemId
        });
        break;
      case 'EDIT_UPCOMING': TimerEngine.editUpcomingProgramme(p); break;
      case 'APPLY_REBALANCE': TimerEngine.applyDeadlineRebalance(p?.useLatest === true, item?.id, session.controlRevision || 0); break;
      case 'SHIFT_TARGET': TimerEngine.shiftTarget(p?.timestamp); break;
      case 'SET_SCHEDULE_MODE': TimerEngine.setScheduleMode(p); break;
      case 'TOGGLE_EMERGENCY_LOOP':
        TimerEngine.configureEmergencyLoop({
          enabled: p?.enabled !== undefined ? Boolean(p.enabled) : !session.emergencyLoopEnabled,
          mode: p?.mode === 'continuous' || p?.mode === 'approval' ? p.mode : (session.emergencyLoopMode || 'approval')
        });
        break;
      case 'ADVANCE_EMERGENCY_LOOP':
        TimerEngine.advanceEmergencyLoopTurn();
        break;
      case 'COMPLETE_EVENT':
        TimerEngine.completeEvent();
        break;
      default: throw new Error('Unsupported phone action.');
    }
    TimerEngine.logRemoteAction(command.clientName || 'Paired phone', `applied ${command.action}`);
    return command.action === 'ADD_TIME' ? `${Math.abs(p / 60)} minute(s) ${p < 0 ? 'removed from' : 'added to'} ${item?.name}.`
      : command.action === 'SET_REMAINING' ? `Remaining time updated for ${item?.name}.`
      : `${command.action.replace(/_/g, ' ').toLowerCase()} applied.`;
  }

  public dispose(): void {
    this.stopPulse?.(); this.stopPulse = null;
    window.removeEventListener('timeflow-events-changed', this.onCatalogChange);
    window.removeEventListener('timeflow-history-changed', this.onHistoryChange);
    window.removeEventListener('storage', this.onStorageChange);
  }
}
export const RemoteServer = new RemoteServerService();
if (import.meta.hot) import.meta.hot.dispose(() => RemoteServer.dispose());
