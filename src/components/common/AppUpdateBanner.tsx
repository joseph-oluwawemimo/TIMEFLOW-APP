import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ArrowUpCircle, Download, RefreshCw, X } from 'lucide-react';
import { DesktopBridge, UpdateStatusData } from '../../services/desktopBridge';

export const APP_VERSION = '1.6.0';
const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/joseph-oluwawemimo/TIMEFLOW-APP/releases/latest';
const GITHUB_RELEASES_PAGE = 'https://github.com/joseph-oluwawemimo/TIMEFLOW-APP/releases/latest';

function isVersionNewer(candidate: string, current: string): boolean {
  const c = candidate.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const b = current.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(c.length, b.length);
  for (let i = 0; i < len; i++) {
    const cv = c[i] || 0;
    const bv = b[i] || 0;
    if (cv > bv) return true;
    if (cv < bv) return false;
  }
  return false;
}

export const AppUpdateBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [desktopUpdate, setDesktopUpdate] = useState<UpdateStatusData | null>(null);
  const [mobileAvailable, setMobileAvailable] = useState<{ version: string; downloadUrl: string } | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (DesktopBridge.isElectron()) {
      const unsubscribe = DesktopBridge.onUpdateStatus((statusData) => {
        if (['available', 'downloading', 'downloaded'].includes(statusData.status)) {
          setDesktopUpdate(statusData);
          setDismissed(false);
        }
      });
      return unsubscribe;
    }

    // For Android native APK / mobile planner, gently check GitHub Releases if online
    if (Capacitor.isNativePlatform()) {
      let active = true;
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 5000);
      fetch(GITHUB_LATEST_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal
      })
        .then(res => (res.ok ? res.json() : null))
        .then((release: any) => {
          if (!active || !release || typeof release.tag_name !== 'string') return;
          const latestVer = release.tag_name.replace(/^v/i, '');
          if (isVersionNewer(latestVer, APP_VERSION)) {
            const apkAsset = Array.isArray(release.assets)
              ? release.assets.find((a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'))
              : null;
            setMobileAvailable({
              version: latestVer,
              downloadUrl: apkAsset?.browser_download_url || release.html_url || GITHUB_RELEASES_PAGE
            });
          }
        })
        .catch(() => {
          // Offline or unreachable GitHub — keep silent since TIMEFLOW is offline-first
        })
        .finally(() => window.clearTimeout(timeout));

      return () => {
        active = false;
        window.clearTimeout(timeout);
        controller.abort();
      };
    }
  }, []);

  if (dismissed) return null;

  if (desktopUpdate && ['available', 'downloading', 'downloaded'].includes(desktopUpdate.status)) {
    return (
      <div
        role="status"
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-500/40 bg-[#0d1f3d] px-4 py-3 text-xs shadow-lg ${compact ? 'mb-3' : 'm-4 mb-0'}`}
      >
        <div className="flex items-center gap-2.5 text-white">
          <ArrowUpCircle className="w-4 h-4 text-blue-400 shrink-0" />
          <div>
            <strong className="font-bold">
              {desktopUpdate.status === 'downloaded'
                ? `TIMEFLOW v${desktopUpdate.version || ''} Ready to Install`
                : desktopUpdate.status === 'downloading'
                ? `Downloading Update (${Math.round(desktopUpdate.percent || 0)}%)...`
                : `New TIMEFLOW Update v${desktopUpdate.version || ''} Detected`}
            </strong>
            {desktopUpdate.message && (
              <span className="text-slate-300 ml-2 hidden sm:inline">{desktopUpdate.message}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {desktopUpdate.status === 'available' && (
            <button
              type="button"
              onClick={() => void DesktopBridge.downloadUpdate()}
              className="tf-button !py-1.5 !px-3 !text-xs !bg-blue-600 hover:!bg-blue-500 text-white flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Update</span>
            </button>
          )}
          {desktopUpdate.status === 'downloaded' && (
            <button
              type="button"
              onClick={() => DesktopBridge.quitAndInstallUpdate()}
              className="tf-button !py-1.5 !px-3 !text-xs !bg-emerald-600 hover:!bg-emerald-500 text-white flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Restart & Install</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1 text-slate-400 hover:text-white"
            aria-label="Dismiss update banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (mobileAvailable) {
    return (
      <div
        role="status"
        className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-xs text-white"
      >
        <div className="flex items-center gap-2">
          <ArrowUpCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>New TIMEFLOW Phone App v{mobileAvailable.version}</strong> is available.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={mobileAvailable.downloadUrl}
            target="_blank"
            rel="noreferrer"
            className="tf-button !py-1.5 !px-3 !text-xs !bg-emerald-600 text-white font-bold"
          >
            Download APK
          </a>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1 text-slate-400 hover:text-white"
            aria-label="Dismiss update notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
