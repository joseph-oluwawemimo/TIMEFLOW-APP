import { EventModel } from '../types';
import { resolveClockWindow } from './clockSchedule';
import { validateProgrammeBudget } from './programmeBudget';

export interface TimeflowEventBundle {
  format: 'timeflow-bundle';
  version: 1;
  exportedAt: string;
  events: EventModel[];
}

export type ParsedTransferPayload =
  | {
      kind: 'events';
      events: EventModel[];
    }
  | {
      kind: 'full_backup';
      events: EventModel[];
      hasHistory: boolean;
      hasSettings: boolean;
      rawJson: string;
    };

function slugifyFilename(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'timeflow-event';
}

function validateSingleEvent(candidate: unknown): EventModel {
  const evt = candidate as EventModel;
  if (
    !evt ||
    typeof evt !== 'object' ||
    typeof evt.id !== 'string' ||
    !evt.id.trim() ||
    typeof evt.name !== 'string' ||
    !evt.name.trim() ||
    !Array.isArray(evt.items) ||
    evt.items.length === 0
  ) {
    throw new Error('Each imported event needs a valid ID, title, and at least one activity.');
  }
  resolveClockWindow(evt);
  validateProgrammeBudget(evt.items);
  return evt;
}

export function buildEventTransferExport(eventsToExport: EventModel[]): {
  filename: string;
  json: string;
  count: number;
} {
  if (!eventsToExport || eventsToExport.length === 0) {
    throw new Error('Select at least one event to export.');
  }
  const exportedAt = new Date().toISOString();

  if (eventsToExport.length === 1) {
    const single = eventsToExport[0];
    const payload = {
      ...single,
      format: 'timeflow-event',
      bundleVersion: 1,
      exportedAt
    };
    return {
      filename: `${slugifyFilename(single.name)}.timeflow.json`,
      json: JSON.stringify(payload, null, 2),
      count: 1
    };
  }

  const bundle: TimeflowEventBundle = {
    format: 'timeflow-bundle',
    version: 1,
    exportedAt,
    events: eventsToExport
  };
  return {
    filename: `timeflow-${eventsToExport.length}-events.timeflowpack.json`,
    json: JSON.stringify(bundle, null, 2),
    count: eventsToExport.length
  };
}

export function triggerJsonDownload(filename: string, jsonText: string): void {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseTransferPayload(rawText: string): ParsedTransferPayload {
  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`File is not valid JSON: ${(err as Error).message}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Empty or unsupported TIMEFLOW file.');
  }

  // Raw array of events
  if (Array.isArray(parsed)) {
    const events = parsed.map(validateSingleEvent);
    if (!events.length) throw new Error('The file contains zero events.');
    return { kind: 'events', events };
  }

  // Explicit multi-event bundle
  if (parsed.format === 'timeflow-bundle' || (Array.isArray(parsed.events) && !parsed.settings && !parsed.history)) {
    const rawList = Array.isArray(parsed.events) ? parsed.events : [];
    const events = rawList.map(validateSingleEvent);
    if (!events.length) throw new Error('The bundle contains zero events.');
    return { kind: 'events', events };
  }

  // Full TIMEFLOW backup
  if (Array.isArray(parsed.events) && (parsed.settings || parsed.history || parsed.hotkeys)) {
    const validEvents: EventModel[] = [];
    for (const item of parsed.events) {
      try {
        validEvents.push(validateSingleEvent(item));
      } catch {
        // Keep tolerant for partial backups; valid events can still be imported additively
      }
    }
    return {
      kind: 'full_backup',
      events: validEvents,
      hasHistory: Array.isArray(parsed.history) && parsed.history.length > 0,
      hasSettings: Boolean(parsed.settings),
      rawJson: rawText
    };
  }

  // Explicit wrapper { format: 'timeflow-event', event: {...} }
  if (parsed.format === 'timeflow-event' && parsed.event && !parsed.items) {
    return { kind: 'events', events: [validateSingleEvent(parsed.event)] };
  }

  // Single EventModel (or enriched single event with format marker)
  return { kind: 'events', events: [validateSingleEvent(parsed)] };
}

export type DuplicateConflictResolution = 'copy' | 'replace' | 'skip';

export interface AdditiveImportResult {
  addedEvents: EventModel[];
  replacedEvents: EventModel[];
  skippedCount: number;
}

export function resolveAdditiveEventImport(
  incomingEvents: EventModel[],
  existingEvents: EventModel[],
  resolution: DuplicateConflictResolution = 'copy'
): AdditiveImportResult {
  const existingIds = new Set(existingEvents.map(e => e.id));
  const addedEvents: EventModel[] = [];
  const replacedEvents: EventModel[] = [];
  let skippedCount = 0;

  for (const incoming of incomingEvents) {
    const copy: EventModel = JSON.parse(JSON.stringify(incoming));
    delete (copy as any).format;
    delete (copy as any).bundleVersion;
    delete (copy as any).exportedAt;

    if (!existingIds.has(copy.id)) {
      existingIds.add(copy.id);
      addedEvents.push({
        ...copy,
        updatedAt: new Date().toISOString()
      });
      continue;
    }

    if (resolution === 'skip') {
      skippedCount += 1;
    } else if (resolution === 'replace') {
      replacedEvents.push({
        ...copy,
        updatedAt: new Date().toISOString()
      });
    } else {
      const freshId = `event-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const alreadyNamed = existingEvents.some(e => e.name.trim().toLowerCase() === copy.name.trim().toLowerCase());
      existingIds.add(freshId);
      addedEvents.push({
        ...copy,
        id: freshId,
        name: alreadyNamed ? `${copy.name} (Imported)` : copy.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }
  }

  return { addedEvents, replacedEvents, skippedCount };
}
