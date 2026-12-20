import { Capacitor, registerPlugin } from '@capacitor/core';

interface TimeflowNativeTimerInterface {
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  startTimer(options: {
    title: string;
    mode: 'countdown' | 'stopwatch';
    targetEpochMs?: number;
    startEpochMs?: number;
  }): Promise<void>;
  stopTimer(): Promise<void>;
  triggerAlarm(options: { title: string; body: string }): Promise<void>;
}

const NativeTimerPlugin = registerPlugin<TimeflowNativeTimerInterface>('TimeflowNativeTimer');

class MobileForegroundTimerService {
  private permissionAsked = false;

  public async ensurePermission(): Promise<boolean> {
    if (this.permissionAsked) return true;
    this.permissionAsked = true;
    try {
      if (Capacitor.isNativePlatform()) {
        const res = await NativeTimerPlugin.requestNotificationPermission();
        return Boolean(res?.granted);
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const res = await Notification.requestPermission();
        return res === 'granted';
      }
      return typeof Notification !== 'undefined' ? Notification.permission === 'granted' : false;
    } catch {
      return false;
    }
  }

  public async startNotificationTicker(options: {
    title: string;
    mode: 'countdown' | 'stopwatch';
    targetEpochMs?: number;
    startEpochMs?: number;
  }): Promise<void> {
    try {
      await this.ensurePermission();
      if (Capacitor.isNativePlatform()) {
        await NativeTimerPlugin.startTimer(options);
      }
    } catch (err) {
      console.warn('TIMEFLOW notification ticker skipped:', err);
    }
  }

  public async stopNotificationTicker(): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) {
        await NativeTimerPlugin.stopTimer();
      }
      if (typeof document !== 'undefined') {
        document.title = 'TIMEFLOW — Control The Flow Of Time';
      }
    } catch {
      // Ignore cleanup failures outside native host
    }
  }

  public async triggerAlarm(title: string, body: string): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) {
        await NativeTimerPlugin.triggerAlarm({ title, body });
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    } catch {
      // Non-blocking fallback
    }
  }
}

export const MobileForegroundTimer = new MobileForegroundTimerService();
