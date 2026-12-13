import { ActiveEventSession, EventModel } from '../types';

export function createRevisedPreset(session: ActiveEventSession, source: EventModel | undefined, now = new Date()): EventModel {
  if (session.status !== 'COMPLETED') throw new Error('Finish the live run before saving its revised order as a preset.');
  if (!session.items?.length) throw new Error('The completed run has no activities to save.');
  const stamp = now.toISOString();
  const target = session.targetEndTimestamp ? new Date(session.targetEndTimestamp) : null;
  const latest = session.latestEndTimestamp ? new Date(session.latestEndTimestamp) : null;
  const eventDay = session.eventDate;
  const datePart = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return {
    ...(source ? JSON.parse(JSON.stringify(source)) as EventModel : { category: 'custom' as const }),
    id: `revised-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    name: `${session.eventName} — Revised Order`,
    date: eventDay,
    items: JSON.parse(JSON.stringify(session.items)),
    runMode: session.runMode,
    targetEndTime: target ? target.toTimeString().slice(0, 5) : source?.targetEndTime,
    latestEndTime: latest ? latest.toTimeString().slice(0, 5) : source?.latestEndTime,
    targetEndNextDay: target ? datePart(target) !== eventDay : source?.targetEndNextDay,
    latestEndNextDay: latest ? datePart(latest) !== eventDay : source?.latestEndNextDay,
    isTemplate: true,
    templateSourceId: source?.id || session.eventId,
    createdAt: stamp,
    updatedAt: stamp
  };
}
