import { EventModel, EventRecord, ActiveEventSession, AlertSettings, HotkeyConfig, VoiceRecording, VoicePack } from '../types';
import { defaultSundaySchoolEvent, defaultSundayServiceEvent, defaultConferenceEvent } from './demoData';
import { RingingToneService } from './ringingToneService';
import { normalizeAppearance } from './displayAppearance';

const STORAGE_KEYS = {
  EVENTS: 'timeflow_events_v1',
  HISTORY: 'timeflow_history_v1',
  SETTINGS: 'timeflow_settings_v1',
  HOTKEYS: 'timeflow_hotkeys_v1',
  ACTIVE_SESSION: 'timeflow_active_session_v1',
  INITIALIZED: 'timeflow_init_flag_v1'
};

export const defaultAlertSettings: AlertSettings = {
  defaultRunMode: 'continuous',
  displayAppearance: normalizeAppearance(),
  soundMode: 'sound_and_voice',
  warningSound: false,
  timeUpSound: true,
  graceSound: false,
  transitionSound: false,
  voiceAnnounceTitles: false,
  voiceAnnounceWarnings: false,
  voiceAnnounceTimeUp: true,
  voiceVolume: 0.9,
  voiceRate: 0.95,
  voicePitch: 1.0,
  repeatTimeUpInterval: 15,
  escalateIntervals: false,
  maxAlertDuration: 60,
  customTimeUpPhrase: 'Time is up. Please conclude.',
  customWarningPhrase: 'Two minutes remaining.',

  // Advanced Voice Profile & Triggers
  voiceProfile: 'nigerian_commanding',
  voiceTriggers: {
    eventStart: true,
    eventStartPhrase: 'Attention please. Your session begins now.',
    warning10Min: true,
    warning10MinPhrase: 'Ten minutes remaining.',
    warning5Min: true,
    warning5MinPhrase: 'Five minutes remaining.',
    warning1Min: true,
    warning1MinPhrase: 'One minute remaining.',
    timeUp: true,
    timeUpPhrase: 'Your allocated time has ended.'
  },

  // Professional Alarm System
  alarmIntensity: 'medium',
  bellTone: 'timeflow_hand_bell',
  bellVolume: 0.85,
  bellRepeat: 1,
  bellDuration: 2,

  // OBS Production Settings
  obsLowerThird: {
    preset: 'broadcast',
    position: 'bottom-center',
    widthPercent: 85,
    fontSize: 'lg',
    fontFamily: 'sans',
    textAlign: 'left',
    bgStyle: 'glass',
    bgOpacity: 0.9,
    showBorder: true,
    timerFormat: 'smart',
    showEventTitle: true,
    showCurrentSegment: true,
    showStatus: true,
    showUsedTime: true,
    accentColor: '#1557D5'
  },
  obsTimer: {
    transparentBg: true,
    fontSize: 'xl',
    fontFamily: 'mono',
    showSegmentTitle: true,
    showOvertimePulse: true,
    textColor: '#ffffff',
    overtimeTextColor: '#ef4444'
  },
  preEndWarningSeconds: 10,
  continuousTimeUpHoldSeconds: 5
};

export const defaultHotkeys: HotkeyConfig = {
  pauseResume: 'Space',
  nextSegment: 'ArrowRight',
  grantGrace: 'g',
  addMinute: '+',
  reduceMinute: '-',
  endEarly: 'e',
  restartSegment: 'r',
  fullscreen: 'f',
  emergencyStop: 'Escape'
};

export const StorageService = {
  init() {
    try {
      const initialized = localStorage.getItem(STORAGE_KEYS.INITIALIZED);
      if (!initialized) {
        const defaultEvents: EventModel[] = [
          defaultSundaySchoolEvent,
          defaultSundayServiceEvent,
          defaultConferenceEvent
        ];
        localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(defaultEvents));
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(defaultAlertSettings));
        localStorage.setItem(STORAGE_KEYS.HOTKEYS, JSON.stringify(defaultHotkeys));
        localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
      }
      if (!this._nativeSyncTriggered) {
        this._nativeSyncTriggered = true;
        void this.initNativeSync();
      }
    } catch (err) {
      console.error('Failed to initialize storage:', err);
    }
  },
  _nativeSyncTriggered: false,

  getEvents(): EventModel[] {
    try {
      this.init();
      const raw = localStorage.getItem(STORAGE_KEYS.EVENTS);
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      console.error('Failed to get events:', err);
      return [];
    }
  },

  getEventById(id: string): EventModel | undefined {
    return this.getEvents().find(e => e.id === id);
  },

  saveEvent(event: EventModel): void {
    try {
      if (!event || typeof event !== 'object' || !event.id) throw new Error('Event must have a valid ID.');
      const events = this.getEvents();
      const idx = events.findIndex(e => e.id === event.id);
      if (idx >= 0) {
        events[idx] = { ...event, updatedAt: new Date().toISOString() };
      } else {
        events.push({ ...event, updatedAt: new Date().toISOString() });
      }
      localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(events));
      this.syncToNativeStore();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('timeflow-events-changed'));
    } catch (err) {
      console.error('Failed to save event:', err);
      throw new Error(`TIMEFLOW could not save programme “${event?.name || event?.id}”: ${(err as Error).message}`);
    }
  },

  deleteEvent(id: string): void {
    try {
      if (!id) throw new Error('Cannot delete event with empty ID');
      const events = this.getEvents().filter(e => e.id !== id);
      localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(events));
      this.syncToNativeStore();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('timeflow-events-changed'));
    } catch (err) {
      console.error('Failed to delete event:', err);
      throw new Error(`TIMEFLOW could not delete programme: ${(err as Error).message}`);
    }
  },

  // Templates Management
  getTemplates(): EventModel[] {
    try {
      const events = this.getEvents();
      return events.filter(e => e.isTemplate);
    } catch (err) {
      console.error('Failed to get templates:', err);
      return [];
    }
  },

  saveTemplate(template: EventModel): void {
    try {
      const tplToSave: EventModel = {
        ...template,
        isTemplate: true,
        updatedAt: new Date().toISOString()
      };
      this.saveEvent(tplToSave);
    } catch (err) {
      console.error('Failed to save template:', err);
    }
  },

  deleteTemplate(id: string): void {
    this.deleteEvent(id);
  },

  // Voice Recordings Library (Stored with Base64 audio URI)
  getRecordings(): VoiceRecording[] {
    try {
      const raw = localStorage.getItem('timeflow_recordings_v1');
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      console.error('Failed to get recordings:', err);
      return [];
    }
  },

  saveRecording(recording: VoiceRecording): void {
    try {
      const recordings = this.getRecordings();
      const idx = recordings.findIndex(r => r.id === recording.id);
      if (idx >= 0) {
        recordings[idx] = recording;
      } else {
        recordings.unshift(recording);
      }
      localStorage.setItem('timeflow_recordings_v1', JSON.stringify(recordings));
    } catch (err) {
      console.error('Failed to save recording:', err);
    }
  },

  deleteRecording(id: string): void {
    try {
      const recordings = this.getRecordings().filter(r => r.id !== id);
      localStorage.setItem('timeflow_recordings_v1', JSON.stringify(recordings));
    } catch (err) {
      console.error('Failed to delete recording:', err);
    }
  },

  getRecordingById(id: string): VoiceRecording | undefined {
    return this.getRecordings().find(r => r.id === id);
  },

  // Voice Packs Management
  getVoicePacks(): VoicePack[] {
    try {
      const raw = localStorage.getItem('timeflow_voicepacks_v1');
      if (raw) return JSON.parse(raw);

      // Default catalog of approved offline natural voice models
      const defaultPacks: VoicePack[] = [
        {
          id: 'vp-female-en',
          name: 'Natural Female — English (US/UK)',
          language: 'en-US',
          gender: 'female',
          accent: 'Clear British & American Neutral',
          isInstalled: true,
          sizeMb: 14.2,
          samplePhrase: 'Welcome to this session. Your time will be monitored with precision.'
        },
        {
          id: 'vp-male-en',
          name: 'Natural Male — English (Authoritative)',
          language: 'en-GB',
          gender: 'male',
          accent: 'Deep Broadcast Neutral',
          isInstalled: true,
          sizeMb: 15.8,
          samplePhrase: 'Attention conveners. Two minutes remaining in current segment.'
        },
        {
          id: 'vp-nigerian-en',
          name: 'Nigerian English — Natural Church/Service',
          language: 'en-NG',
          gender: 'female',
          accent: 'Warm & Reverent West African English',
          isInstalled: true,
          sizeMb: 16.5,
          samplePhrase: 'Praise the Lord. We are moving directly into our next activity.'
        }
      ];
      localStorage.setItem('timeflow_voicepacks_v1', JSON.stringify(defaultPacks));
      return defaultPacks;
    } catch (err) {
      console.error('Failed to get voice packs:', err);
      return [];
    }
  },

  toggleVoicePackInstall(id: string, installed: boolean): void {
    try {
      const packs = this.getVoicePacks();
      const target = packs.find(p => p.id === id);
      if (target) {
        target.isInstalled = installed;
        localStorage.setItem('timeflow_voicepacks_v1', JSON.stringify(packs));
      }
    } catch (err) {
      console.error('Failed to toggle voice pack:', err);
    }
  },

  // Active session for auto-save and crash recovery
  getActiveSession(): ActiveEventSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.error('Failed to get active session:', err);
      return null;
    }
  },

  saveActiveSession(session: ActiveEventSession): void {
    try {
      if (!session || typeof session !== 'object') throw new Error('Invalid active session object');
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify(session));
      this.syncToNativeStore();
    } catch (err) {
      console.error('Failed to save active session:', err);
      throw new Error(`TIMEFLOW could not save active session snapshot: ${(err as Error).message}`);
    }
  },

  clearActiveSession(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
      this.syncToNativeStore();
    } catch (err) {
      console.error('Failed to clear active session:', err);
      throw new Error(`TIMEFLOW could not clear active session: ${(err as Error).message}`);
    }
  },

  // History records
  getHistory(): EventRecord[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.HISTORY);
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      console.error('Failed to get history:', err);
      return [];
    }
  },

  saveHistoryRecord(record: EventRecord): void {
    try {
      if (!record || typeof record !== 'object' || !record.id) throw new Error('Invalid history record');
      const history = this.getHistory();
      history.unshift(record);
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
      this.syncToNativeStore();
    } catch (err) {
      console.error('Failed to save history record:', err);
      throw new Error(`TIMEFLOW could not save history record: ${(err as Error).message}`);
    }
  },

  deleteHistoryRecord(id: string): void {
    try {
      const history = this.getHistory().filter(h => h.id !== id);
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
      this.syncToNativeStore();
    } catch (err) {
      console.error('Failed to delete history record:', err);
      throw new Error(`TIMEFLOW could not delete history record: ${(err as Error).message}`);
    }
  },

  // Settings
  getSettings(): AlertSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      const settings = raw ? { ...defaultAlertSettings, ...JSON.parse(raw) } : { ...defaultAlertSettings };
      return {
        ...settings, displayAppearance: normalizeAppearance(settings.displayAppearance),
        obsLowerThird: { ...defaultAlertSettings.obsLowerThird!, ...settings.obsLowerThird }, obsTimer: { ...defaultAlertSettings.obsTimer!, ...settings.obsTimer },
        bellTone: RingingToneService.normalizeId(settings.bellTone), voiceAnnounceTitles: false, voiceAnnounceWarnings: false, warningSound: false, graceSound: false, transitionSound: false, escalateIntervals: false
      };
    } catch (err) {
      console.error('TIMEFLOW could not load audio/timer settings:', err);
      return defaultAlertSettings;
    }
  },

  saveSettings(settings: AlertSettings): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
      if (typeof window !== 'undefined' && window.dispatchEvent) window.dispatchEvent(new Event('timeflow-settings-changed'));
    } catch (err) {
      console.error('Failed to save settings:', err);
      throw new Error('TIMEFLOW could not save settings. Check available browser storage.');
    }
  },

  // Hotkeys
  getHotkeys(): HotkeyConfig {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.HOTKEYS);
      return raw ? { ...defaultHotkeys, ...JSON.parse(raw) } : defaultHotkeys;
    } catch (err) {
      return defaultHotkeys;
    }
  },

  saveHotkeys(hotkeys: HotkeyConfig): void {
    try {
      localStorage.setItem(STORAGE_KEYS.HOTKEYS, JSON.stringify(hotkeys));
      this.syncToNativeStore();
    } catch (err) {
      console.error('Failed to save hotkeys:', err);
      throw new Error(`TIMEFLOW could not save hotkeys: ${(err as Error).message}`);
    }
  },

  syncToNativeStore(): void {
    if (typeof window === 'undefined') return;
    try {
      const bundle = {
        version: 1,
        events: this.getEvents(),
        history: this.getHistory(),
        settings: this.getSettings(),
        hotkeys: this.getHotkeys(),
        activeSession: this.getActiveSession(),
        ringingTones: RingingToneService.getCustomTones(),
        offlinePlanner: localStorage.getItem('timeflow_offline_planner_v1'),
        updatedAt: new Date().toISOString()
      };
      if (window.desktopAPI?.setStorageData) {
        void window.desktopAPI.setStorageData(bundle);
      } else if (typeof fetch !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
        void fetch('/__timeflow/storage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bundle)
        }).catch(err => console.warn('TIMEFLOW native store sync:', err.message));
      }
    } catch (err) {
      console.warn('TIMEFLOW could not bundle state for native sync:', err);
    }
  },

  async initNativeSync(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      let data: any = null;
      if (window.desktopAPI?.getStorageData) {
        data = await window.desktopAPI.getStorageData();
      } else if (typeof fetch !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
        const res = await fetch('/__timeflow/storage');
        if (res.ok) data = await res.json();
      }
      if (data && typeof data === 'object') {
        let changed = false;
        if (Array.isArray(data.events) && data.events.length > 0) {
          const current = this.getEvents();
          if (current.length === 0 || JSON.stringify(current) !== JSON.stringify(data.events)) {
            localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(data.events));
            changed = true;
          }
        }
        if (Array.isArray(data.history) && data.history.length > 0) {
          localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(data.history));
          changed = true;
        }
        if (data.settings && typeof data.settings === 'object') {
          localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(data.settings));
          changed = true;
        }
        if (data.hotkeys && typeof data.hotkeys === 'object') {
          localStorage.setItem(STORAGE_KEYS.HOTKEYS, JSON.stringify(data.hotkeys));
          changed = true;
        }
        if (data.activeSession && typeof data.activeSession === 'object') {
          localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify(data.activeSession));
          changed = true;
        }
        if (data.offlinePlanner && typeof data.offlinePlanner === 'string') {
          localStorage.setItem('timeflow_offline_planner_v1', data.offlinePlanner);
        }
        if (data.ringingTones) {
          RingingToneService.restoreCustomTones(data.ringingTones);
        }
        if (changed) {
          window.dispatchEvent(new Event('timeflow-events-changed'));
          window.dispatchEvent(new Event('timeflow-settings-changed'));
        } else if (!data.events || data.events.length === 0) {
          this.syncToNativeStore();
        }
      } else {
        this.syncToNativeStore();
      }
    } catch (err) {
      console.warn('TIMEFLOW could not initialize native storage sync:', err);
    }
  },

  testStorageIntegrity(): { ok: boolean; error?: string } {
    try {
      const testKey = '__timeflow_storage_test__';
      const testVal = JSON.stringify({ test: Date.now() });
      localStorage.setItem(testKey, testVal);
      const read = localStorage.getItem(testKey);
      localStorage.removeItem(testKey);
      if (read !== testVal) return { ok: false, error: 'Read value did not match written value' };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  },

  exportBackup(): string {
    const data = {
      events: this.getEvents(),
      history: this.getHistory(),
      settings: this.getSettings(),
      hotkeys: this.getHotkeys(),
      ringingTones: RingingToneService.getCustomTones(),
      exportedAt: new Date().toISOString()
    };
    return JSON.stringify(data, null, 2);
  },

  importBackup(jsonString: string): boolean {
    try {
      const parsed = JSON.parse(jsonString);
      if (parsed.ringingTones) RingingToneService.restoreCustomTones(parsed.ringingTones);
      if (Array.isArray(parsed.events)) {
        localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(parsed.events));
      }
      if (Array.isArray(parsed.history)) {
        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(parsed.history));
      }
      if (parsed.settings) {
        localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(parsed.settings));
      }
      if (parsed.hotkeys) {
        localStorage.setItem(STORAGE_KEYS.HOTKEYS, JSON.stringify(parsed.hotkeys));
      }
      return true;
    } catch (err) {
      console.error('Import failed:', err);
      return false;
    }
  }
};
