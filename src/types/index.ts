export type ProgrammeItemType = 'segment' | 'transition';

export interface SpeakerInfo {
  name: string;
  role: string;
  topic?: string;
  notes?: string;
}

export type BellTone = 
  | 'timeflow_hand_bell'
  | `custom:${string}`
  | 'mechanical_ringer'
  | 'heavy_bell'
  | 'desk_bell'
  | 'double_ringer'
  | 'triple_ringer'
  | 'service_bell'
  | 'double_bell'
  | 'triple_bell'
  | 'deep_bell'
  | 'short_alert'
  | 'long_alert'
  | 'soft_bell'
  | 'medium_bell'
  | 'strong_bell'
  | 'bell_1'
  | 'bell_2'
  | 'bell_3';

export type AlertSoundMode = 'sound_and_voice' | 'sound_only' | 'voice_only' | 'silent';
export type VoiceProfileType = 'commanding_female' | 'commanding_male' | 'nigerian_commanding';
export type AlarmIntensity = 'semi_aggressive' | 'medium' | 'aggressive';
export type TimerStatus = 'UPCOMING' | 'ACTIVE' | 'WARNING' | 'TIME_UP' | 'GRACE' | 'PAUSED' | 'HOLD' | 'OVERRIDDEN' | 'COMPLETED';
export type RunMode = 'approval' | 'continuous';
export type ScheduleMode = 'continue' | 'shift' | 'rebalance';

export type TimingMode = 'countdown' | 'countup' | 'countdown_overtime';
export type PerEventSoundMode = 'off' | 'bell_only' | 'alert_only' | 'bell_and_alert';
export type PerEventVoiceMode = 'off' | 'tts' | 'recorded' | 'tts_and_recorded';
export type PerEventDisplayMode = 'timer_only' | 'event_and_timer' | 'event_timer_status' | 'full_presentation' | 'lower_third' | 'obs_output';
export type EventTriggerAction = 'none' | 'bell' | 'voice' | 'bell_and_voice' | 'recorded' | 'bell_and_recorded';

export interface VoiceRecording {
  id: string;
  name: string;
  durationSeconds: number;
  audioDataUri: string; // base64 audio data URI
  eventId?: string;
  triggerType: 'start' | 'warning' | 'time_up' | 'custom';
  createdAt: string;
}

export interface VoicePack {
  id: string;
  name: string;
  language: string;
  gender: 'female' | 'male';
  accent: string;
  isInstalled: boolean;
  sizeMb: number;
  samplePhrase: string;
  offlineVoiceName?: string;
}

export interface ProgrammeItem {
  id: string;
  type: ProgrammeItemType;
  name: string;
  personInCharge?: string;
  personPhone?: string;
  plannedDuration: number; // in seconds
  sourcePlannedDuration?: number; // original preset allowance; live changes never rewrite the preset
  minDuration?: number; // optional min duration in seconds
  maxDuration?: number; // optional max duration in seconds
  isFlexible: boolean; // flexible activities can be reduced in schedule recovery
  warningThreshold: number; // warning countdown threshold in seconds (e.g. 120s)
  speaker?: SpeakerInfo;
  notes?: string; // Private operator notes, not shown on public display
  children?: ProgrammeItem[]; // Unlimited hierarchical nesting
  expanded?: boolean;

  // Per-Item Behavioral Controls
  timingMode?: TimingMode;
  soundMode?: PerEventSoundMode;
  bellTone?: BellTone;
  voiceMode?: PerEventVoiceMode;
  onStartAction?: EventTriggerAction;
  onStartRecordingId?: string;
  onStartPhrase?: string;
  warningThresholds?: number[]; // e.g. [600, 300, 120, 60]
  warningAction?: EventTriggerAction;
  warningRecordingId?: string;
  warningPhrase?: string;
  timeUpAction?: 'display_only' | 'sound' | 'voice' | 'sound_and_voice' | 'recorded' | 'sound_and_recorded';
  timeUpRecordingId?: string;
  timeUpPhrase?: string;
  displayMode?: PerEventDisplayMode;
}

export interface EventModel {
  id: string;
  name: string;
  date: string;
  location?: string;
  description?: string;
  notes?: string;
  startTime?: string; // e.g. "09:00" or "10:30 AM"
  targetEndTime?: string;
  latestEndTime?: string;
  targetEndNextDay?: boolean;
  latestEndNextDay?: boolean;
  programmeVersionLabel?: string; // export-only label for a live revised order
  runMode?: RunMode;
  items: ProgrammeItem[];
  isTemplate?: boolean;
  templateSourceId?: string;
  category?: 'sunday_service' | 'meeting' | 'conference' | 'youth' | 'custom';
  lastRunDate?: string;
  createdAt: string;
  updatedAt: string;

  // Event-wide Default Behavioral Controls
  timingMode?: TimingMode;
  soundMode?: PerEventSoundMode;
  bellTone?: BellTone;
  voiceMode?: PerEventVoiceMode;
  displayMode?: PerEventDisplayMode;
}

export interface VoiceTriggerConfig {
  eventStart: boolean;
  eventStartPhrase: string;
  warning10Min: boolean;
  warning10MinPhrase: string;
  warning5Min: boolean;
  warning5MinPhrase: string;
  warning1Min: boolean;
  warning1MinPhrase: string;
  timeUp: boolean;
  timeUpPhrase: string;
}

export type LowerThirdPreset = 'minimal' | 'modern' | 'broadcast' | 'church_service' | 'fullscreen';

export interface ObsLowerThirdConfig {
  preset: LowerThirdPreset;
  position: 'bottom-left' | 'bottom-center' | 'bottom-right' | 'top-left' | 'top-right';
  widthPercent: number; // 40 - 100
  fontSize: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  fontFamily: 'sans' | 'mono' | 'serif' | 'display';
  textAlign: 'left' | 'center' | 'right';
  bgStyle: 'transparent' | 'glass' | 'solid-dark' | 'gradient-navy' | 'church-burgundy';
  bgOpacity: number; // 0 to 1
  showBorder: boolean;
  borderColor?: string;
  timerFormat: 'mm:ss' | 'hh:mm:ss' | 'smart';
  showEventTitle: boolean;
  showCurrentSegment: boolean;
  showStatus: boolean;
  showUsedTime: boolean;
  accentColor: string;
}

export interface ObsTimerConfig {
  transparentBg: boolean;
  customBgColor?: string;
  fontSize: 'md' | 'lg' | 'xl' | 'giant';
  fontFamily: 'sans' | 'mono' | 'display';
  showSegmentTitle: boolean;
  showOvertimePulse: boolean;
  textColor: string;
  overtimeTextColor: string;
}

export interface AlertSettings {
  defaultRunMode: RunMode;
  soundMode: AlertSoundMode;
  warningSound: boolean;
  timeUpSound: boolean;
  graceSound: boolean;
  transitionSound: boolean;
  voiceAnnounceTitles: boolean;
  voiceAnnounceWarnings: boolean;
  voiceAnnounceTimeUp: boolean;
  voiceVolume: number; // 0 to 1
  voiceRate: number; // 0.5 to 2
  voicePitch: number; // 0.5 to 2
  repeatTimeUpInterval: number; // in seconds, default 15
  escalateIntervals: boolean; // 15s -> 10s -> 5s
  maxAlertDuration: number; // max time up alert period in seconds (e.g. 60s)
  customTimeUpPhrase?: string;
  customWarningPhrase?: string;

  // Advanced Voice Engine Settings
  voiceProfile?: VoiceProfileType;
  preferredVoiceURI?: string;
  voiceTriggers?: VoiceTriggerConfig;

  // Advanced Alarm System
  alarmIntensity?: AlarmIntensity;
  bellTone?: BellTone;
  bellVolume?: number; // 0 to 1
  bellRepeat?: number; // 1 to 5
  bellDuration?: number; // seconds

  // OBS & Broadcast Output Settings
  obsLowerThird?: ObsLowerThirdConfig;
  obsTimer?: ObsTimerConfig;
  displayAppearance?: DisplayAppearanceProfiles;

  // Stage Timing End-of-Segment Transitions
  preEndWarningSeconds?: number; // Default 10s ("TIME UP IN 10..1" + single bell)
  continuousTimeUpHoldSeconds?: number; // Default 5s (blink "TIME UP" at 00:00 before auto-advancing)
}

export type DisplayOutput = 'stage' | 'obsFull' | 'obsLower' | 'obsTimer';
export interface DisplayTypography {
  timerScale: number;
  timerWeight: number;
  titleScale: number;
  eventTitleScale: number;
}
export type DisplayAppearanceProfiles = Record<DisplayOutput, DisplayTypography>;

export interface HotkeyConfig {
  pauseResume: string; // default 'Space'
  nextSegment: string; // default 'ArrowRight'
  grantGrace: string; // default 'g'
  addMinute: string; // default '+'
  reduceMinute: string; // default '-'
  endEarly: string; // default 'e'
  restartSegment: string; // default 'r'
  fullscreen: string; // default 'f'
  emergencyStop: string; // default 'Escape'
}

export interface SegmentPerformanceRecord {
  itemId: string;
  name: string;
  type: ProgrammeItemType;
  plannedDuration: number; // in seconds
  actualDuration: number; // in seconds
  preTrackingSeconds?: number;
  accountedDurationSeconds?: number;
  difference: number; // actual - planned in seconds
  graceGranted: number; // in seconds
  startedAt: string;
  endedAt: string;
  status: 'completed' | 'skipped' | 'ended_early';
  speakerName?: string;
  approvalExtraTime?: number; // in seconds, extra time used in approval mode
  extraTimeUsed?: number; // in seconds, total extra time beyond planned duration
  wasApproved?: boolean; // whether completed under approval mode
  loopGroupId?: string;
  loopTurnNumber?: number;
}

export interface AdminOverrideLog {
  id: string;
  timestamp: string;
  action: string;
  details: string;
  itemId?: string;
}

export interface EventRecord {
  id: string;
  eventId: string;
  eventName: string;
  startedAt: string;
  endedAt: string;
  plannedTotalDuration: number; // in seconds
  actualTotalDuration: number; // in seconds
  preTrackingElapsedSeconds?: number; // reported/estimated schedule offset, never measured duration
  preTrackingItemNames?: string[];
  difference: number; // in seconds
  totalGraceGranted: number; // in seconds
  totalApprovalExtraTime?: number; // in seconds, total extra time consumed in approval mode
  totalExtraTimeUsed?: number; // in seconds, total extra time beyond planned duration
  segmentRecords: SegmentPerformanceRecord[];
  overrideLogs: AdminOverrideLog[];
}

export interface ActiveEventSession {
  sessionId?: string;
  controlRevision?: number;
  preTrackingItemIds?: string[];
  preTrackingElapsedSeconds?: number;
  currentPreTrackingSeconds?: number;
  eventId: string;
  eventName: string;
  eventDate: string;
  items: ProgrammeItem[]; // flattened or active hierarchical tree
  activeItemIndex: number;
  activeItemPath: number[]; // indices in hierarchical tree
  status: TimerStatus;
  startedAtTimestamp?: number;
  itemStartedAtTimestamp?: number;
  itemElapsedSeconds: number;
  itemGraceGrantedSeconds: number;
  itemGraceElapsedSeconds: number;
  isPaused: boolean;
  pausedAtTimestamp?: number;
  totalEventElapsedSeconds: number;
  lastTickTimestamp: number;
  runMode: RunMode;
  scheduleMode: ScheduleMode;
  targetEndTimestamp?: number;
  latestEndTimestamp?: number;
  plannedStartTimestamp?: number;
  clockAdjustmentWarning?: string;
  soundMode?: PerEventSoundMode;
  bellTone?: BellTone;
  voiceMode?: PerEventVoiceMode;
  overrideLogs: AdminOverrideLog[];
  completedSegmentRecords: SegmentPerformanceRecord[];
  lastTransition?: ProgrammeTransition;
  timeUpAnnounced?: boolean;
  timeUpIncludedNext?: boolean;
  timeUpWarningBellTriggered?: boolean;
  timeUpHoldElapsedSeconds?: number;
  timeUpHoldTargetSeconds?: number;
  isFinalHold?: boolean;
  isEmergencyMode?: boolean;
  emergencyAwaitingNext?: boolean;
  emergencyAwaitingSetup?: boolean;
  emergencyLoopEnabled?: boolean;
  emergencyLoopMode?: 'approval' | 'continuous';
  emergencyLoopDurationSeconds?: number;
  emergencyLoopGroupId?: string;
  emergencyLoopTurnNumber?: number;
  emergencyQueuedItems?: ProgrammeItem[];
}

export interface ProgrammeTransition {
  id: string;
  fromName: string;
  toName: string;
  occurredAt: number;
}

export interface RingingTone {
  id: BellTone;
  name: string;
  audioDataUri?: string;
  durationSeconds?: number;
  createdAt?: string;
}

export type DisplayMode = 'timer' | 'programme' | 'full_schedule' | 'minimal';

export interface DisplaySyncMessage {
  type: 'SYNC_STATE';
  eventTitle: string;
  currentSegmentName: string;
  currentSegmentType: ProgrammeItemType;
  timerStatus: TimerStatus;
  remainingSeconds: number; // can be negative when in time up
  graceRemainingSeconds: number;
  plannedDurationSeconds: number;
  elapsedSeconds: number;
  overtimeSeconds?: number;
  usedSeconds?: number;
  nextSegmentName?: string;
  nextSegmentDurationSeconds?: number;
  upcomingSegments: { name: string; duration: number }[];
  eventClockTime: string;
  displayMode: DisplayMode;
  scheduleHealth: {
    status: 'on_schedule' | 'behind' | 'ahead';
    diffSeconds: number;
  };
  alarmIntensity?: AlarmIntensity;
  obsLowerThirdConfig?: ObsLowerThirdConfig;
  transition?: ProgrammeTransition;
  eventId?: string;
  sessionId?: string;
  broadcastTimestamp?: number;
  hostInstanceId?: string;
  displayAppearance?: DisplayAppearanceProfiles;
  obsTimerConfig?: ObsTimerConfig;
  runMode?: RunMode;
  isPaused?: boolean;
  currentItemId?: string;
  controlRevision?: number;
  programme?: { id: string; name: string; duration: number; personInCharge?: string }[];
  eventDate?: string;
  plannedStartTimestamp?: number;
  targetEndTimestamp?: number;
  latestEndTimestamp?: number;
  projectedEndTimestamp?: number;
  scheduleMode?: ScheduleMode;
  clockAdjustmentWarning?: string;
  programmeDetails?: { id: string; name: string; duration: number; personInCharge?: string; isFlexible: boolean; parentIds: string[]; type: ProgrammeItemType }[];
  programmeTree?: ProgrammeItem[];
  timeUpHoldElapsedSeconds?: number;
  timeUpHoldTargetSeconds?: number;
  isFinalSegment?: boolean;
  eventConcluded?: boolean;
  isEmergencyMode?: boolean;
  emergencyAwaitingNext?: boolean;
  emergencyAwaitingSetup?: boolean;
  emergencyLoopEnabled?: boolean;
  emergencyLoopMode?: 'approval' | 'continuous';
  emergencyLoopTurnNumber?: number;
}

export interface UpcomingProgrammeChange {
  currentItemId: string;
  expectedRevision: number;
  rows: { id: string; name: string; personInCharge?: string; durationSeconds: number; isFlexible: boolean }[];
}

// Time Allocation Calculator Types
export type AllocationDistributionMode = 'equal' | 'manual' | 'proportional';

export interface TimeAllocationItem {
  id: string;
  name: string;
  isFixed: boolean;
  durationSeconds: number;
  weight?: number; // for proportional distribution (default 1)
}

export interface TimeAllocationResult {
  totalDurationSeconds: number;
  fixedDurationSeconds: number;
  remainingDurationSeconds: number;
  remainingItemsCount: number;
  equalPerItemSeconds: number;
  items: {
    id: string;
    name: string;
    isFixed: boolean;
    assignedSeconds: number;
    weight?: number;
  }[];
}

// Mobile Remote Architecture Types
export type MobileRemoteActionType =
  | 'START'
  | 'PAUSE'
  | 'RESUME'
  | 'ADD_MINUTE'
  | 'REDUCE_MINUTE'
  | 'ADD_5_MINUTES'
  | 'NEXT_EVENT'
  | 'PREVIOUS_EVENT'
  | 'SKIP_EVENT'
  | 'RESTART_EVENT'
  | 'STOP'
  | 'SET_RUN_MODE'
  | 'TRIGGER_VOICE'
  | 'ADD_TIME'
  | 'SET_REMAINING'
  | 'INSERT_ACTIVITY'
  | 'JOIN_ACTIVITY'
  | 'EDIT_UPCOMING'
  | 'APPLY_REBALANCE'
  | 'SHIFT_TARGET'
  | 'SET_SCHEDULE_MODE'
  | 'SAVE_DRAFT'
  | 'CREATE_PROGRAMME'
  | 'PROPOSE_HANDOFF'
  | 'CLAIM_TAKEOVER'
  | 'START_EMERGENCY_NEXT'
  | 'DISMISS_END_HOLD'
  | 'TOGGLE_EMERGENCY_LOOP'
  | 'ADVANCE_EMERGENCY_LOOP'
  | 'COMPLETE_EVENT';

export interface RemoteCommandMessage {
  type: 'REMOTE_COMMAND';
  action: MobileRemoteActionType;
  payload?: any;
  timestamp: number;
  id?: string;
  sessionId?: string;
  itemId?: string;
  revision?: number;
  clientName?: string;
}
