// Desktop Shell Bridge
// Detects Electron native window capabilities and provides safe cross-platform window management.

export interface UpdateStatusData {
  status: 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  releaseDate?: string;
  releaseNotes?: string | null;
  percent?: number;
  bytesPerSecond?: number;
  transferred?: number;
  total?: number;
  message?: string;
  error?: string;
}

export interface DesktopAPI {
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  toggleFullscreen: () => void;
  isPackaged: boolean;
  getLocalIPs: () => Promise<string[]>;
  getAppVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{ success: boolean; message?: string }>;
  downloadUpdate: () => Promise<{ success: boolean; message?: string }>;
  quitAndInstallUpdate: () => void;
  setUpdateFeedUrl: (url: string) => Promise<{ success: boolean; message?: string }>;
  getStorageData?: () => Promise<any>;
  setStorageData?: (data: any) => Promise<boolean>;
  onUpdateStatus: (callback: (data: UpdateStatusData) => void) => () => void;
}

declare global {
  interface Window {
    desktopAPI?: DesktopAPI;
  }
}

export const DesktopBridge = {
  isElectron(): boolean {
    return typeof window !== 'undefined' && Boolean(window.desktopAPI);
  },

  isPackaged(): boolean {
    return Boolean(window.desktopAPI?.isPackaged);
  },

  minimize(): void {
    if (window.desktopAPI) {
      window.desktopAPI.minimize();
    }
  },

  maximize(): void {
    if (window.desktopAPI) {
      window.desktopAPI.maximize();
    }
  },

  close(): void {
    if (window.desktopAPI) {
      window.desktopAPI.close();
    }
  },

  toggleFullscreen(): void {
    if (window.desktopAPI) {
      window.desktopAPI.toggleFullscreen();
    } else if (typeof document !== 'undefined') {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    }
  },

  async getLocalIPs(): Promise<string[]> {
    if (window.desktopAPI) {
      try {
        return await window.desktopAPI.getLocalIPs();
      } catch (err) {
        console.warn('Failed to get local IPs from desktopAPI:', err);
      }
    }
    // Fallback to localhost
    return ['127.0.0.1'];
  },

  async getAppVersion(): Promise<string> {
    if (window.desktopAPI?.getAppVersion) {
      try {
        return await window.desktopAPI.getAppVersion();
      } catch (err) {
        console.warn('Failed to get app version from desktopAPI:', err);
      }
    }
    return '1.7.0';
  },

  async checkForUpdates(): Promise<{ success: boolean; message?: string }> {
    if (window.desktopAPI?.checkForUpdates) {
      return await window.desktopAPI.checkForUpdates();
    }
    return { success: false, message: 'Auto-update is only available in the TIMEFLOW Desktop application.' };
  },

  async downloadUpdate(): Promise<{ success: boolean; message?: string }> {
    if (window.desktopAPI?.downloadUpdate) {
      return await window.desktopAPI.downloadUpdate();
    }
    return { success: false, message: 'Update downloads are only available in the TIMEFLOW Desktop application.' };
  },

  quitAndInstallUpdate(): void {
    if (window.desktopAPI?.quitAndInstallUpdate) {
      window.desktopAPI.quitAndInstallUpdate();
    }
  },

  async setUpdateFeedUrl(url: string): Promise<{ success: boolean; message?: string }> {
    if (window.desktopAPI?.setUpdateFeedUrl) {
      return await window.desktopAPI.setUpdateFeedUrl(url);
    }
    return { success: false, message: 'Custom feed configuration only available in desktop app.' };
  },

  onUpdateStatus(callback: (data: UpdateStatusData) => void): () => void {
    if (window.desktopAPI?.onUpdateStatus) {
      return window.desktopAPI.onUpdateStatus(callback);
    }
    return () => {};
  }
};
