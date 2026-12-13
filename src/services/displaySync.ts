import { DisplaySyncMessage } from '../types';
import { reliablePulse } from '../utils/reliablePulse';

const CHANNEL_NAME = 'timeflow_projector_channel_v1';
const STORAGE_SYNC_KEY = 'timeflow_display_state_broadcast';
const RELAY_ENDPOINT = '/__timeflow/display-sync';

class DisplaySyncService {
  private channel: BroadcastChannel | null = null;
  private listeners: ((msg: DisplaySyncMessage) => void)[] = [];
  private stopRelayPoll: (() => void) | null = null;
  private relayRequestPending = false;
  private lastRelayPayload = '';
  private relayErrorReported = false;
  private lastSentTimestamp = 0;

  constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (event: MessageEvent<DisplaySyncMessage>) => {
          if (event.data && event.data.type === 'SYNC_STATE') {
            this.notifyListeners(event.data);
          }
        };
      } catch (err) {
        console.warn('BroadcastChannel error, falling back to storage sync:', err);
      }
    }

    // Fallback via storage event for cross-window sync
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_SYNC_KEY && e.newValue) {
          try {
            const data = JSON.parse(e.newValue);
            this.notifyListeners(data);
          } catch (err) {
            console.error('TIMEFLOW could not parse the cross-window display state:', err);
          }
        }
      });
    }
  }

  private lastReceivedTimestamp = 0;

  public clearRelayState(): void {
    try {
      localStorage.removeItem(STORAGE_SYNC_KEY);
      this.lastReceivedTimestamp = Date.now();
      // The next idle broadcast replaces relay state. An asynchronous DELETE
      // could arrive after that broadcast and erase a newer programme.
    } catch (error) {
      console.error('TIMEFLOW could not clear its local display snapshot:', error);
    }
  }

  public broadcast(msg: DisplaySyncMessage): void {
    const timestampedMsg: DisplaySyncMessage = {
      ...msg,
      broadcastTimestamp: Math.max(msg.broadcastTimestamp || Date.now(), this.lastSentTimestamp + 1)
    };
    this.lastSentTimestamp = timestampedMsg.broadcastTimestamp!;
    this.lastReceivedTimestamp = timestampedMsg.broadcastTimestamp!;

    if (this.channel) {
      try {
        this.channel.postMessage(timestampedMsg);
      } catch (err) {
        console.warn('BroadcastChannel postMessage failed:', err);
      }
    }
    // Also write to localStorage for pop-out windows that just opened
    try {
      const payload = JSON.stringify(timestampedMsg);
      localStorage.setItem(STORAGE_SYNC_KEY, payload);
      if (typeof fetch !== 'undefined' && /^https?:$/.test(window.location.protocol)) {
        void fetch(RELAY_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          cache: 'no-store'
        }).then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          this.relayErrorReported = false;
        }).catch(error => {
          if (!this.relayErrorReported) {
            console.error('TIMEFLOW could not send timer state to the OBS localhost relay:', error);
            this.relayErrorReported = true;
          }
        });
      }
    } catch (err) {
      console.error('TIMEFLOW could not persist the latest display state:', err);
    }
  }

  public subscribe(listener: (msg: DisplaySyncMessage) => void): () => void {
    this.listeners.push(listener);
    // Immediately emit latest stored state if available
    try {
      const stored = localStorage.getItem(STORAGE_SYNC_KEY);
      if (stored) {
        listener(JSON.parse(stored));
      }
    } catch (err) {
      console.error('TIMEFLOW could not read the saved display state:', err);
    }

    if (typeof window !== 'undefined' && /[?&](obs|display|presentation)=/.test(window.location.search)) {
      this.startRelayPolling();
    }

    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
      if (this.listeners.length === 0 && this.stopRelayPoll) {
        this.stopRelayPoll();
        this.stopRelayPoll = null;
      }
    };
  }

  private startRelayPolling(): void {
    if (this.stopRelayPoll || typeof fetch === 'undefined') return;

    const poll = async () => {
      if (this.relayRequestPending) return;
      this.relayRequestPending = true;
      try {
        const response = await fetch(`${RELAY_ENDPOINT}?t=${Date.now()}`, { cache: 'no-store' });
        if (response.status === 204) return;
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.text();
        if (!payload || payload === this.lastRelayPayload) return;
        const parsed = JSON.parse(payload) as DisplaySyncMessage;
        if (parsed.type !== 'SYNC_STATE') throw new Error('Relay response was not a SYNC_STATE payload');
        this.lastRelayPayload = payload;
        this.relayErrorReported = false;
        this.notifyListeners(parsed);
      } catch (error) {
        if (!this.relayErrorReported) {
          console.error('TIMEFLOW OBS output could not receive the localhost timer relay:', error);
          this.relayErrorReported = true;
        }
      } finally { this.relayRequestPending = false; }
    };

    void poll();
    this.stopRelayPoll = reliablePulse(() => void poll(), 250, 'OBS receiver');
  }

  private notifyListeners(msg: DisplaySyncMessage): void {
    if (msg.broadcastTimestamp && this.lastReceivedTimestamp > 0 && msg.broadcastTimestamp < this.lastReceivedTimestamp) {
      // Out-of-order or stale message from an older timer event/rehearsal
      return;
    }
    if (msg.broadcastTimestamp) {
      this.lastReceivedTimestamp = Math.max(this.lastReceivedTimestamp, msg.broadcastTimestamp);
    }
    this.listeners.forEach(l => {
      try {
        l(msg);
      } catch (err) {
        console.error('Display sync listener failed:', err);
      }
    });
  }

  public openDisplayWindow(): Window | null {
    if (typeof window === 'undefined') return null;
    const url = `${window.location.origin}${window.location.pathname}?display=1`;
    const popup = window.open(
      url,
      'TIMEFLOW_PUBLIC_DISPLAY',
      'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no'
    );
    return popup;
  }
}

export const DisplaySync = new DisplaySyncService();
