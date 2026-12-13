import { EventModel } from '../types';
import { flattenProgrammeTree } from '../utils/treeFlattener';
import { formatSeconds } from '../utils/timeFormatters';

export interface ProgrammeExportRow {
  number: number; id: string; name: string; parentNames: string[];
  personInCharge: string; personPhone: string; durationSeconds: number; durationLabel: string;
  startOffsetSeconds: number; endOffsetSeconds: number; startLabel: string; endLabel: string;
  isTransition: boolean;
}
export function parseProgrammeStart(value: string): number | null {
  if (!value.trim()) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Use a valid start time in HH:MM format.');
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 3600 + minutes * 60;
}
function scheduleTime(offset: number, start: number | null): string {
  if (start === null) return `+${formatSeconds(offset)}`;
  const total = start + offset, day = Math.floor(total / 86400);
  return `${formatSeconds(total % 86400, true)}${day ? ` (+${day}d)` : ''}`;
}
export function buildProgrammeExportRows(event: EventModel, startTime = ''): ProgrammeExportRow[] {
  const start = parseProgrammeStart(startTime);
  const leaves = flattenProgrammeTree(event.items);
  if (!leaves.length) throw new Error('Add at least one programme activity before exporting.');
  let offset = 0;
  return leaves.map((item, index) => {
    if (!Number.isFinite(item.plannedDuration) || item.plannedDuration < 0 || !Number.isInteger(item.plannedDuration)) throw new Error(`Invalid duration for activity "${item.name}". Use whole seconds.`);
    const startOffsetSeconds = offset;
    offset += item.plannedDuration;
    return {
      number: index + 1, id: item.id, name: item.name.trim() || 'Untitled activity', parentNames: item.parentNames,
      personInCharge: (item.personInCharge ?? item.speaker?.name ?? '').trim(), personPhone: (item.personPhone ?? '').trim(),
      durationSeconds: item.plannedDuration, durationLabel: formatSeconds(item.plannedDuration),
      startOffsetSeconds, endOffsetSeconds: offset,
      startLabel: scheduleTime(startOffsetSeconds, start), endLabel: scheduleTime(offset, start),
      isTransition: item.type === 'transition'
    };
  });
}

export function buildPersonalProgrammeMessage(event: EventModel, rows: ProgrammeExportRow[], index: number, hasClockStart: boolean): string {
  const row = rows[index];
  if (!row) throw new Error(`Cannot make a personal message: activity ${index + 1} does not exist.`);
  const previous = rows[index - 1], next = rows[index + 1];
  const describe = (item: ProgrammeExportRow) => `“${item.name}”${item.personInCharge ? ` led by ${item.personInCharge}` : ''}`;
  const slot = hasClockStart ? `planned for ${row.startLabel}–${row.endLabel} (${row.durationLabel})` : `allocated ${row.durationLabel}`;
  const group = row.parentNames.length ? ` under ${row.parentNames.join(' › ')}` : '';
  return [
    `Hello ${row.personInCharge || 'there'},`,
    `You will take “${row.name}”${group} in “${event.name}” on ${event.date}, ${slot}.`,
    previous ? `${describe(previous)} comes immediately before your part.` : 'Your part opens the programme.',
    next ? `${describe(next)} takes over immediately after your part.` : 'Your part closes the programme.',
    hasClockStart ? `Please be ready before ${row.startLabel}.` : 'Please be ready before your part begins.'
  ].join(' ');
}

export function programmeFileName(name: string): string {
  return name.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 80).toLowerCase() || 'timeflow';
}
