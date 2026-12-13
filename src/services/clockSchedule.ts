import { EventModel, ProgrammeItem } from '../types';
import { flattenProgrammeTree } from '../utils/treeFlattener';

export interface ClockWindow {
  startAt: Date | null;
  targetAt: Date | null;
  latestAt: Date | null;
  budgetSeconds: number | null;
}

export interface BudgetSummary {
  windowSeconds: number | null;
  fixedSeconds: number;
  flexibleSeconds: number;
  assignedSeconds: number;
  unallocatedSeconds: number | null;
}

export interface ClockPosition {
  index: number;
  elapsedSeconds: number;
  beforeStart: boolean;
  beyondPlan: boolean;
}

export function localDateKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function normalizeClock(value: string): string {
  const trimmed = value.trim();
  const match = /^(\d{1,2}):([0-5]\d)(?:\s*(AM|PM))?$/i.exec(trimmed);
  if (!match) throw new Error(`Invalid clock time “${value}”. Enter HH:MM.`);
  let hour = Number(match[1]);
  if (match[3]) {
    if (hour < 1 || hour > 12) throw new Error(`Invalid clock hour in “${value}”.`);
    hour = (hour % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  } else if (hour > 23) throw new Error(`Invalid clock hour in “${value}”.`);
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
}

export function localDateTime(date: string, clock: string, nextDay = false): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error('Choose a valid event date.');
  const [hour, minute] = normalizeClock(clock).split(':').map(Number);
  const base = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hour, minute);
  if (Number.isNaN(base.getTime()) || base.getFullYear() !== Number(match[1]) ||
    base.getMonth() !== Number(match[2]) - 1 || base.getDate() !== Number(match[3])) {
    throw new Error('Choose a valid event date.');
  }
  if (nextDay) base.setDate(base.getDate() + 1);
  return base;
}

export function resolveClockWindow(event: Pick<EventModel, 'date' | 'startTime' | 'targetEndTime' | 'latestEndTime' | 'targetEndNextDay' | 'latestEndNextDay'>): ClockWindow {
  const startAt = event.startTime?.trim() ? localDateTime(event.date, event.startTime) : null;
  const targetAt = event.targetEndTime?.trim() ? localDateTime(event.date, event.targetEndTime, event.targetEndNextDay) : null;
  const latestAt = event.latestEndTime?.trim() ? localDateTime(event.date, event.latestEndTime, event.latestEndNextDay) : null;
  if (startAt && targetAt && targetAt <= startAt) throw new Error('Target end must be after the planned start. Select next day for an overnight event.');
  if (latestAt && !targetAt) throw new Error('Enter a target end before adding a latest acceptable end.');
  if (latestAt && targetAt && latestAt < targetAt) throw new Error('Latest acceptable end must be at or after the target end.');
  return { startAt, targetAt, latestAt, budgetSeconds: startAt && targetAt ? Math.round((targetAt.getTime() - startAt.getTime()) / 1000) : null };
}

export function summarizeBudget(items: ProgrammeItem[], windowSeconds: number | null): BudgetSummary {
  const leaves = flattenProgrammeTree(items);
  const fixedSeconds = leaves.filter(item => !item.isFlexible).reduce((sum, item) => sum + item.plannedDuration, 0);
  const flexibleSeconds = leaves.filter(item => item.isFlexible).reduce((sum, item) => sum + item.plannedDuration, 0);
  return { windowSeconds, fixedSeconds, flexibleSeconds, assignedSeconds: fixedSeconds + flexibleSeconds,
    unallocatedSeconds: windowSeconds === null ? null : windowSeconds - fixedSeconds - flexibleSeconds };
}

export function suggestClockPosition(items: ProgrammeItem[], startAt: Date, now: Date): ClockPosition {
  const leaves = flattenProgrammeTree(items);
  if (!leaves.length) throw new Error('Add at least one activity before starting.');
  let elapsed = Math.floor((now.getTime() - startAt.getTime()) / 1000);
  if (elapsed < 0) return { index: 0, elapsedSeconds: 0, beforeStart: true, beyondPlan: false };
  for (let index = 0; index < leaves.length; index++) {
    if (elapsed < leaves[index].plannedDuration) return { index, elapsedSeconds: elapsed, beforeStart: false, beyondPlan: false };
    elapsed -= leaves[index].plannedDuration;
  }
  return { index: leaves.length - 1, elapsedSeconds: leaves[leaves.length - 1].plannedDuration + elapsed, beforeStart: false, beyondPlan: true };
}

export interface RebalanceResult {
  requiredSeconds: number;
  recoveredSeconds: number;
  shortfallSeconds: number;
  changes: { itemId: string; oldSeconds: number; newSeconds: number }[];
}

export function proposeDeadlineRebalance(items: ProgrammeItem[], activeIndex: number, currentRemaining: number, deadline: Date, now: Date): RebalanceResult {
  const upcoming = flattenProgrammeTree(items).slice(activeIndex + 1);
  const available = Math.max(0, Math.floor((deadline.getTime() - now.getTime()) / 1000));
  const requiredSeconds = Math.max(0, currentRemaining + upcoming.reduce((sum, item) => sum + item.plannedDuration, 0) - available);
  const candidates = upcoming.filter(item => item.isFlexible).map(item => ({ item,
    capacity: Math.max(0, item.plannedDuration - Math.max(1, item.minDuration ?? 60)) })).filter(entry => entry.capacity > 0);
  const pool = candidates.reduce((sum, entry) => sum + entry.capacity, 0);
  const recoveredSeconds = Math.min(requiredSeconds, pool);
  let allocated = 0;
  const shares = candidates.map(({ item, capacity }) => { const exact = recoveredSeconds * capacity / pool;
    const base = Math.floor(exact); allocated += base; return { item, capacity, cut: base, fraction: exact - base }; });
  shares.sort((a, b) => b.fraction - a.fraction || a.item.flatIndex - b.item.flatIndex);
  for (const share of shares) { if (allocated >= recoveredSeconds) break; share.cut++; allocated++; }
  const changes = shares.filter(share => share.cut > 0).sort((a, b) => a.item.flatIndex - b.item.flatIndex)
    .map(share => ({ itemId: share.item.id, oldSeconds: share.item.plannedDuration, newSeconds: share.item.plannedDuration - share.cut }));
  return { requiredSeconds, recoveredSeconds, shortfallSeconds: requiredSeconds - recoveredSeconds, changes };
}
