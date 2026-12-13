import { EventModel } from '../types';
import { resolveClockWindow } from './clockSchedule';
import { validateProgrammeBudget } from './programmeBudget';

const KEY = 'timeflow_offline_planner_v1';
type PlannerData = { version: 1; programmes: EventModel[] };

function read(): PlannerData {
  const raw = localStorage.getItem(KEY);
  if (!raw) return { version: 1, programmes: [] };
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch (cause) { throw new Error(`Offline planner storage is unreadable: ${(cause as Error).message}`); }
  if (!parsed || typeof parsed !== 'object' || (parsed as PlannerData).version !== 1 || !Array.isArray((parsed as PlannerData).programmes)) {
    throw new Error('Offline planner storage has an unsupported format. Export or recover the saved data before editing.');
  }
  return parsed as PlannerData;
}

function validate(event: EventModel): void {
  if (!event || typeof event.id !== 'string' || !event.id || typeof event.name !== 'string' || !event.name.trim() || !Array.isArray(event.items) || !event.items.length) {
    throw new Error('The programme needs an ID, title, and at least one activity.');
  }
  resolveClockWindow(event);
  validateProgrammeBudget(event.items);
}

export const OfflinePlannerStorage = {
  list(): EventModel[] { return read().programmes; },
  save(event: EventModel, expectedUpdatedAt?: string): EventModel {
    validate(event);
    const data = read();
    const index = data.programmes.findIndex(item => item.id === event.id);
    if (index >= 0 && expectedUpdatedAt !== data.programmes[index].updatedAt) throw new Error(`“${event.name}” changed on this device. Reopen it before saving.`);
    const saved = { ...event, updatedAt: new Date().toISOString() };
    if (index >= 0) data.programmes[index] = saved;
    else data.programmes.push(saved);
    localStorage.setItem(KEY, JSON.stringify(data));
    return saved;
  },
  import(json: string): EventModel {
    let event: unknown;
    try { event = JSON.parse(json); } catch (cause) { throw new Error(`Programme file is invalid JSON: ${(cause as Error).message}`); }
    validate(event as EventModel);
    const existing = read().programmes.find(item => item.id === (event as EventModel).id);
    if (existing) throw new Error(`“${existing.name}” is already on this device. Open that copy instead of overwriting it.`);
    return this.save(event as EventModel);
  }
};
