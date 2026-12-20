import { useEffect, useState } from 'react';
import { EventModel, EventRecord } from '../../types';
import { localDateKey } from '../../services/clockSchedule';
import { OfflinePlannerStorage } from '../../services/offlinePlannerStorage';
import { StorageService } from '../../services/storage';
import { TimerEngine } from '../../services/timerEngine';
import { formatSeconds } from '../../utils/timeFormatters';
import { MobileProgrammeManager } from '../remote/MobileProgrammeManager';
import { ProgrammeExportModal } from '../programme/ProgrammeExportModal';
import { MobilePlanTransferModal } from './MobilePlanTransferModal';
import { MobileLiveHostView } from '../remote/MobileLiveHostView';
import { MobileRemoteControllerView } from '../remote/MobileRemoteControllerView';
import { AppUpdateBanner } from '../common/AppUpdateBanner';
import { EmergencyTimerModal } from '../live/EmergencyTimerModal';
import { MobileStandaloneTimerStudio } from '../mobile/MobileStandaloneTimerStudio';
import { XenderPhoneConnectCard } from '../remote/XenderPhoneConnectCard';
import { Clock, ListChecks, History, Wifi } from 'lucide-react';

function blankProgramme(): EventModel {
  const now = new Date().toISOString();
  return {
    id: `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: '',
    date: localDateKey(),
    runMode: 'continuous',
    items: [{ id: `item-${Date.now()}`, name: 'New activity', type: 'segment', plannedDuration: 300, isFlexible: true, warningThreshold: 0 }],
    createdAt: now,
    updatedAt: now
  };
}

export function OfflinePlannerView() {
  const [activeTab, setActiveTab] = useState<'studio' | 'programmes' | 'reports' | 'connect'>('studio');
  const [programmes, setProgrammes] = useState<EventModel[]>([]);
  const [history, setHistory] = useState<EventRecord[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<EventModel | null>(null);
  const [exporting, setExporting] = useState<EventModel | null>(null);
  const [transferring, setTransferring] = useState<EventModel | null>(null);
  const [isLiveOnPhone, setIsLiveOnPhone] = useState(() => {
    const s = TimerEngine.getSession();
    return Boolean(s && s.status !== 'COMPLETED');
  });
  const [remoteModeToken, setRemoteModeToken] = useState<string | null>(null);
  const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState(false);

  useEffect(() => {
    try {
      setProgrammes(OfflinePlannerStorage.list());
      setHistory(StorageService.getHistory());
    } catch (cause) {
      console.error('TIMEFLOW offline planner load failed:', cause);
      setError((cause as Error).message);
    }
  }, []);

  const refresh = () => {
    try {
      setProgrammes(OfflinePlannerStorage.list());
      setHistory(StorageService.getHistory());
      setError('');
    } catch (cause) {
      setError((cause as Error).message);
    }
  };

  const startLiveOnPhone = (event: EventModel) => {
    try {
      TimerEngine.initEvent(
        event.id,
        event.name,
        localDateKey(),
        event.items,
        event.runMode || 'continuous',
        event.soundMode || 'bell_only',
        event.bellTone || 'timeflow_hand_bell',
        event.voiceMode || 'tts',
        event
      );
      TimerEngine.startEvent();
      setIsLiveOnPhone(true);
    } catch (cause) {
      setError(`Could not start live on phone: ${(cause as Error).message}`);
    }
  };

  const download = (event: EventModel) => {
    const blob = new Blob([JSON.stringify(event, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${event.name.replace(/[^a-z0-9-]+/gi, '-').toLowerCase() || 'programme'}.timeflow.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('Programme file exceeds the 2 MB import limit.');
      OfflinePlannerStorage.import(await file.text());
      refresh();
      setMessage('Programme imported successfully.');
    } catch (cause) {
      console.error('TIMEFLOW offline programme import failed:', cause);
      setError((cause as Error).message);
    }
  };

  const fetchReportsFromLaptop = async () => {
    const laptopAddr = prompt('Enter the laptop network address (e.g. http://192.168.1.50:5173):');
    if (!laptopAddr) return;
    let cleanAddr = laptopAddr.trim().replace(/\/+$/, '');
    if (!cleanAddr.startsWith('http://') && !cleanAddr.startsWith('https://')) cleanAddr = `http://${cleanAddr}`;

    try {
      setMessage('Fetching reports from laptop...');
      const res = await fetch(`${cleanAddr}/__timeflow/remote/history`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data.history) && data.history.length > 0) {
        let count = 0;
        const current = StorageService.getHistory();
        for (const item of data.history) {
          if (!current.some(c => c.id === item.id)) {
            StorageService.saveHistoryRecord(item);
            count++;
          }
        }
        refresh();
        setMessage(`Synced ${count} new event reports from laptop.`);
      } else {
        setMessage('No reports found on the laptop.');
      }
    } catch (cause) {
      setError(`Failed to fetch reports from laptop: ${(cause as Error).message}`);
    }
  };

  // If transitioned from phone live host OR paired via Connect tab to laptop remote controller
  if (remoteModeToken) {
    return (
      <MobileRemoteControllerView
        onBackToStandalone={() => {
          sessionStorage.removeItem('timeflow_phone_access_v2');
          setRemoteModeToken(null);
          setActiveTab('studio');
        }}
      />
    );
  }

  // If live event is currently running on this phone
  if (isLiveOnPhone) {
    return (
      <MobileLiveHostView
        onHandoffComplete={(_laptopAddr, token) => {
          setIsLiveOnPhone(false);
          sessionStorage.setItem('timeflow_phone_access_v2', token);
          setRemoteModeToken(token);
        }}
        onExit={() => {
          setIsLiveOnPhone(false);
          refresh();
        }}
      />
    );
  }

  if (activeTab === 'connect') {
    return (
      <XenderPhoneConnectCard
        onBack={() => setActiveTab('studio')}
        onPaired={(newToken) => {
          sessionStorage.setItem('timeflow_phone_access_v2', newToken);
          setRemoteModeToken(newToken);
        }}
      />
    );
  }

  return (
    <main className="min-h-screen bg-[#07101f] px-4 py-6 text-white select-none pb-20">
      <div className="mx-auto max-w-3xl space-y-5">
        <AppUpdateBanner compact />
        <header className="rounded-3xl border border-blue-500/30 bg-[#101d34] p-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-blue-300">TimeFlow · Mobile Studio</p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-black">Standalone Timer & Manager</h1>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('connect')}
              className="rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-black uppercase tracking-wider text-white shadow-lg inline-flex items-center gap-1.5"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>Connect Laptop</span>
            </button>
          </div>
          <p className="mt-2 text-xs sm:text-sm text-slate-300">
            Standalone Countdown, Stopwatch, Daily Goals, Offline Event Builder, and Xender-style Laptop Connect.
          </p>

          <div className="mt-4 grid grid-cols-4 gap-1.5 border-t border-slate-700 pt-3">
            <button
              onClick={() => setActiveTab('studio')}
              className={`rounded-xl py-2 px-2 text-xs font-bold inline-flex items-center justify-center gap-1 ${activeTab === 'studio' ? 'bg-blue-600 text-white shadow' : 'bg-slate-800/80 text-slate-300'}`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Timer</span>
            </button>
            <button
              onClick={() => setActiveTab('programmes')}
              className={`rounded-xl py-2 px-2 text-xs font-bold inline-flex items-center justify-center gap-1 ${activeTab === 'programmes' ? 'bg-blue-600 text-white shadow' : 'bg-slate-800/80 text-slate-300'}`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Events ({programmes.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('reports')}
              className={`rounded-xl py-2 px-2 text-xs font-bold inline-flex items-center justify-center gap-1 ${activeTab === 'reports' ? 'bg-blue-600 text-white shadow' : 'bg-slate-800/80 text-slate-300'}`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Reports ({history.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('connect')}
              className="rounded-xl py-2 px-2 text-xs font-bold bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 inline-flex items-center justify-center gap-1"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>Connect</span>
            </button>
          </div>
        </header>

        {error && <p role="alert" className="rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
        {message && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3 text-sm text-emerald-200">{message}</p>}

        {activeTab === 'studio' ? (
          <MobileStandaloneTimerStudio />
        ) : activeTab === 'programmes' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <button className="tf-button !bg-blue-600 font-bold" onClick={() => setEditing(blankProgramme())}>
                + Create Programme
              </button>
              <button
                className="tf-button !bg-amber-500 hover:!bg-amber-400 !text-black font-black"
                onClick={() => setIsEmergencyModalOpen(true)}
              >
                ⚡ Emergency Timer
              </button>
              <label className="tf-button cursor-pointer">
                Import .timeflow.json
                <input
                  type="file"
                  accept=".json,.timeflow.json,application/json"
                  className="sr-only"
                  onChange={e => { void importFile(e.target.files?.[0]); e.target.value = ''; }}
                />
              </label>
            </div>

            {!programmes.length && !error && (
              <p className="rounded-2xl border border-slate-700 p-8 text-center text-sm text-slate-400">
                No saved programmes on this device yet. Create a programme or import one to begin.
              </p>
            )}

            <section className="space-y-3">
              {programmes.map(event => (
                <article key={event.id} className="rounded-2xl border border-slate-700 bg-[#101d34] p-4 space-y-3 shadow-lg">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <h2 className="text-xl font-black text-white">{event.name}</h2>
                      <p className="mt-1 text-xs text-slate-400">
                        Planned for {event.date} · {event.items.length} top-level activities · {event.runMode || 'continuous'} mode
                      </p>
                    </div>
                    <span className="text-xs uppercase font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                      {event.items.reduce((s, it) => s + (it.plannedDuration || 0), 0) / 60} mins total
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                    <button
                      className="tf-button !bg-emerald-600 font-bold text-white"
                      onClick={() => startLiveOnPhone(event)}
                    >
                      ▶ Start Live on Phone
                    </button>
                    <button
                      className="tf-button !bg-indigo-600 text-white font-bold"
                      onClick={() => setTransferring(event)}
                    >
                      Send to Laptop
                    </button>
                    <button className="tf-button" onClick={() => setEditing(event)}>
                      Edit
                    </button>
                    <button className="tf-button" onClick={() => setExporting(event)}>
                      PDF / Image
                    </button>
                    <button className="tf-button" onClick={() => download(event)}>
                      Save File
                    </button>
                  </div>
                </article>
              ))}
            </section>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold">Past Event Reports</h2>
              <button
                className="tf-button !text-xs !bg-blue-600"
                onClick={fetchReportsFromLaptop}
              >
                Fetch Reports from Laptop
              </button>
            </div>

            {!history.length && (
              <p className="rounded-2xl border border-slate-700 p-8 text-center text-sm text-slate-400">
                No completed event reports recorded on this phone yet. Run an event or fetch reports from the projection laptop.
              </p>
            )}

            <section className="space-y-3">
              {history.map(record => (
                <article key={record.id} className="rounded-2xl border border-slate-700 bg-[#101d34] p-4 space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="text-lg font-black">{record.eventName}</h3>
                      <p className="text-xs text-slate-400">{record.startedAt ? new Date(record.startedAt).toLocaleDateString() : 'Recorded session'}</p>
                    </div>
                    <span className="font-mono text-xs font-bold text-blue-300">
                      Actual: {formatSeconds(record.actualTotalDuration)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 space-y-1">
                    <p>Planned: {formatSeconds(record.plannedTotalDuration)} · Difference: {record.difference > 0 ? `+${formatSeconds(record.difference)} (Over)` : formatSeconds(record.difference)}</p>
                    <p>{record.segmentRecords?.length || 0} activities completed</p>
                  </div>
                </article>
              ))}
            </section>
          </div>
        )}
      </div>

      {editing && (
        <MobileProgrammeManager
          source={editing}
          isNew={!programmes.some(event => event.id === editing.id)}
          standalone
          onSave={async (event, expectedUpdatedAt) => {
            OfflinePlannerStorage.save(event, programmes.some(item => item.id === event.id) ? expectedUpdatedAt : undefined);
            refresh();
          }}
          onClose={() => setEditing(null)}
        />
      )}

      {exporting && (
        <ProgrammeExportModal
          event={exporting}
          onClose={() => setExporting(null)}
        />
      )}

      {transferring && (
        <MobilePlanTransferModal
          event={transferring}
          onClose={() => setTransferring(null)}
          onSuccess={() => {
            setMessage(`“${transferring.name}” transfer approved by laptop!`);
          }}
        />
      )}

      <EmergencyTimerModal
        mode="start"
        isOpen={isEmergencyModalOpen}
        onClose={() => setIsEmergencyModalOpen(false)}
        existingEvents={programmes}
        onStartEmergency={(payload) => {
          TimerEngine.initEmergencyEvent(payload);
          setIsLiveOnPhone(true);
        }}
      />
    </main>
  );
}
