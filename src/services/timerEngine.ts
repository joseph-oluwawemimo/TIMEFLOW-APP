import { 
  ProgrammeItem, 
  ActiveEventSession, 
  SegmentPerformanceRecord, 
  AdminOverrideLog,
  ScheduleMode,
  RunMode,
  AlertSettings,
  DisplaySyncMessage,
  PerEventSoundMode,
  BellTone,
  PerEventVoiceMode
} from '../types';
import { EventModel, UpcomingProgrammeChange } from '../types';
import { resolveClockWindow, proposeDeadlineRebalance } from './clockSchedule';
import { flattenProgrammeTree, FlattenedItem } from '../utils/treeFlattener';
import { StorageService } from './storage';
import { AudioEngine } from './audioEngine';
import { SpeechEngine } from './speechEngine';
import { DisplaySync } from './displaySync';
import { buildTimeUpAnnouncement } from '../utils/announcements';

export interface RecoveryProposal {
  totalDelaySeconds: number;
  recoverableSeconds: number;
  proposals: {
    itemId: string;
    name: string;
    originalPlanned: number;
    recommendedPlanned: number;
    reductionSeconds: number;
  }[];
}

export type TimerEngineSubscriber = (session: ActiveEventSession) => void;

class TimerEngineService {
  private session: ActiveEventSession | null = null;
  private flattenedItems: FlattenedItem[] = [];
  private subscribers: TimerEngineSubscriber[] = [];
  private intervalId: number | null = null;
  private timerWorker: Worker | null = null;
  private timerWorkerUrl: string | null = null;
  private lastWallObservation: number | null = null;
  private lastMonotonicObservation: number | null = null;
  private lastTimezoneOffset: number | null = null;
  private settings: AlertSettings = StorageService.getSettings();

  // Escalation tracking for time-up
  private timeUpAlarmTriggered: boolean = false;

  private hostInstanceId: string = typeof window !== 'undefined' ? ('host-' + Math.random().toString(36).slice(2, 9)) : 'node-host';
  private leaderEpoch: number = 0;
  private leaderChannel: BroadcastChannel | null = null;

  constructor() {
    this.settings = StorageService.getSettings();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('timeflow-settings-changed', () => this.updateSettings(StorageService.getSettings()));
    }

    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.leaderChannel = new BroadcastChannel('timeflow_timer_leader_channel_v1');
        this.leaderChannel.onmessage = (event: MessageEvent<any>) => {
          const data = event.data;
          if (!data || data.hostInstanceId === this.hostInstanceId) return;

          if (data.type === 'LEADER_CLAIM') {
            if (data.epoch >= this.leaderEpoch) {
              this.leaderEpoch = data.epoch;
              // Another tab has taken active timer control.
              // Stop our local ticker to prevent dual-ticking and conflicting broadcast signals.
              this.stopInterval();
              SpeechEngine.stop();
              AudioEngine.stopAllRecordedAudio();
              if (data.session) {
                this.session = data.session;
                this.flattenedItems = flattenProgrammeTree(data.session.items);
                this.subscribers.forEach(s => s(this.session!));
              }
            }
          } else if (data.type === 'SESSION_DISCARDED') {
            this.stopInterval();
            SpeechEngine.stop();
            AudioEngine.stopAllRecordedAudio();
            this.session = null;
            this.flattenedItems = [];
            this.subscribers.forEach(s => s(null as any));
          }
        };
      } catch (err) {
        console.warn('Leader coordination channel could not be opened:', err);
      }
    }
  }

  private claimLeadership(): void {
    this.leaderEpoch = Date.now();
    if (this.leaderChannel) {
      try {
        this.leaderChannel.postMessage({
          type: 'LEADER_CLAIM',
          hostInstanceId: this.hostInstanceId,
          epoch: this.leaderEpoch,
          eventId: this.session?.eventId,
          session: this.session
        });
      } catch (err) {
        console.warn('Could not post leader claim:', err);
      }
    }
  }

  public subscribe(cb: TimerEngineSubscriber): () => void {
    this.subscribers.push(cb);
    if (this.session) {
      cb(this.session);
    }
    return () => {
      this.subscribers = this.subscribers.filter(s => s !== cb);
    };
  }

  private notify(): void {
    if (!this.session) return;
    this.subscribers.forEach(s => s(this.session!));
    // Persist active snapshot for crash recovery
    if (this.session.status === 'COMPLETED') {
      StorageService.clearActiveSession();
    } else {
      StorageService.saveActiveSession(this.session);
    }
    // Broadcast to public display / projector window
    this.broadcastDisplayState();
  }

  public updateSettings(newSettings: AlertSettings): void {
    this.settings = newSettings;
    AudioEngine.setMuted(newSettings.soundMode === 'silent' || newSettings.soundMode === 'voice_only');
    if (newSettings.alarmIntensity) {
      AudioEngine.setIntensity(newSettings.alarmIntensity);
    }
    if (newSettings.bellVolume !== undefined) {
      AudioEngine.setVolume(newSettings.bellVolume);
    }
    SpeechEngine.setConfig(
      newSettings.soundMode === 'voice_only' || newSettings.soundMode === 'sound_and_voice',
      newSettings.voiceVolume,
      newSettings.voiceRate,
      newSettings.voicePitch,
      newSettings.voiceProfile,
      newSettings.preferredVoiceURI
    );
    this.broadcastDisplayState();
  }

  public initEvent(
    eventId: string,
    eventName: string,
    eventDate: string,
    items: ProgrammeItem[],
    runMode: RunMode = 'continuous',
    soundMode?: PerEventSoundMode,
    bellTone?: BellTone,
    voiceMode?: PerEventVoiceMode,
    clock?: Pick<EventModel, 'startTime' | 'targetEndTime' | 'latestEndTime' | 'targetEndNextDay' | 'latestEndNextDay'>
  ): ActiveEventSession {
    this.stopInterval();
    SpeechEngine.stop();
    const liveItems: ProgrammeItem[] = JSON.parse(JSON.stringify(items));
    this.flattenedItems = flattenProgrammeTree(liveItems);
    this.settings = StorageService.getSettings();
    this.updateSettings(this.settings);
    const window = resolveClockWindow({ date: eventDate, ...clock });

    const newSession: ActiveEventSession = {
      sessionId: `run-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      controlRevision: 0,
      preTrackingItemIds: [], preTrackingElapsedSeconds: 0, currentPreTrackingSeconds: 0,
      eventId,
      eventName,
      eventDate,
      items: liveItems,
      activeItemIndex: 0,
      activeItemPath: [0],
      status: 'UPCOMING',
      itemElapsedSeconds: 0,
      itemGraceGrantedSeconds: 0,
      itemGraceElapsedSeconds: 0,
      isPaused: false,
      totalEventElapsedSeconds: 0,
      lastTickTimestamp: Date.now(),
      runMode,
      scheduleMode: 'continue',
      plannedStartTimestamp: window.startAt?.getTime(),
      targetEndTimestamp: window.targetAt?.getTime(),
      latestEndTimestamp: window.latestAt?.getTime(),
      soundMode: soundMode ?? 'bell_only',
      bellTone: bellTone ?? this.settings.bellTone ?? 'mechanical_ringer',
      voiceMode: voiceMode ?? 'tts',
      overrideLogs: [],
      completedSegmentRecords: [],
      timeUpAnnounced: false, timeUpIncludedNext: false,
      timeUpWarningBellTriggered: false,
      timeUpHoldElapsedSeconds: 0,
      timeUpHoldTargetSeconds: this.settings.continuousTimeUpHoldSeconds ?? 5,
      isFinalHold: false,
      isEmergencyMode: false,
      emergencyAwaitingNext: false
    };

    this.session = newSession;
    this.resetTimeUpAnnouncement();
    this.claimLeadership();

    this.notify();
    return newSession;
  }

  public restoreSession(session: ActiveEventSession): void {
    this.stopInterval();
    // Sessions saved before run modes existed follow the current default.
    this.session = {
      ...(JSON.parse(JSON.stringify(session)) as ActiveEventSession),
      sessionId: session.sessionId || `restored-${session.eventId}-${session.startedAtTimestamp || Date.now()}`,
      runMode: session.runMode ?? this.settings.defaultRunMode ?? 'continuous',
      soundMode: session.soundMode ?? 'bell_only',
      bellTone: session.bellTone ?? this.settings.bellTone ?? 'mechanical_ringer',
      voiceMode: session.voiceMode ?? 'tts',
      scheduleMode: String(session.scheduleMode) === 'compress' ? 'rebalance' : (session.scheduleMode ?? 'continue'),
      overrideLogs: Array.isArray(session.overrideLogs) ? session.overrideLogs : [],
      completedSegmentRecords: Array.isArray(session.completedSegmentRecords) ? session.completedSegmentRecords : [],
      itemGraceGrantedSeconds: session.itemGraceGrantedSeconds ?? 0,
      itemGraceElapsedSeconds: session.itemGraceElapsedSeconds ?? 0,
      itemElapsedSeconds: session.itemElapsedSeconds ?? 0,
      activeItemIndex: session.activeItemIndex ?? 0,
      lastTickTimestamp: session.lastTickTimestamp ?? Date.now(),
      timeUpWarningBellTriggered: session.timeUpWarningBellTriggered ?? false,
      timeUpHoldElapsedSeconds: session.timeUpHoldElapsedSeconds ?? 0,
      timeUpHoldTargetSeconds: session.timeUpHoldTargetSeconds ?? (this.settings.continuousTimeUpHoldSeconds ?? 5),
      isFinalHold: Boolean(session.isFinalHold),
      isEmergencyMode: Boolean(session.isEmergencyMode),
      emergencyAwaitingNext: Boolean(session.emergencyAwaitingNext),
      emergencyAwaitingSetup: Boolean(session.emergencyAwaitingSetup),
      emergencyLoopEnabled: Boolean(session.emergencyLoopEnabled),
      emergencyLoopMode: session.emergencyLoopMode || 'approval',
      emergencyLoopDurationSeconds: session.emergencyLoopDurationSeconds,
      emergencyLoopGroupId: session.emergencyLoopGroupId,
      emergencyLoopTurnNumber: session.emergencyLoopTurnNumber,
      emergencyQueuedItems: Array.isArray(session.emergencyQueuedItems) ? session.emergencyQueuedItems : undefined
    };
    this.flattenedItems = flattenProgrammeTree(this.session.items);
    this.session.timeUpAnnounced = session.timeUpAnnounced ?? this.hasCurrentSegmentEnded();
    this.timeUpAlarmTriggered = this.session.timeUpAnnounced;
    this.settings = StorageService.getSettings();
    this.updateSettings(this.settings);
    this.claimLeadership();

    // If was active, restart interval
    if (this.session.status === 'ACTIVE' || this.session.status === 'WARNING' || this.session.status === 'TIME_UP' || this.session.status === 'GRACE') {
      if (!this.session.isPaused) {
        this.startInterval();
      }
    }
    this.notify();
  }

  public getSession(): ActiveEventSession | null {
    return this.session;
  }

  public getFlattenedItems(): FlattenedItem[] {
    return this.flattenedItems;
  }

  public getCurrentItem(): FlattenedItem | undefined {
    if (!this.session) return undefined;
    return this.flattenedItems[this.session.activeItemIndex];
  }

  public getNextItem(): FlattenedItem | undefined {
    if (!this.session) return undefined;
    return this.flattenedItems[this.session.activeItemIndex + 1];
  }

  public dispose(): void {
    this.stopInterval();
    this.subscribers = [];
    SpeechEngine.stop();
  }

  public discardActiveSession(): void {
    this.stopInterval();
    AudioEngine.stopAllRecordedAudio();
    SpeechEngine.stop();
    this.session = null;
    this.flattenedItems = [];
    StorageService.clearActiveSession();
    DisplaySync.clearRelayState();

    if (this.leaderChannel) {
      try {
        this.leaderChannel.postMessage({
          type: 'SESSION_DISCARDED',
          hostInstanceId: this.hostInstanceId,
          epoch: Date.now()
        });
      } catch {}
    }

    this.subscribers.forEach(s => s(null as any));
    DisplaySync.broadcast({
      type: 'SYNC_STATE',
      eventTitle: 'TIMEFLOW',
      currentSegmentName: 'Programme Idle',
      currentSegmentType: 'segment',
      timerStatus: 'UPCOMING',
      remainingSeconds: 0,
      graceRemainingSeconds: 0,
      plannedDurationSeconds: 0,
      elapsedSeconds: 0,
      overtimeSeconds: 0,
      usedSeconds: 0,
      eventClockTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }),
      displayMode: 'programme',
      upcomingSegments: [],
      scheduleHealth: { status: 'on_schedule', diffSeconds: 0 },
      alarmIntensity: this.settings.alarmIntensity,
      obsLowerThirdConfig: this.settings.obsLowerThird,
      displayAppearance: this.settings.displayAppearance,
      obsTimerConfig: this.settings.obsTimer,
      broadcastTimestamp: Date.now(),
      hostInstanceId: this.hostInstanceId
    });
  }

  // --- ACTIONS ---

  public startEvent(): void {
    if (!this.session) return;
    const now = Date.now();
    this.session.startedAtTimestamp = now;
    this.session.itemStartedAtTimestamp = now;
    this.session.lastTickTimestamp = now;
    this.session.status = 'ACTIVE';
    this.session.isPaused = false;

    this.resetTimeUpAnnouncement();
    if (this.hasCurrentSegmentEnded()) {
      this.session.status = 'TIME_UP';
      this.session.timeUpAnnounced = true;
      this.timeUpAlarmTriggered = true; // do not replay an alarm that ended before tracking
    }
    this.claimLeadership();

    this.startInterval();
    this.notify();
  }

  public pauseTimer(): void {
    if (!this.session || this.session.isPaused) return;
    this.tick();
    if ((this.session.status as string) === 'COMPLETED') return;
    this.session.isPaused = true;
    this.session.status = 'PAUSED';
    this.session.pausedAtTimestamp = Date.now();
    this.stopInterval();
    this.recordOverride('Pause', 'Timer paused');
    this.notify();
  }

  public holdProgramme(): void {
    if (!this.session) return;
    this.session.isPaused = true;
    this.session.status = 'HOLD';
    this.session.pausedAtTimestamp = Date.now();
    this.stopInterval();
    this.recordOverride('Hold Programme', `Programme held on item: ${this.getCurrentItem()?.name}`);
    this.notify();
  }

  public resumeTimer(): void {
    if (!this.session || !this.session.isPaused) return;
    this.session.isPaused = false;
    this.session.lastTickTimestamp = Date.now();
    this.recordOverride('Resume', 'Timer resumed');

    // Re-evaluate state
    const current = this.getCurrentItem();
    if (current) {
      const planned = current.plannedDuration;
      const elapsed = this.session.itemElapsedSeconds;
      if (elapsed >= planned && this.session.itemGraceElapsedSeconds < this.session.itemGraceGrantedSeconds) {
        this.session.status = 'GRACE';
      } else if (elapsed >= planned) {
        this.session.status = 'TIME_UP';
      } else {
        this.session.status = 'ACTIVE';
      }
    }

    const isImmediateEmergencyLoop = Boolean(
      this.session.isEmergencyMode &&
      this.session.emergencyLoopEnabled &&
      this.session.emergencyLoopMode === 'continuous'
    );
    const holdTarget = isImmediateEmergencyLoop
      ? 0
      : (this.session.timeUpHoldTargetSeconds ?? (this.settings.continuousTimeUpHoldSeconds ?? 5));
    if (
      this.session.runMode === 'continuous' &&
      this.hasCurrentSegmentEnded() &&
      (this.session.timeUpHoldElapsedSeconds ?? 0) >= holdTarget
    ) {
      this.recordSegmentCompletion('completed');
      this.advanceToNextSegment();
      if (this.session.status !== 'COMPLETED') {
        this.startInterval();
      }
      return;
    }

    this.startInterval();
    this.notify();
  }

  public restartCurrentSegment(): void {
    if (!this.session) return;
    const current = this.getCurrentItem();
    this.session.itemElapsedSeconds = 0;
    this.session.currentPreTrackingSeconds = 0;
    this.session.itemGraceGrantedSeconds = 0;
    this.session.itemGraceElapsedSeconds = 0;
    this.session.itemStartedAtTimestamp = Date.now();
    this.session.lastTickTimestamp = Date.now();
    this.session.status = 'ACTIVE';
    this.resetTimeUpAnnouncement(true);

    this.recordOverride('Restart Segment', `Restarted segment: ${current?.name}`);
    if (!this.session.isPaused) {
      this.startInterval();
    }
    this.notify();
  }

  public endEarlyCurrentSegment(): void {
    if (!this.session) return;
    const current = this.getCurrentItem();
    if (!current) return;

    this.recordSegmentCompletion('ended_early');
    this.recordOverride('End Early', `Ended early: ${current.name} at ${this.session.itemElapsedSeconds}s`);
    this.advanceToNextSegment();
  }

  public skipCurrentSegment(): void {
    if (!this.session) return;
    const current = this.getCurrentItem();
    if (!current) return;

    this.recordSegmentCompletion('skipped');
    this.recordOverride('Skip Segment', `Skipped segment: ${current.name}`);
    this.advanceToNextSegment();
  }

  public nextSegment(): void {
    if (!this.session) return;
    this.recordSegmentCompletion('completed');
    this.advanceToNextSegment();
  }

  public jumpToSegment(index: number): void {
    if (!this.session || index < 0 || index >= this.flattenedItems.length) return;
    const previousName = this.getCurrentItem()?.name;
    const target = this.flattenedItems[index];
    this.recordSegmentCompletion('completed');
    this.session.activeItemIndex = index;
    this.session.itemElapsedSeconds = 0;
    this.session.currentPreTrackingSeconds = 0;
    this.session.itemGraceGrantedSeconds = 0;
    this.session.itemGraceElapsedSeconds = 0;
    this.session.itemStartedAtTimestamp = Date.now();
    this.session.lastTickTimestamp = Date.now();
    this.session.status = this.session.isPaused ? 'PAUSED' : 'ACTIVE';
    this.resetTimeUpAnnouncement();

    this.recordOverride('Jump to Segment', `Jumped to segment: ${target.name}`);
    this.setTransition(previousName || 'Previous activity', target.name);
    this.notify();
  }

  public grantGrace(secondsToAdd: number): void {
    if (!this.session) return;
    const current = this.getCurrentItem();
    this.session.itemGraceGrantedSeconds += secondsToAdd;
    const planned = current?.plannedDuration ?? 0;
    if (this.session.itemElapsedSeconds >= planned && this.session.itemGraceElapsedSeconds < this.session.itemGraceGrantedSeconds) {
      this.session.status = 'GRACE';
      this.resetTimeUpAnnouncement(secondsToAdd > (this.settings.preEndWarningSeconds ?? 10));
      this.session.timeUpAnnounced = false;
      this.session.timeUpIncludedNext = false;
    }

    // Play grace audio
    if (this.settings.graceSound) {
      AudioEngine.playGraceGrantedSound();
    }

    this.recordOverride(
      'Grant Grace',
      `Granted +${Math.round(secondsToAdd / 60)} min grace to ${current?.name}. Total grace: ${this.session.itemGraceGrantedSeconds}s`,
      current?.id
    );

    // If schedule mode is shift, expected schedule moves
    this.notify();
  }

  public adjustItemDuration(secondsDelta: number): void {
    if (!this.session) return;
    const current = this.getCurrentItem();
    if (!current) return;

    // Adjust planned duration or grace depending on state
    if (this.session.status === 'TIME_UP' || this.session.status === 'GRACE') {
      const newGrace = Math.max(0, this.session.itemGraceGrantedSeconds + secondsDelta);
      this.session.itemGraceGrantedSeconds = newGrace;
      if (newGrace > 0) this.session.status = 'GRACE';
      this.recordOverride('Adjust Grace', `Adjusted grace by ${secondsDelta}s on ${current.name}`);
    } else {
      // Adjust remaining by modifying elapsed or planned
      this.setLivePlannedDuration(current.id, Math.max(30, current.plannedDuration + secondsDelta));
      this.recordOverride('Adjust Planned Duration', `Adjusted planned duration by ${secondsDelta}s on ${current.name}`);
    }
    this.notify();
  }

  public emergencyStop(): void {
    if (!this.session) return;
    this.session.status = 'OVERRIDDEN';
    this.session.isPaused = true;
    this.stopInterval();
    SpeechEngine.stop();
    AudioEngine.stopAllRecordedAudio();
    this.recordOverride('Emergency Stop', 'Emergency halt executed by operator.');
    this.notify();
  }

  private requireLiveSession(): ActiveEventSession {
    if (!this.session || this.session.status === 'COMPLETED') throw new Error('No editable live programme is active.');
    return this.session;
  }

  public logRemoteAction(clientName: string, action: string): void {
    this.recordOverride('Phone Remote', `${clientName}: ${action}`);
    this.notify();
  }

  public synchronizeNow(): void {
    if (this.session?.startedAtTimestamp && !this.session.isPaused && this.session.status !== 'COMPLETED') this.tick();
  }

  private setLivePlannedDuration(id: string, seconds: number): void {
    const session = this.requireLiveSession();
    const visit = (items: ProgrammeItem[]): void => items.forEach(item => {
      if (item.id === id) {
        item.sourcePlannedDuration ??= item.plannedDuration;
        item.plannedDuration = seconds;
      }
      if (item.children) visit(item.children);
    });
    visit(session.items);
    const flat = this.flattenedItems.find(item => item.id === id);
    if (flat) { flat.sourcePlannedDuration ??= flat.plannedDuration; flat.plannedDuration = seconds; }
  }

  public getRemainingSeconds(): number {
    if (!this.session) return 0;
    return Math.max(0, (this.getCurrentItem()?.plannedDuration || 0) - this.session.itemElapsedSeconds)
      + Math.max(0, this.session.itemGraceGrantedSeconds - this.session.itemGraceElapsedSeconds);
  }

  public setRemainingTime(seconds: number): void {
    const session = this.requireLiveSession();
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 86400) throw new Error('Remaining time must be 0–86400 whole seconds.');
    const targetId = this.getCurrentItem()?.id;
    if (!session.isPaused && session.status !== 'UPCOMING') this.tick();
    if (session.status === 'COMPLETED') throw new Error('The programme ended before the adjustment could be applied.');
    if (targetId !== this.getCurrentItem()?.id) throw new Error('The activity just changed. Check the new activity before adjusting time.');
    const current = this.getCurrentItem();
    if (!current) throw new Error('The current activity could not be found.');
    const previous = this.getRemainingSeconds();
    this.setLivePlannedDuration(current.id, session.itemElapsedSeconds + seconds);
    session.itemGraceGrantedSeconds = 0;
    session.itemGraceElapsedSeconds = 0;
    session.status = session.isPaused ? 'PAUSED' : seconds === 0 ? 'TIME_UP' : 'ACTIVE';
    // Reset hold / warning state cleanly when adding or setting remaining time
    session.timeUpHoldElapsedSeconds = 0;
    if (seconds > 0) this.resetTimeUpAnnouncement(seconds > (this.settings.preEndWarningSeconds ?? 10));
    this.recordOverride('Set Remaining Time', `${current.name}: ${previous}s → ${seconds}s remaining (live run only).`, current.id);
    this.notify();
  }

  public extendCurrentTime(seconds: number): void {
    if (!Number.isInteger(seconds) || seconds === 0 || Math.abs(seconds) > 7200) throw new Error('Time adjustment must be between −7200 and +7200 seconds.');
    const session = this.requireLiveSession();
    const targetId = this.getCurrentItem()?.id;
    if (!session.isPaused) this.tick();
    if (targetId !== this.getCurrentItem()?.id) throw new Error('The activity just changed. Check it before adding time.');
    this.setRemainingTime(Math.max(0, this.getRemainingSeconds() + seconds));
  }

  public startFromActivity(index: number, elapsedSeconds: number, allowOvertime = false): void {
    const session = this.requireLiveSession();
    if (session.status !== 'UPCOMING') throw new Error('Use Join Activity for an already running programme.');
    this.applyLateJoin(index, elapsedSeconds, allowOvertime);
    this.recordOverride('Late Start', `Starting at ${this.getCurrentItem()?.name}; ${elapsedSeconds}s used before tracking. Saved preset unchanged.`);
    this.notify();
  }

  public joinActivity(index: number, elapsedSeconds: number, allowOvertime = false): void {
    this.requireLiveSession();
    this.validateLateJoin(index, elapsedSeconds, allowOvertime);
    this.recordSegmentCompletion('ended_early');
    const previous = this.getCurrentItem()?.name || 'Previous activity';
    this.applyLateJoin(index, elapsedSeconds, allowOvertime);
    this.setTransition(previous, this.getCurrentItem()!.name);
    this.recordOverride('Join Activity', `Joined ${this.getCurrentItem()?.name} with ${elapsedSeconds}s already used.`);
    this.notify();
  }

  private validateLateJoin(index: number, elapsed: number, allowOvertime = false): void {
    const item = this.flattenedItems[index];
    if (!Number.isInteger(index) || !item) throw new Error('Select an activity from the current running order.');
    if (!Number.isInteger(elapsed) || elapsed < 0 || elapsed > 86400) throw new Error('Time already used must be 0–86400 whole seconds.');
    if (elapsed >= item.plannedDuration && allowOvertime !== true) throw new Error('Time already used must be less than the activity duration unless you explicitly confirm zero/overtime.');
  }

  private applyLateJoin(index: number, elapsed: number, allowOvertime = false): void {
    this.validateLateJoin(index, elapsed, allowOvertime);
    const session = this.requireLiveSession();
    session.preTrackingItemIds = this.flattenedItems.slice(0, index)
      .filter(item => !session.completedSegmentRecords.some(record => record.itemId === item.id)).map(item => item.id);
    session.preTrackingElapsedSeconds = this.flattenedItems.slice(0, index).reduce((sum, item) => sum + item.plannedDuration, 0) + elapsed - session.totalEventElapsedSeconds;
    session.currentPreTrackingSeconds = elapsed;
    session.activeItemIndex = index;
    session.activeItemPath = [index];
    session.itemElapsedSeconds = elapsed;
    session.itemGraceGrantedSeconds = 0;
    session.itemGraceElapsedSeconds = 0;
    session.itemStartedAtTimestamp = Date.now();
    session.lastTickTimestamp = Date.now();
    const alreadyEnded = elapsed >= this.flattenedItems[index].plannedDuration;
    if (session.status !== 'UPCOMING') session.status = session.isPaused ? 'PAUSED' : alreadyEnded ? 'TIME_UP' : 'ACTIVE';
    this.resetTimeUpAnnouncement();
    if (alreadyEnded) { session.timeUpAnnounced = true; this.timeUpAlarmTriggered = true; }
  }

  public insertLiveActivity(input: { anchorId: string; position: 'before' | 'after'; name: string; durationSeconds: number; personInCharge?: string; extendGroup?: boolean }): void {
    const session = this.requireLiveSession();
    const name = input.name?.trim();
    if (!name || name.length > 160) throw new Error('Activity title must be 1–160 characters.');
    if (!Number.isInteger(input.durationSeconds) || input.durationSeconds < 1 || input.durationSeconds > 86400) throw new Error('Activity duration must be 1–86400 seconds.');
    if (!['before', 'after'].includes(input.position)) throw new Error('Choose before or after the selected activity.');
    if ((input.personInCharge || '').length > 120) throw new Error('Person in charge must be at most 120 characters.');
    const anchorIndex = this.flattenedItems.findIndex(item => item.id === input.anchorId);
    if (anchorIndex < session.activeItemIndex || (anchorIndex === session.activeItemIndex && input.position === 'before')) throw new Error('Insert after the current activity or beside an upcoming activity.');
    const currentId = this.getCurrentItem()?.id;
    const nextTree: ProgrammeItem[] = JSON.parse(JSON.stringify(session.items));
    let inserted = false;
    const visit = (items: ProgrammeItem[], parents: ProgrammeItem[]): void => {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.id === input.anchorId) {
          for (const parent of parents) {
            if (!input.extendGroup) throw new Error(`This activity is inside “${parent.name}”. Confirm Extend group allowance to insert without shortening existing activities.`);
            parent.sourcePlannedDuration ??= parent.plannedDuration;
            parent.plannedDuration += input.durationSeconds;
          }
          items.splice(i + (input.position === 'after' ? 1 : 0), 0, {
            id: `live-${Date.now()}-${Math.random().toString(36).slice(2)}`, type: 'segment', name,
            plannedDuration: input.durationSeconds, personInCharge: input.personInCharge?.trim(), isFlexible: false, warningThreshold: 0
          });
          inserted = true;
          return;
        }
        if (item.children) visit(item.children, [...parents, item]);
        if (inserted) return;
      }
    };
    visit(nextTree, []);
    if (!inserted) throw new Error('The insertion position no longer exists. Refresh the running order.');
    session.items = nextTree;
    this.flattenedItems = flattenProgrammeTree(nextTree);
    session.activeItemIndex = this.flattenedItems.findIndex(item => item.id === currentId);
    session.activeItemPath = [session.activeItemIndex];
    this.recordOverride('Insert Activity', `Inserted ${name} (${input.durationSeconds}s), ${input.position} ${input.anchorId}. Live run only.`);
    this.notify();
  }

  public addUpcomingActivityInline(input: { afterItemId?: string; name: string; durationSeconds: number; personInCharge?: string }): void {
    const session = this.requireLiveSession();
    const name = input.name?.trim();
    if (!name || name.length > 160) throw new Error('Activity title must be 1–160 characters.');
    if (!Number.isInteger(input.durationSeconds) || input.durationSeconds < 1 || input.durationSeconds > 86400) {
      throw new Error('Duration must be between 1 second and 24 hours.');
    }
    const newItem: ProgrammeItem = {
      id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'segment',
      name,
      plannedDuration: input.durationSeconds,
      sourcePlannedDuration: input.durationSeconds,
      personInCharge: input.personInCharge?.trim() || undefined,
      isFlexible: true,
      warningThreshold: 0
    };
    const currentId = this.getCurrentItem()?.id;
    const anchorId = input.afterItemId;
    if (anchorId) {
      const anchorRootIdx = session.items.findIndex(item => item.id === anchorId);
      const currentRootIdx = currentId ? session.items.findIndex(item => item.id === currentId) : -1;
      if (anchorRootIdx >= 0 && anchorRootIdx >= currentRootIdx) {
        session.items.splice(anchorRootIdx + 1, 0, newItem);
      } else {
        // Fallback: if anchor is nested or unavailable, append safely after current or at end
        try {
          this.insertLiveActivity({ anchorId, position: 'after', name, durationSeconds: input.durationSeconds, personInCharge: input.personInCharge, extendGroup: true });
          return;
        } catch {
          session.items.push(newItem);
        }
      }
    } else {
      session.items.push(newItem);
    }
    this.flattenedItems = flattenProgrammeTree(session.items);
    if (currentId) {
      session.activeItemIndex = Math.max(0, this.flattenedItems.findIndex(item => item.id === currentId));
      session.activeItemPath = [session.activeItemIndex];
    }
    this.recordOverride('Add Upcoming Activity', `Added "${name}" (${input.durationSeconds}s) below schedule.`);
    this.notify();
  }

  public updateUpcomingItemInline(itemId: string, patch: { name?: string; durationSeconds?: number; personInCharge?: string }): void {
    const session = this.requireLiveSession();
    const targetFlatIdx = this.flattenedItems.findIndex(item => item.id === itemId);
    if (targetFlatIdx <= session.activeItemIndex) {
      throw new Error('Completed and currently live activities are locked and cannot be edited here.');
    }
    const visit = (items: ProgrammeItem[]): boolean => {
      for (const item of items) {
        if (item.id === itemId) {
          if (patch.name !== undefined) {
            const clean = patch.name.trim();
            if (!clean || clean.length > 160) throw new Error('Activity title must be 1–160 characters.');
            item.name = clean;
          }
          if (patch.durationSeconds !== undefined) {
            if (!Number.isInteger(patch.durationSeconds) || patch.durationSeconds < 1 || patch.durationSeconds > 86400) {
              throw new Error('Duration must be between 00:01 and 24 hours.');
            }
            item.plannedDuration = patch.durationSeconds;
            item.sourcePlannedDuration ??= patch.durationSeconds;
          }
          if (patch.personInCharge !== undefined) {
            item.personInCharge = patch.personInCharge.trim().slice(0, 120) || undefined;
          }
          return true;
        }
        if (item.children && visit(item.children)) return true;
      }
      return false;
    };
    if (!visit(session.items)) throw new Error('Upcoming activity not found.');
    this.flattenedItems = flattenProgrammeTree(session.items);
    this.recordOverride('Edit Upcoming Activity', `Updated upcoming item inline.`);
    this.notify();
  }

  public removeUpcomingItemInline(itemId: string): void {
    const session = this.requireLiveSession();
    const targetFlatIdx = this.flattenedItems.findIndex(item => item.id === itemId);
    if (targetFlatIdx <= session.activeItemIndex) {
      throw new Error('Completed and currently live activities are locked.');
    }
    const filterItems = (items: ProgrammeItem[]): ProgrammeItem[] =>
      items
        .filter(it => it.id !== itemId)
        .map(it => (it.children ? { ...it, children: filterItems(it.children) } : it));
    session.items = filterItems(session.items);
    this.flattenedItems = flattenProgrammeTree(session.items);
    this.recordOverride('Remove Upcoming Activity', `Removed upcoming item.`);
    this.notify();
  }

  public reorderUpcomingItemsInline(fromId: string, toId: string): void {
    const session = this.requireLiveSession();
    if (fromId === toId) return;
    const flatFrom = this.flattenedItems.findIndex(item => item.id === fromId);
    const flatTo = this.flattenedItems.findIndex(item => item.id === toId);
    if (flatFrom <= session.activeItemIndex || flatTo <= session.activeItemIndex) {
      throw new Error('Completed and currently live activities are locked.');
    }
    const fromIdx = session.items.findIndex(it => it.id === fromId);
    const toIdx = session.items.findIndex(it => it.id === toId);
    if (fromIdx >= 0 && toIdx >= 0) {
      const [moved] = session.items.splice(fromIdx, 1);
      session.items.splice(toIdx, 0, moved);
      this.flattenedItems = flattenProgrammeTree(session.items);
      this.recordOverride('Reorder Upcoming Activities', `Moved "${moved.name}".`);
      this.notify();
    }
  }

  public completeEvent(): void {
    if (!this.session || this.session.status === 'COMPLETED') return;
    const current = this.getCurrentItem();
    const isUnstartedEmergencyStandby = Boolean(
      this.session.isEmergencyMode &&
      this.session.emergencyAwaitingSetup &&
      this.session.itemElapsedSeconds === 0 &&
      current &&
      current.plannedDuration === 0
    );
    if (isUnstartedEmergencyStandby) {
      if (this.session.completedSegmentRecords.length > 0) {
        this.session.items.splice(this.session.activeItemIndex, 1);
        this.flattenedItems = flattenProgrammeTree(this.session.items);
        this.session.activeItemIndex = Math.max(0, this.flattenedItems.length - 1);
      }
    } else {
      this.recordSegmentCompletion('completed');
    }
    this.finalizeEvent(true);
  }

  public initEmergencyEvent(input: {
    eventName: string;
    eventDate?: string;
    firstActivityName: string;
    durationSeconds: number;
    personInCharge?: string;
    queuedItems?: ProgrammeItem[];
    soundMode?: PerEventSoundMode;
    bellTone?: BellTone;
    voiceMode?: PerEventVoiceMode;
  }): ActiveEventSession {
    const cleanTitle = input.eventName.trim() || `Live Emergency Event (${new Date().toLocaleDateString()})`;
    const firstName = input.firstActivityName.trim();
    if (!firstName || firstName.length > 160) throw new Error('Activity title is required (1-160 characters).');
    if (!Number.isInteger(input.durationSeconds) || input.durationSeconds < 1 || input.durationSeconds > 86400) {
      throw new Error('Activity duration must be between 1 second and 24 hours.');
    }
    const firstItem: ProgrammeItem = {
      id: `emg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'segment',
      name: firstName,
      plannedDuration: input.durationSeconds,
      sourcePlannedDuration: input.durationSeconds,
      personInCharge: input.personInCharge?.trim() || undefined,
      isFlexible: true,
      warningThreshold: 0
    };
    const dateKey = input.eventDate || new Date().toISOString().slice(0, 10);
    const session = this.initEvent(
      `emergency-${Date.now()}`,
      cleanTitle,
      dateKey,
      [firstItem],
      'approval',
      input.soundMode ?? 'bell_only',
      input.bellTone ?? this.settings.bellTone ?? 'timeflow_hand_bell',
      input.voiceMode ?? 'tts'
    );
    session.isEmergencyMode = true;
    session.emergencyAwaitingNext = false;
    session.emergencyAwaitingSetup = false;
    session.emergencyLoopEnabled = false;
    session.emergencyLoopMode = 'approval';
    session.emergencyLoopDurationSeconds = input.durationSeconds;
    session.emergencyQueuedItems = Array.isArray(input.queuedItems) ? structuredClone(input.queuedItems) : [];
    this.startEvent();
    return session;
  }

  public openEmergencyStandby(presetSeconds = 0): ActiveEventSession {
    const cleanSeconds = Math.max(0, Math.min(86400, Math.floor(presetSeconds)));
    const firstItem: ProgrammeItem = {
      id: `emg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'segment',
      name: 'Live Session',
      plannedDuration: cleanSeconds,
      sourcePlannedDuration: cleanSeconds,
      isFlexible: true,
      warningThreshold: 0
    };
    const dateKey = new Date().toISOString().slice(0, 10);
    const session = this.initEvent(
      `emergency-${Date.now()}`,
      'Emergency Live Event',
      dateKey,
      [firstItem],
      'approval',
      'bell_only',
      this.settings.bellTone ?? 'timeflow_hand_bell',
      'tts'
    );
    session.status = 'PAUSED';
    session.isPaused = true;
    session.isEmergencyMode = true;
    session.emergencyAwaitingSetup = true;
    session.emergencyAwaitingNext = false;
    session.emergencyLoopEnabled = false;
    session.emergencyLoopMode = 'approval';
    session.emergencyLoopDurationSeconds = cleanSeconds;
    session.emergencyLoopTurnNumber = 1;
    session.emergencyQueuedItems = [];
    this.stopInterval();
    this.notify();
    return session;
  }

  public setEmergencySetupDuration(seconds: number): void {
    const session = this.requireLiveSession();
    if (!session.isEmergencyMode) throw new Error('Emergency mode is not active.');
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 86400) {
      throw new Error('Duration must be between 00:00 and 24 hours.');
    }
    const current = this.getCurrentItem();
    if (!current) return;
    current.plannedDuration = seconds;
    current.sourcePlannedDuration = seconds;
    const rawItem = session.items[session.activeItemIndex];
    if (rawItem) {
      rawItem.plannedDuration = seconds;
      rawItem.sourcePlannedDuration = seconds;
    }
    session.itemElapsedSeconds = 0;
    session.itemGraceGrantedSeconds = 0;
    session.itemGraceElapsedSeconds = 0;
    session.emergencyLoopDurationSeconds = seconds;
    this.resetTimeUpAnnouncement(true);
    this.notify();
  }

  public startEmergencySetupCountdown(): void {
    const session = this.requireLiveSession();
    const current = this.getCurrentItem();
    if (!current || current.plannedDuration <= 0) {
      throw new Error('Set at least 00:01 before starting the countdown.');
    }
    session.emergencyAwaitingSetup = false;
    session.isPaused = false;
    session.status = 'ACTIVE';
    session.startedAtTimestamp ??= Date.now();
    session.itemStartedAtTimestamp = Date.now();
    session.lastTickTimestamp = Date.now();
    if (!session.emergencyLoopDurationSeconds || session.emergencyLoopDurationSeconds <= 0) {
      session.emergencyLoopDurationSeconds = current.plannedDuration;
    }
    this.resetTimeUpAnnouncement(true);
    this.startInterval();
    this.notify();
  }

  public updateEmergencyMetadata(input: { eventName?: string; segmentName?: string; personInCharge?: string }): void {
    const session = this.requireLiveSession();
    if (input.eventName !== undefined) {
      session.eventName = input.eventName.slice(0, 160);
    }
    const current = this.getCurrentItem();
    if (current) {
      if (input.segmentName !== undefined) {
        const clean = input.segmentName.slice(0, 160);
        current.name = clean;
        const raw = session.items[session.activeItemIndex];
        if (raw) raw.name = clean;
      }
      if (input.personInCharge !== undefined) {
        const cleanPerson = input.personInCharge.trim().slice(0, 120) || undefined;
        current.personInCharge = cleanPerson;
        const raw = session.items[session.activeItemIndex];
        if (raw) raw.personInCharge = cleanPerson;
      }
    }
    this.notify();
  }

  public configureEmergencyLoop(input: { enabled: boolean; mode?: 'approval' | 'continuous' }): void {
    const session = this.requireLiveSession();
    const current = this.getCurrentItem();
    const nextMode = input.mode ?? session.emergencyLoopMode ?? 'approval';
    const turningOn = input.enabled && !session.emergencyLoopEnabled;
    session.emergencyLoopEnabled = input.enabled;
    session.emergencyLoopMode = nextMode;
    if (input.enabled) {
      if (turningOn || !session.emergencyLoopGroupId) {
        session.emergencyLoopGroupId = `loop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        session.emergencyLoopTurnNumber = session.emergencyLoopTurnNumber || 1;
      }
      if (!session.emergencyLoopDurationSeconds || session.emergencyLoopDurationSeconds <= 0) {
        session.emergencyLoopDurationSeconds = current?.plannedDuration || 60;
      }
      session.runMode = nextMode === 'continuous' ? 'continuous' : 'approval';
    } else {
      session.runMode = 'approval';
    }
    this.notify();
  }

  public advanceEmergencyLoopTurn(): void {
    const session = this.requireLiveSession();
    if (!session.isEmergencyMode || !session.emergencyLoopEnabled) return;
    const current = this.getCurrentItem();
    const baseName = current?.name?.trim() || 'Looped Session';
    const loopDuration = session.emergencyLoopDurationSeconds && session.emergencyLoopDurationSeconds > 0
      ? session.emergencyLoopDurationSeconds
      : (current?.sourcePlannedDuration ?? current?.plannedDuration ?? 60);

    if (current && (!session.emergencyAwaitingSetup || session.itemElapsedSeconds > 0)) {
      this.recordSegmentCompletion('completed');
    }

    const nextTurn = (session.emergencyLoopTurnNumber || 1) + 1;
    session.emergencyLoopTurnNumber = nextTurn;

    const nextItem: ProgrammeItem = {
      id: `emg-loop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'segment',
      name: baseName,
      plannedDuration: loopDuration,
      sourcePlannedDuration: loopDuration,
      personInCharge: current?.personInCharge,
      isFlexible: true,
      warningThreshold: 0
    };

    const insertIdx = session.activeItemIndex + 1;
    session.items.splice(insertIdx, 0, nextItem);
    this.flattenedItems = flattenProgrammeTree(session.items);

    session.activeItemIndex = insertIdx;
    session.activeItemPath = [insertIdx];
    session.currentPreTrackingSeconds = 0;
    session.itemElapsedSeconds = 0;
    session.itemGraceGrantedSeconds = 0;
    session.itemGraceElapsedSeconds = 0;
    session.itemStartedAtTimestamp = Date.now();
    session.lastTickTimestamp = Date.now();
    session.emergencyAwaitingSetup = false;
    session.isPaused = false;
    session.status = 'ACTIVE';
    this.resetTimeUpAnnouncement(true);
    this.setTransition(`${baseName} (#${nextTurn - 1})`, `${baseName} (#${nextTurn})`);
    this.recordOverride('Emergency Loop Turn', `Started turn #${nextTurn} of "${baseName}" (${loopDuration}s).`);
    this.startInterval();
    this.notify();
  }

  public prepareNextEmergencySetup(nextName = 'Next Session'): void {
    const session = this.requireLiveSession();
    const current = this.getCurrentItem();
    if (current && !session.emergencyAwaitingSetup && (session.itemElapsedSeconds > 0 || session.status === 'TIME_UP')) {
      this.recordSegmentCompletion('completed');
    }
    this.stopInterval();
    const nextItem: ProgrammeItem = {
      id: `emg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'segment',
      name: nextName.trim() || 'Next Session',
      plannedDuration: 0,
      sourcePlannedDuration: 0,
      isFlexible: true,
      warningThreshold: 0
    };
    const insertIdx = session.activeItemIndex + 1;
    session.items.splice(insertIdx, 0, nextItem);
    this.flattenedItems = flattenProgrammeTree(session.items);
    session.activeItemIndex = insertIdx;
    session.activeItemPath = [insertIdx];
    session.currentPreTrackingSeconds = 0;
    session.itemElapsedSeconds = 0;
    session.itemGraceGrantedSeconds = 0;
    session.itemGraceElapsedSeconds = 0;
    session.isPaused = true;
    session.status = 'PAUSED';
    session.emergencyAwaitingSetup = true;
    session.emergencyLoopEnabled = false;
    session.emergencyLoopGroupId = undefined;
    session.emergencyLoopTurnNumber = 1;
    session.emergencyLoopDurationSeconds = 0;
    session.runMode = 'approval';
    this.resetTimeUpAnnouncement(true);
    this.notify();
  }

  public startNextEmergencyActivity(input: {
    name: string;
    durationSeconds: number;
    personInCharge?: string;
    sourceItemId?: string;
  }): void {
    const session = this.requireLiveSession();
    const cleanName = input.name.trim();
    if (!cleanName || cleanName.length > 160) throw new Error('Activity title is required (1-160 characters).');
    if (!Number.isInteger(input.durationSeconds) || input.durationSeconds < 1 || input.durationSeconds > 86400) {
      throw new Error('Duration must be between 1 second and 24 hours.');
    }

    const previous = this.getCurrentItem();
    if (previous) {
      this.recordSegmentCompletion('completed');
    }

    const nextItem: ProgrammeItem = {
      id: `emg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'segment',
      name: cleanName,
      plannedDuration: input.durationSeconds,
      sourcePlannedDuration: input.durationSeconds,
      personInCharge: input.personInCharge?.trim() || undefined,
      isFlexible: true,
      warningThreshold: 0
    };

    const insertIdx = session.activeItemIndex + 1;
    session.items.splice(insertIdx, 0, nextItem);
    this.flattenedItems = flattenProgrammeTree(session.items);
    if (input.sourceItemId && Array.isArray(session.emergencyQueuedItems)) {
      session.emergencyQueuedItems = session.emergencyQueuedItems.filter(q => q.id !== input.sourceItemId);
    }

    session.activeItemIndex = insertIdx;
    session.activeItemPath = [insertIdx];
    session.currentPreTrackingSeconds = 0;
    session.itemElapsedSeconds = 0;
    session.itemGraceGrantedSeconds = 0;
    session.itemGraceElapsedSeconds = 0;
    session.itemStartedAtTimestamp = Date.now();
    session.lastTickTimestamp = Date.now();
    session.isPaused = false;
    session.status = 'ACTIVE';
    session.emergencyAwaitingNext = false;
    session.emergencyAwaitingSetup = false;
    session.emergencyLoopDurationSeconds = input.durationSeconds;
    this.resetTimeUpAnnouncement(true);
    this.setTransition(previous?.name || 'Previous activity', nextItem.name);
    this.recordOverride('Emergency Next Activity', `Started "${nextItem.name}" (${input.durationSeconds}s).`);
    this.startInterval();
    this.notify();
  }

  public dismissEndHold(): void {
    if (!this.session) return;
    this.session.isFinalHold = false;
    this.stopInterval();
    this.notify();
  }

  private finalizeEvent(enterFinalHold = true): void {
    if (!this.session || (this.session.status === 'COMPLETED' && !this.session.isFinalHold)) return;
    this.session.status = 'COMPLETED';
    this.session.isPaused = true;
    this.session.isFinalHold = enterFinalHold;
    this.session.emergencyAwaitingNext = false;
    this.stopInterval();

    // Persist final event history record
    const plannedTotal = this.flattenedItems.reduce((sum, item) => sum + (item.sourcePlannedDuration ?? item.plannedDuration), 0);
    const actualTotal = this.session.completedSegmentRecords.reduce((sum, r) => sum + r.actualDuration, 0);
    const totalGrace = this.session.completedSegmentRecords.reduce((sum, r) => sum + r.graceGranted, 0);
    const totalApprovalExtraTime = this.session.completedSegmentRecords.reduce(
      (sum, r) => sum + (r.approvalExtraTime || 0),
      0
    );
    const totalExtraTimeUsed = this.session.completedSegmentRecords.reduce(
      (sum, r) => sum + (r.extraTimeUsed || Math.max(0, r.difference)),
      0
    );

    StorageService.saveHistoryRecord({
      id: `record-${Date.now()}`,
      eventId: this.session.eventId,
      eventName: this.session.eventName,
      startedAt: new Date(this.session.startedAtTimestamp || Date.now()).toISOString(),
      endedAt: new Date().toISOString(),
      plannedTotalDuration: plannedTotal,
      actualTotalDuration: actualTotal,
      preTrackingElapsedSeconds: this.session.preTrackingElapsedSeconds || 0,
      preTrackingItemNames: this.flattenedItems.filter(item => this.session!.preTrackingItemIds?.includes(item.id)).map(item => item.name),
      difference: actualTotal + (this.session.preTrackingElapsedSeconds || 0) - plannedTotal,
      totalGraceGranted: totalGrace,
      totalApprovalExtraTime,
      totalExtraTimeUsed,
      segmentRecords: [...this.session.completedSegmentRecords],
      overrideLogs: [...this.session.overrideLogs]
    });

    this.notify();
  }

  public setRunMode(mode: RunMode): void {
    if (!this.session || this.session.runMode === mode) return;
    this.session.runMode = mode;
    this.recordOverride(
      'Run Mode Changed',
      mode === 'continuous'
        ? 'Switched to Continuous mode. Timed segments will advance automatically.'
        : 'Switched to Approval mode. Time-up will wait for operator approval.'
    );

    if (mode === 'continuous' && !this.session.isPaused && this.hasCurrentSegmentEnded()) {
      this.recordSegmentCompletion('completed');
      this.advanceToNextSegment();
      return;
    }

    this.notify();
  }

  public setScheduleMode(mode: ScheduleMode): void {
    if (!this.session) return;
    if (mode !== 'continue') throw new Error('Choose a new finish time or preview Rebalance before applying this policy.');
    this.session.scheduleMode = mode;
    this.recordOverride('Schedule Mode Changed', `Switched schedule mode to: ${mode}`);
    this.notify();
  }

  public getDeadlineStatus(): { targetAt: number; latestAt?: number; projectedAt: number; lateSeconds: number } | null {
    if (!this.session?.targetEndTimestamp) return null;
    const projectedAt = this.calculateExpectedFinishTime().getTime();
    return { targetAt: this.session.targetEndTimestamp, latestAt: this.session.latestEndTimestamp,
      projectedAt, lateSeconds: Math.max(0, Math.ceil((projectedAt - this.session.targetEndTimestamp) / 1000)) };
  }

  public shiftTarget(newTimestamp: number): void {
    const session = this.requireLiveSession();
    if (!Number.isFinite(newTimestamp) || !Number.isInteger(newTimestamp)) throw new Error('Enter a valid new finish clock.');
    if (!session.targetEndTimestamp) throw new Error('Set a target end in the event before shifting it.');
    if (newTimestamp <= session.targetEndTimestamp) throw new Error('Shift must move the target later. Use Rebalance to finish earlier.');
    if (session.latestEndTimestamp && newTimestamp > session.latestEndTimestamp) throw new Error('New target exceeds the latest acceptable end.');
    const oldTarget = session.targetEndTimestamp;
    session.targetEndTimestamp = newTimestamp;
    session.scheduleMode = 'shift';
    this.recordOverride('Target Shifted', `${new Date(oldTarget).toLocaleTimeString()} → ${new Date(newTimestamp).toLocaleTimeString()}. All activity allowances kept.`);
    this.notify();
  }

  public getDeadlineRebalance(useLatest = false) {
    const session = this.requireLiveSession();
    const deadline = useLatest ? session.latestEndTimestamp : session.targetEndTimestamp;
    if (!deadline) throw new Error(useLatest ? 'No latest acceptable end is set.' : 'Set a target end before rebalancing.');
    return proposeDeadlineRebalance(session.items, session.activeItemIndex, this.getRemainingSeconds(), new Date(deadline), new Date());
  }

  public applyDeadlineRebalance(useLatest = false, expectedItemId?: string, expectedRevision?: number): void {
    const session = this.requireLiveSession();
    if (expectedItemId && expectedItemId !== this.getCurrentItem()?.id || expectedRevision !== undefined && expectedRevision !== session.controlRevision) {
      throw new Error('The live programme changed. Review a fresh Rebalance preview.');
    }
    const proposal = this.getDeadlineRebalance(useLatest);
    if (proposal.requiredSeconds === 0) throw new Error('The programme already fits the chosen finish time.');
    if (proposal.recoveredSeconds === 0) throw new Error('No upcoming flexible activity has reducible time.');
    for (const change of proposal.changes) this.setLivePlannedDuration(change.itemId, change.newSeconds);
    session.scheduleMode = 'rebalance';
    this.recordOverride('Deadline Rebalanced', `Reduced upcoming flexible time by ${proposal.recoveredSeconds}s; ${proposal.shortfallSeconds}s still late. ${useLatest ? 'Latest acceptable end' : 'Target end'} used.`);
    this.notify();
  }

  public editUpcomingProgramme(change: UpcomingProgrammeChange): void {
    const session = this.requireLiveSession();
    if (change.currentItemId !== this.getCurrentItem()?.id || change.expectedRevision !== (session.controlRevision || 0)) throw new Error('The current activity or programme changed. Reopen the editor and review it again.');
    const oldFlat = this.flattenedItems;
    const protectedIds = oldFlat.slice(0, session.activeItemIndex + 1).map(item => item.id);
    const upcoming = oldFlat.slice(session.activeItemIndex + 1);
    const originalIds = new Set(upcoming.map(item => item.id));
    const rows = change.rows;
    if (!Array.isArray(rows) || rows.length > 500 || new Set(rows.map(row => row.id)).size !== rows.length || rows.some(row => !originalIds.has(row.id))) throw new Error('Upcoming activity list is invalid or stale.');
    const byId = new Map(rows.map(row => [row.id, row]));
    const nextTree: ProgrammeItem[] = JSON.parse(JSON.stringify(session.items));
    const editTree = (list: ProgrammeItem[]): ProgrammeItem[] => list.flatMap(item => {
      if (item.children?.length) {
        const children = editTree(item.children);
        return children.length ? [{ ...item, children }] : [];
      }
      const row = byId.get(item.id);
      if (!row) return originalIds.has(item.id) ? [] : [item];
      const name = row.name?.trim();
      const person = row.personInCharge?.trim() || '';
      if (!name || name.length > 160) throw new Error(`Invalid title for activity ${item.id}.`);
      if (typeof row.isFlexible !== 'boolean') throw new Error(`Choose Fixed or Flexible for “${name}”.`);
      if (person.length > 120) throw new Error(`Person in charge is too long for “${name}”.`);
      if (!Number.isInteger(row.durationSeconds) || row.durationSeconds < Math.max(1, item.minDuration ?? 1) || row.durationSeconds > Math.min(86400, item.maxDuration ?? 86400)) throw new Error(`Duration for “${name}” is outside its allowed range.`);
      return [{ ...item, name, personInCharge: person, plannedDuration: row.durationSeconds, isFlexible: row.isFlexible,
        sourcePlannedDuration: item.sourcePlannedDuration ?? item.plannedDuration }];
    });
    let edited = editTree(nextTree);
    const rank = new Map(rows.map((row, index) => [row.id, index]));
    const reorder = (list: ProgrammeItem[]): ProgrammeItem[] => {
      const descendants = list.map(item => item.children?.length ? { ...item, children: reorder(item.children) } : item);
      const leaves = descendants.filter(item => !item.children?.length && rank.has(item.id)).sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
      let index = 0;
      return descendants.map(item => !item.children?.length && rank.has(item.id) ? leaves[index++] : item);
    };
    edited = reorder(edited);
    const validateGroups = (list: ProgrammeItem[]): void => { for (const item of list) if (item.children?.length) {
      const childTotal = item.children.reduce((sum, child) => sum + child.plannedDuration, 0);
      if (childTotal > item.plannedDuration) throw new Error(`“${item.name}” children exceed its group allowance by ${childTotal - item.plannedDuration} seconds.`);
      validateGroups(item.children);
    } };
    validateGroups(edited);
    const nextFlat = flattenProgrammeTree(edited);
    if (nextFlat.slice(0, protectedIds.length).some((item, index) => item.id !== protectedIds[index])) throw new Error('Current and completed activities cannot be changed or moved.');
    if (nextFlat.slice(protectedIds.length).map(item => item.id).join('|') !== rows.map(row => row.id).join('|')) throw new Error('Reorder only upcoming sibling activities within the same group.');
    session.items = edited;
    this.flattenedItems = nextFlat;
    this.recordOverride('Upcoming Programme Edited', `${upcoming.length} upcoming activities reviewed; ${rows.length} remain. Current activity preserved.`);
    this.notify();
  }

  public setEventAudioSettings(audio: {
    soundMode?: PerEventSoundMode;
    bellTone?: BellTone;
    voiceMode?: PerEventVoiceMode;
  }): void {
    if (!this.session) return;
    if (audio.soundMode !== undefined) this.session.soundMode = audio.soundMode;
    if (audio.bellTone !== undefined) this.session.bellTone = audio.bellTone;
    if (audio.voiceMode !== undefined) this.session.voiceMode = audio.voiceMode;

    const soundDesc = audio.soundMode ? `Sound: ${audio.soundMode.toUpperCase()}` : '';
    const toneDesc = audio.bellTone ? `Bell Tone: ${audio.bellTone.replace('_', ' ')}` : '';
    const voiceDesc = audio.voiceMode ? `Voice: ${audio.voiceMode.toUpperCase()}` : '';
    const details = [soundDesc, toneDesc, voiceDesc].filter(Boolean).join(' · ');

    this.recordOverride('Audio Settings Changed', details || 'Updated general event audio settings');
    this.notify();
  }

  // --- V1.5 SCHEDULE INTELLIGENCE ---

  public calculateScheduleHealth(): { status: 'on_schedule' | 'behind' | 'ahead'; diffSeconds: number } {
    if (!this.session) return { status: 'on_schedule', diffSeconds: 0 };
    
    // Sum planned duration of all completed items + planned portion of current item
    let plannedExpectedElapsed = 0;
    for (let i = 0; i < this.session.activeItemIndex; i++) {
      plannedExpectedElapsed += this.flattenedItems[i].plannedDuration;
    }
    const current = this.getCurrentItem();
    if (current) {
      plannedExpectedElapsed += Math.min(current.plannedDuration, this.session.itemElapsedSeconds);
    }

    // Actual total elapsed
    const actualElapsed = this.session.totalEventElapsedSeconds + (this.session.preTrackingElapsedSeconds || 0);
    const diff = actualElapsed - plannedExpectedElapsed; // positive = behind, negative = ahead

    if (Math.abs(diff) <= 30) {
      return { status: 'on_schedule', diffSeconds: diff };
    } else if (diff > 30) {
      return { status: 'behind', diffSeconds: diff };
    } else {
      return { status: 'ahead', diffSeconds: diff };
    }
  }

  public calculateExpectedFinishTime(): Date {
    if (!this.session) return new Date();
    const remainingPlannedSeconds = this.flattenedItems
      .slice(this.session.activeItemIndex + 1)
      .reduce((sum, item) => sum + item.plannedDuration, 0);

    const current = this.getCurrentItem();
    let currentRemaining = 0;
    if (current) {
      const plannedRemaining = Math.max(0, current.plannedDuration - this.session.itemElapsedSeconds);
      const graceRemaining = Math.max(0, this.session.itemGraceGrantedSeconds - this.session.itemGraceElapsedSeconds);
      currentRemaining = plannedRemaining + graceRemaining;
    }

    const totalRemaining = remainingPlannedSeconds + currentRemaining;
    return new Date(Date.now() + totalRemaining * 1000);
  }

  public getRecoveryProposal(): RecoveryProposal | null {
    if (!this.session) return null;
    const health = this.calculateScheduleHealth();
    if (health.status !== 'behind' || health.diffSeconds < 60) {
      return null;
    }

    const delaySeconds = health.diffSeconds;
    // Find upcoming flexible items
    const flexibleUpcoming = this.flattenedItems
      .slice(this.session.activeItemIndex + 1)
      .filter(item => item.isFlexible && item.plannedDuration > 60);

    if (flexibleUpcoming.length === 0) return null;

    const totalFlexiblePool = flexibleUpcoming.reduce((sum, item) => sum + (item.plannedDuration - 60), 0);
    const targetReduction = Math.min(delaySeconds, totalFlexiblePool);

    if (targetReduction <= 0) return null;

    // Distribute reduction proportionally
    const proposals = flexibleUpcoming.map(item => {
      const maxItemReduction = item.plannedDuration - 60; // keep at least 60s
      const proportion = maxItemReduction / totalFlexiblePool;
      const reduction = Math.round(targetReduction * proportion);
      return {
        itemId: item.id,
        name: item.name,
        originalPlanned: item.plannedDuration,
        recommendedPlanned: item.plannedDuration - reduction,
        reductionSeconds: reduction
      };
    });

    return {
      totalDelaySeconds: delaySeconds,
      recoverableSeconds: targetReduction,
      proposals
    };
  }

  public applyRecoveryProposal(proposal: RecoveryProposal): void {
    if (!this.session) return;
    for (const p of proposal.proposals) {
      const item = this.flattenedItems.find(i => i.id === p.itemId);
      if (item) {
        this.setLivePlannedDuration(item.id, p.recommendedPlanned);
      }
    }
    this.recordOverride(
      'Schedule Recovery Applied',
      `Recovered ${Math.round(proposal.recoverableSeconds / 60)} minutes across ${proposal.proposals.length} flexible segments.`
    );
    this.notify();
  }

  // --- INTERNAL TICK & ADVANCE ---

  private resetClockObservation(): void {
    this.lastWallObservation = Date.now();
    this.lastMonotonicObservation = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : null;
    this.lastTimezoneOffset = new Date().getTimezoneOffset();
  }

  private startInterval(): void {
    this.stopInterval();
    this.resetClockObservation();
    // A dedicated worker avoids Chromium's minute-level background-tab timer
    // throttling. The engine still derives elapsed time from timestamps, so a
    // delayed pulse cannot make the event clock drift.
    if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      try {
        const source = 'setInterval(() => postMessage(Date.now()), 250);';
        this.timerWorkerUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        this.timerWorker = new Worker(this.timerWorkerUrl);
        this.timerWorker.onmessage = () => this.tick();
        this.timerWorker.onerror = (event) => {
          console.error('TIMEFLOW timer worker failed; switching to window timer:', event.message);
          this.timerWorker?.terminate();
          this.timerWorker = null;
          if (this.timerWorkerUrl) URL.revokeObjectURL(this.timerWorkerUrl);
          this.timerWorkerUrl = null;
          if (this.intervalId === null) {
            this.intervalId = window.setInterval(() => this.tick(), 250);
          }
        };
        return;
      } catch (error) {
        console.error('TIMEFLOW could not start the reliable timer worker:', error);
      }
    }
    this.intervalId = window.setInterval(() => this.tick(), 250);
  }

  private stopInterval(): void {
    if (this.timerWorker) {
      this.timerWorker.terminate();
      this.timerWorker = null;
    }
    if (this.timerWorkerUrl) {
      URL.revokeObjectURL(this.timerWorkerUrl);
      this.timerWorkerUrl = null;
    }
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private tick(): void {
    if (!this.session || this.session.isPaused || this.session.status === 'COMPLETED') {
      return;
    }

    const now = Date.now();
    const monotonic = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : null;
    const timezoneOffset = new Date(now).getTimezoneOffset();
    const offsetChanged = this.lastTimezoneOffset !== null && timezoneOffset !== this.lastTimezoneOffset;
    if (monotonic !== null && this.lastMonotonicObservation !== null && this.lastWallObservation !== null) {
      const wallDelta = now - this.lastWallObservation;
      const monotonicDelta = monotonic - this.lastMonotonicObservation;
      const clockJump = monotonicDelta >= 0 ? wallDelta - monotonicDelta : 0;
      if (Math.abs(clockJump) >= 3000 || offsetChanged) {
        // Preserve the countdown when the OS clock is corrected; the absolute
        // finish deadline may now mean something different and needs review.
        this.session.lastTickTimestamp += Math.round(clockJump);
        const description = Math.abs(clockJump) >= 3000
          ? `Laptop clock changed by approximately ${Math.round(clockJump / 1000)} seconds.`
          : 'Laptop time zone changed.';
        this.session.clockAdjustmentWarning = `${description} Countdown was preserved. Review target and projected finish before continuing.`;
        console.warn('TIMEFLOW live clock adjustment:', this.session.clockAdjustmentWarning);
        this.recordOverride('Laptop Clock Changed', this.session.clockAdjustmentWarning);
      }
    } else if (offsetChanged) {
      this.session.clockAdjustmentWarning = 'Laptop time zone changed. Review target and projected finish.';
      console.warn('TIMEFLOW live clock adjustment:', this.session.clockAdjustmentWarning);
      this.recordOverride('Laptop Time Zone Changed', this.session.clockAdjustmentWarning);
    }
    this.lastWallObservation = now;
    this.lastMonotonicObservation = monotonic;
    this.lastTimezoneOffset = timezoneOffset;
    const deltaSeconds = Math.floor((now - this.session.lastTickTimestamp) / 1000);
    if (deltaSeconds < 1) return;
    this.session.lastTickTimestamp += deltaSeconds * 1000;

    if (this.session.runMode === 'continuous') {
      this.consumeContinuousTime(deltaSeconds, now);
      return;
    }

    this.session.totalEventElapsedSeconds += deltaSeconds;
    const previousItemElapsed = this.session.itemElapsedSeconds;
    this.session.itemElapsedSeconds += deltaSeconds;

    const current = this.getCurrentItem();
    if (!current) return;

    const planned = current.plannedDuration;
    const elapsed = this.session.itemElapsedSeconds;
    const remaining = planned - elapsed;

    // Grace is an extension after planned time. If it is granted after time-up,
    // only time from the grant onward is consumed; earlier overrun is not charged.
    if (elapsed >= planned && this.session.itemGraceElapsedSeconds < this.session.itemGraceGrantedSeconds) {
      const graceDelta = Math.max(0, elapsed - Math.max(planned, previousItemElapsed));
      this.session.itemGraceElapsedSeconds = Math.min(
        this.session.itemGraceGrantedSeconds,
        this.session.itemGraceElapsedSeconds + graceDelta
      );
    }

    // Evaluate state
    if (elapsed >= planned && this.session.itemGraceElapsedSeconds < this.session.itemGraceGrantedSeconds) {
      this.session.status = 'GRACE';
    } else if (remaining <= 0) {
      // If a throttled tick jumped past the pre-end warning boundary cleanly, mark/trigger bell once
      const warningSec = this.settings.preEndWarningSeconds ?? 10;
      if (planned > warningSec && previousItemElapsed <= planned - warningSec && !this.session.timeUpWarningBellTriggered) {
        this.checkPreEndWarningBell(current, 1);
      }
      // Approval mode waits here until the operator advances.
      this.session.status = 'TIME_UP';
      this.handleTimeUpEscalation(now);
    } else {
      this.session.status = 'ACTIVE';
      this.checkPreEndWarningBell(current, remaining);
    }

    this.notify();
  }

  private checkPreEndWarningBell(current: FlattenedItem, remaining: number): void {
    if (!this.session || this.session.isPaused) return;
    const warningSec = this.settings.preEndWarningSeconds ?? 10;
    if (
      warningSec > 0 &&
      current.plannedDuration > warningSec &&
      remaining > 0 &&
      remaining <= warningSec &&
      this.session.itemGraceElapsedSeconds >= this.session.itemGraceGrantedSeconds &&
      !this.session.timeUpWarningBellTriggered
    ) {
      this.session.timeUpWarningBellTriggered = true;
      const soundMode = this.session.soundMode ?? current.soundMode ?? 'bell_only';
      const bellTone = this.session.bellTone ?? current.bellTone ?? this.settings.bellTone;
      const action = current.timeUpAction ?? 'sound_and_voice';
      if (soundMode !== 'off' && this.settings.timeUpSound && ['sound', 'sound_and_voice', 'sound_and_recorded'].includes(action)) {
        AudioEngine.playTimeUpAlarm(this.settings.alarmIntensity, bellTone);
      }
    }
  }

  private consumeContinuousTime(deltaSeconds: number, now: number): void {
    if (!this.session) return;
    const accountedThrough = this.session.lastTickTimestamp;
    let secondsLeft = deltaSeconds;
    let guard = this.flattenedItems.length + 2;
    const isImmediateEmergencyLoop = Boolean(
      this.session.isEmergencyMode &&
      this.session.emergencyLoopEnabled &&
      this.session.emergencyLoopMode === 'continuous'
    );
    const holdTarget = isImmediateEmergencyLoop
      ? 0
      : (this.session.timeUpHoldTargetSeconds ?? (this.settings.continuousTimeUpHoldSeconds ?? 5));

    while (this.session && this.session.status !== 'COMPLETED' && guard-- > 0) {
      const current = this.getCurrentItem();
      if (!current) break;

      const previousElapsed = this.session.itemElapsedSeconds;
      const plannedRemaining = Math.max(0, current.plannedDuration - previousElapsed);
      const graceRemaining = Math.max(0, this.session.itemGraceGrantedSeconds - this.session.itemGraceElapsedSeconds);
      // Grace granted during an overrun is a fresh allowance, not reduced by
      // the overtime that happened before it was granted.
      const untilBoundary = plannedRemaining + graceRemaining;
      const consumed = Math.min(secondsLeft, untilBoundary);

      if (consumed > 0) {
        this.session.itemElapsedSeconds += consumed;
        this.session.totalEventElapsedSeconds += consumed;
        this.session.itemGraceElapsedSeconds = Math.min(
          this.session.itemGraceGrantedSeconds,
          this.session.itemGraceElapsedSeconds + Math.max(0, consumed - plannedRemaining)
        );
        secondsLeft -= consumed;
      }

      if (!this.hasCurrentSegmentEnded()) {
        this.session.status = this.session.itemElapsedSeconds >= current.plannedDuration ? 'GRACE' : 'ACTIVE';
        if (this.session.status === 'ACTIVE') {
          this.checkPreEndWarningBell(current, current.plannedDuration - this.session.itemElapsedSeconds);
        }
        break;
      }

      // Ensure 10s warning bell fires if a catch-up jump skipped straight across planned duration
      const warningSec = this.settings.preEndWarningSeconds ?? 10;
      if (current.plannedDuration > warningSec && previousElapsed <= current.plannedDuration - warningSec && !this.session.timeUpWarningBellTriggered) {
        this.checkPreEndWarningBell(current, 1);
      }

      this.handleTimeUpEscalation(now);

      // Hold in blinking "TIME UP" phase for holdTarget seconds (default 5s) before silently advancing
      const currentHold = this.session.timeUpHoldElapsedSeconds ?? 0;
      if (currentHold < holdTarget) {
        const holdNeeded = holdTarget - currentHold;
        const holdConsumed = Math.min(secondsLeft, holdNeeded);
        this.session.timeUpHoldElapsedSeconds = currentHold + holdConsumed;
        this.session.totalEventElapsedSeconds += holdConsumed;
        secondsLeft -= holdConsumed;

        if ((this.session.timeUpHoldElapsedSeconds ?? 0) < holdTarget) {
          this.session.status = 'TIME_UP';
          break;
        }
      }

      if (this.session.isEmergencyMode && this.session.emergencyLoopEnabled) {
        this.advanceEmergencyLoopTurn();
      } else {
        this.recordSegmentCompletion('completed');
        this.advanceToNextSegment();
      }
      if (!this.session || (this.session.status as string) === 'COMPLETED') return;
      this.session.lastTickTimestamp = accountedThrough;

      // Preserve the real start point when a delayed browser pulse spans more
      // than one programme item.
      this.session.itemStartedAtTimestamp = accountedThrough - secondsLeft * 1000;
      if (secondsLeft <= 0) break;
    }

    if (guard <= 0 && secondsLeft > 0) {
      console.error('TIMEFLOW continuous timer catch-up exceeded the programme safety guard.', {
        secondsLeft,
        activeItemIndex: this.session?.activeItemIndex
      });
    }
    this.notify();
  }

  private handleTimeUpEscalation(_now: number): void {
    if (this.timeUpAlarmTriggered) return;
    this.timeUpAlarmTriggered = true;
    if (this.session) this.session.timeUpAnnounced = true;
    const current = this.getCurrentItem();
    if (current) this.triggerSegmentTimeUp(current);
  }

  private resetTimeUpAnnouncement(resetWarningBell = true): void {
    this.timeUpAlarmTriggered = false;
    if (this.session) {
      this.session.timeUpAnnounced = false;
      this.session.timeUpIncludedNext = false;
      this.session.timeUpHoldElapsedSeconds = 0;
      if (resetWarningBell) {
        this.session.timeUpWarningBellTriggered = false;
      }
    }
  }

  private advanceToNextSegment(): void {
    if (!this.session) return;
    const previous = this.getCurrentItem();
    const ended = this.hasCurrentSegmentEnded();
    const voiceMode = this.session.voiceMode ?? previous?.voiceMode ?? 'tts';
    if (ended && !this.timeUpAlarmTriggered) this.handleTimeUpEscalation(Date.now());
    const nextIdx = this.session.activeItemIndex + 1;
    if (nextIdx >= this.flattenedItems.length) { this.finalizeEvent(true); return; }
    const nextItem = this.flattenedItems[nextIdx];
    const announceApprovedStart = ended && !this.session.timeUpIncludedNext && voiceMode !== 'off' && voiceMode !== 'recorded' && this.settings.voiceAnnounceTimeUp;
    this.session.activeItemIndex = nextIdx;
    this.session.controlRevision = (this.session.controlRevision || 0) + 1;
    this.session.currentPreTrackingSeconds = 0;
    this.session.itemElapsedSeconds = 0;
    this.session.itemGraceGrantedSeconds = 0;
    this.session.itemGraceElapsedSeconds = 0;
    this.session.itemStartedAtTimestamp = Date.now();
    this.session.lastTickTimestamp = Date.now();
    this.session.status = this.session.isPaused ? 'PAUSED' : 'ACTIVE';
    this.resetTimeUpAnnouncement(true);
    this.session.timeUpAnnounced = false;
    this.session.timeUpIncludedNext = false;
    this.setTransition(previous?.name || 'Previous activity', nextItem.name);
    if (announceApprovedStart) SpeechEngine.announceSegmentStart(nextItem.name);
    this.notify();
  }

  private setTransition(fromName: string, toName: string): void {
    if (!this.session) return;
    this.session.lastTransition = {
      id: [this.session.eventId, this.session.activeItemIndex, Date.now(), Math.random().toString(36).slice(2, 6)].join(':'),
      fromName, toName, occurredAt: Date.now()
    };
  }

  private triggerSegmentTimeUp(item: FlattenedItem): void {
    const soundMode = this.session?.soundMode ?? item.soundMode ?? 'bell_only';
    const bellTone = this.session?.bellTone ?? item.bellTone ?? this.settings.bellTone;
    const voiceMode = this.session?.voiceMode ?? item.voiceMode ?? 'tts';
    const action = item.timeUpAction ?? 'sound_and_voice';
    // Bell rings ONCE at the start of the final 10s warning; do NOT ring again at 00:00 unless the warning didn't run
    const alreadyRangAtWarning = Boolean(this.session?.timeUpWarningBellTriggered);
    if (!alreadyRangAtWarning && soundMode !== 'off' && this.settings.timeUpSound && ['sound', 'sound_and_voice', 'sound_and_recorded'].includes(action)) {
      AudioEngine.playTimeUpAlarm(this.settings.alarmIntensity, bellTone);
    }
    if (voiceMode === 'off' || !this.settings.voiceAnnounceTimeUp || action === 'display_only' || action === 'sound') return;
    const recording = item.timeUpRecordingId ? StorageService.getRecordingById(item.timeUpRecordingId) : undefined;
    if (recording && (voiceMode === 'recorded' || voiceMode === 'tts_and_recorded' || action === 'recorded' || action === 'sound_and_recorded')) AudioEngine.playAudioDataUri(recording.audioDataUri);
    if (voiceMode !== 'recorded' && action !== 'recorded' && action !== 'sound_and_recorded') {
      const nextName = this.session?.runMode === 'continuous' && this.hasCurrentSegmentEnded() ? this.getNextItem()?.name : undefined;
      if (this.session) this.session.timeUpIncludedNext = Boolean(nextName);
      SpeechEngine.announceTimeUp(buildTimeUpAnnouncement(item.name, nextName));
    }
  }

  private hasCurrentSegmentEnded(): boolean {
    if (!this.session) return false;
    const current = this.getCurrentItem();
    if (!current) return false;
    return this.session.itemElapsedSeconds >= current.plannedDuration
      && this.session.itemGraceElapsedSeconds >= this.session.itemGraceGrantedSeconds;
  }

  private recordSegmentCompletion(status: 'completed' | 'skipped' | 'ended_early'): void {
    if (!this.session) return;
    const current = this.getCurrentItem();
    if (!current) return;

    const preTrackingSeconds = this.session.currentPreTrackingSeconds || 0;
    const accountedDurationSeconds = this.session.itemElapsedSeconds;
    const actualDuration = Math.max(0, accountedDurationSeconds - preTrackingSeconds);
    const plannedDuration = current.sourcePlannedDuration ?? current.plannedDuration;
    const difference = accountedDurationSeconds - plannedDuration;
    const isApprovalMode = this.session.runMode === 'approval';
    const extraTimeUsed = Math.max(0, difference);
    const approvalExtraTime = isApprovalMode ? extraTimeUsed : 0;

    const isEmergencyLoop = Boolean(this.session.isEmergencyMode && this.session.emergencyLoopEnabled);
    const displayName = isEmergencyLoop && !current.name.trim()
      ? `Looped Session`
      : current.name.trim() || `Activity #${this.session.completedSegmentRecords.length + 1}`;

    const record: SegmentPerformanceRecord = {
      itemId: current.id,
      name: displayName,
      type: current.type,
      plannedDuration,
      actualDuration,
      preTrackingSeconds, accountedDurationSeconds,
      difference,
      graceGranted: this.session.itemGraceGrantedSeconds,
      startedAt: new Date(this.session.itemStartedAtTimestamp || Date.now()).toISOString(),
      endedAt: new Date().toISOString(),
      status,
      speakerName: current.speaker?.name,
      approvalExtraTime,
      extraTimeUsed,
      wasApproved: isApprovalMode,
      loopGroupId: isEmergencyLoop ? this.session.emergencyLoopGroupId : undefined,
      loopTurnNumber: isEmergencyLoop ? (this.session.emergencyLoopTurnNumber || 1) : undefined
    };

    this.session.completedSegmentRecords.push(record);

    if (isApprovalMode && approvalExtraTime > 0) {
      this.recordOverride(
        'Approval Extra Time Recorded',
        `Approval mode extra time recorded for "${current.name}": +${approvalExtraTime}s (${Math.floor(approvalExtraTime / 60)}m ${approvalExtraTime % 60}s). Added to event report.`,
        current.id
      );
    }
  }

  private recordOverride(action: string, details: string, itemId?: string): void {
    if (!this.session) return;
    this.session.controlRevision = (this.session.controlRevision || 0) + 1;
    const log: AdminOverrideLog = {
      id: `override-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      action,
      details,
      itemId
    };
    if (!Array.isArray(this.session.overrideLogs)) {
      this.session.overrideLogs = [];
    }
    this.session.overrideLogs.unshift(log);
  }

  private broadcastDisplayState(): void {
    if (!this.session) {
      DisplaySync.broadcast({
        type: 'SYNC_STATE', eventTitle: 'TIMEFLOW', currentSegmentName: 'Programme Idle', currentSegmentType: 'segment',
        timerStatus: 'UPCOMING', remainingSeconds: 0, graceRemainingSeconds: 0, plannedDurationSeconds: 0, elapsedSeconds: 0,
        upcomingSegments: [], eventClockTime: '', displayMode: 'programme', scheduleHealth: { status: 'on_schedule', diffSeconds: 0 },
        obsLowerThirdConfig: this.settings.obsLowerThird, obsTimerConfig: this.settings.obsTimer,
        displayAppearance: this.settings.displayAppearance, hostInstanceId: this.hostInstanceId, broadcastTimestamp: Date.now()
      });
      return;
    }
    const current = this.getCurrentItem();
    const next = this.getNextItem();
    const upcoming = this.flattenedItems.slice(this.session.activeItemIndex + 1, this.session.activeItemIndex + 4).map(i => ({
      name: i.name,
      duration: i.plannedDuration
    }));

    const remainingSeconds = current 
      ? current.plannedDuration - this.session.itemElapsedSeconds 
      : 0;

    const graceRemaining = Math.max(0, this.session.itemGraceGrantedSeconds - this.session.itemGraceElapsedSeconds);
    const health = this.calculateScheduleHealth();
    const overtimeSeconds = remainingSeconds < 0 ? Math.abs(remainingSeconds) : 0;

    const displayMsg: DisplaySyncMessage = {
      type: 'SYNC_STATE',
      eventTitle: this.session.eventName,
      currentSegmentName: current?.name || 'Programme Idle',
      currentSegmentType: current?.type || 'segment',
      timerStatus: this.session.status,
      remainingSeconds,
      graceRemainingSeconds: graceRemaining,
      plannedDurationSeconds: current?.plannedDuration || 0,
      elapsedSeconds: this.session.itemElapsedSeconds,
      overtimeSeconds,
      usedSeconds: this.session.itemElapsedSeconds,
      nextSegmentName: next?.name,
      nextSegmentDurationSeconds: next?.plannedDuration,
      upcomingSegments: upcoming,
      eventClockTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }),
      displayMode: 'programme',
      scheduleHealth: health,
      alarmIntensity: this.settings.alarmIntensity,
      obsLowerThirdConfig: this.settings.obsLowerThird,
      obsTimerConfig: this.settings.obsTimer,
      displayAppearance: this.settings.displayAppearance,
      runMode: this.session.runMode, isPaused: this.session.isPaused,
      eventDate: this.session.eventDate, plannedStartTimestamp: this.session.plannedStartTimestamp,
      targetEndTimestamp: this.session.targetEndTimestamp, latestEndTimestamp: this.session.latestEndTimestamp,
      projectedEndTimestamp: this.calculateExpectedFinishTime().getTime(), scheduleMode: this.session.scheduleMode,
      clockAdjustmentWarning: this.session.clockAdjustmentWarning,
      currentItemId: current?.id, controlRevision: this.session.controlRevision || 0,
      programme: this.flattenedItems.map(item => ({ id: item.id, name: item.name, duration: item.plannedDuration, personInCharge: item.personInCharge })),
      programmeDetails: this.flattenedItems.map(item => ({ id: item.id, name: item.name, duration: item.plannedDuration, personInCharge: item.personInCharge, isFlexible: item.isFlexible, parentIds: item.parentIds, type: item.type })),
      programmeTree: this.session.items,
      transition: this.session.lastTransition,
      eventId: this.session.eventId,
      sessionId: this.session.sessionId || `${this.session.eventId}-${this.session.startedAtTimestamp || ''}`,
      timeUpHoldElapsedSeconds: this.session.timeUpHoldElapsedSeconds ?? 0,
      timeUpHoldTargetSeconds: this.session.timeUpHoldTargetSeconds ?? (this.settings.continuousTimeUpHoldSeconds ?? 5),
      isFinalSegment: this.session.activeItemIndex + 1 >= this.flattenedItems.length,
      eventConcluded: Boolean(this.session.isFinalHold || this.session.status === 'COMPLETED'),
      isEmergencyMode: Boolean(this.session.isEmergencyMode),
      emergencyAwaitingNext: Boolean(this.session.emergencyAwaitingNext),
      emergencyAwaitingSetup: Boolean(this.session.emergencyAwaitingSetup),
      emergencyLoopEnabled: Boolean(this.session.emergencyLoopEnabled),
      emergencyLoopMode: this.session.emergencyLoopMode,
      emergencyLoopTurnNumber: this.session.emergencyLoopTurnNumber,
      broadcastTimestamp: Date.now(),
      hostInstanceId: this.hostInstanceId
    };

    DisplaySync.broadcast(displayMsg);
  }
}

export const TimerEngine = new TimerEngineService();

if (import.meta.hot && !/[?&](obs|display|presentation|remote)=/.test(window.location.search)) {
  // Only restore an in-flight session during live Vite module replacements, never from stale storage
  const hotSession = import.meta.hot.data.session as ActiveEventSession | undefined;
  if (hotSession) {
    TimerEngine.restoreSession(hotSession);
  }

  import.meta.hot.dispose((data) => {
    data.session = TimerEngine.getSession();
    TimerEngine.dispose();
  });
}
