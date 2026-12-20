import { EventModel, ProgrammeItem, RunMode } from '../types';
import { localDateKey, normalizeClock, resolveClockWindow } from './clockSchedule';
import { durationInput, parseDurationInput } from '../utils/timeInput';

export const TIMEFLOW_AI_ARRANGER_PROMPT = `Convert the event schedule notes or attached screenshot into ONE clean TIMEFLOW programme block. Output ONLY the formatted block below with no extra introduction or explanation:

EVENT: <Event Title>
DATE: <YYYY-MM-DD or today's date>
START: <HH:MM AM/PM, e.g. 09:00 AM>
END: <HH:MM AM/PM, e.g. 11:30 AM>
MODE: <approval or continuous>

1. <Main Activity Title> | <MM:SS> | Anchor: <Person Name if given> | <Flexible or Fixed> | Notes: <Optional note>
   - <Sub-Activity under #1> | <MM:SS> | Anchor: <Optional Name>
      * <Sub-Next Activity inside above Sub-Activity> | <MM:SS>
2. <Next Main Activity Title> | <MM:SS> | Anchor: <Person Name if given>

Strict Rules:
- Represent nested parts using indentation:
  * "1." (no indent) = Main Activity
  * "   -" (3 spaces) = Sub-Activity inside the Main Activity above it
  * "      *" (6 spaces) = Sub-Next Activity inside the Sub-Activity above it
- Child Time Containment: Nested sub-activities inside a parent MUST NOT exceed the parent's duration (for example, if Main Activity is 20:00, its sub-activities must total 20:00 or less).
- Always write durations in MM:SS (for example: 5 mins -> 05:00, 1 hr 15 mins -> 75:00, 45 secs -> 00:45).
- Keep exact chronological order and preserve speaker/anchor names wherever mentioned.
- If a duration is missing or unclear in the notes/image, write [MISSING TIME] instead of guessing.`;

export interface ParsedDraftRow {
  id: string;
  name: string;
  durationText: string;
  personInCharge: string;
  notes: string;
  isFlexible: boolean;
  isSubItem: boolean;
  depth?: number;
  parentId?: string;
  rawLine: string;
  errors: string[];
  warnings: string[];
}

export interface ParsedProgrammeDraft {
  eventName: string;
  date: string;
  startTime: string;
  targetEndTime: string;
  runMode: RunMode;
  headerWarnings: string[];
  rows: ParsedDraftRow[];
}

function makeId(prefix = 'imp'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function extractDurationToken(text: string): { durationText: string; cleanedText: string; found: boolean; warning?: string } {
  const working = text.trim();

  // Explicit [MISSING TIME] marker from AI prompt
  if (/\[MISSING\s*TIME\]/i.test(working)) {
    return {
      durationText: '',
      cleanedText: working.replace(/\[MISSING\s*TIME\]/ig, '').trim(),
      found: false
    };
  }

  // Clock range at start: e.g. 09:00 - 09:25 or 9:00 AM - 9:25 AM
  const rangeMatch = /^(\d{1,2}:[0-5]\d(?:\s*(?:AM|PM))?)\s*(?:-|to|–|—)\s*(\d{1,2}:[0-5]\d(?:\s*(?:AM|PM))?)\b[:\s-]*(.*)$/i.exec(working);
  if (rangeMatch) {
    try {
      const sNorm = normalizeClock(rangeMatch[1]);
      const eNorm = normalizeClock(rangeMatch[2]);
      const [sh, sm] = sNorm.split(':').map(Number);
      const [eh, em] = eNorm.split(':').map(Number);
      let diffMins = (eh * 60 + em) - (sh * 60 + sm);
      if (diffMins <= 0) diffMins += 12 * 60; // handle 12:45 - 1:15 without AM/PM
      if (diffMins > 0 && diffMins <= 1440) {
        return {
          durationText: durationInput(diffMins * 60),
          cleanedText: rangeMatch[3].trim(),
          found: true
        };
      }
    } catch {
      // fall through
    }
  }

  // Combined hour + min: "1h 15m", "1 hr 30 mins"
  const hmMatch = /\b(\d{1,2})\s*(?:hours?|hrs?|h)\s*(\d{1,2})\s*(?:minutes?|mins?|m)\b/i.exec(working);
  if (hmMatch) {
    const secs = (Number(hmMatch[1]) * 60 + Number(hmMatch[2])) * 60;
    return {
      durationText: durationInput(secs),
      cleanedText: (working.slice(0, hmMatch.index) + ' ' + working.slice(hmMatch.index + hmMatch[0].length)).trim(),
      found: true
    };
  }

  // Pure MM:SS token
  const mmssMatch = /(?:^|\s|\()(\d{1,4}:[0-5]\d)(?:\)|\s|$)/.exec(working);
  if (mmssMatch) {
    const idx = working.indexOf(mmssMatch[1]);
    return {
      durationText: mmssMatch[1],
      cleanedText: (working.slice(0, idx) + ' ' + working.slice(idx + mmssMatch[0].length)).replace(/[()]/g, ' ').trim(),
      found: true
    };
  }

  // Minutes or hours or seconds expression: "25 mins", "25m", "45 sec", "1 hour"
  const unitMatch = /\b(\d{1,4})\s*(hours?|hrs?|hr|minutes?|mins?|min|seconds?|secs?|sec|m|s|h)\b/i.exec(working);
  if (unitMatch) {
    const val = Number(unitMatch[1]);
    const unit = unitMatch[2].toLowerCase();
    let secs = val * 60;
    if (unit.startsWith('h')) secs = val * 3600;
    else if (unit.startsWith('s')) secs = val;
    if (secs > 0 && secs <= 86400) {
      return {
        durationText: durationInput(secs),
        cleanedText: (working.slice(0, unitMatch.index) + ' ' + working.slice(unitMatch.index + unitMatch[0].length)).trim(),
        found: true
      };
    }
  }

  return { durationText: '', cleanedText: working, found: false };
}

export function validateParsedRow(row: ParsedDraftRow): ParsedDraftRow {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!row.name.trim()) {
    errors.push('Activity title is empty.');
  }
  if (!row.durationText.trim()) {
    errors.push('Missing duration — enter MM:SS (e.g. 10:00).');
  } else {
    try {
      const secs = parseDurationInput(row.durationText);
      if (secs <= 0) errors.push('Duration must be at least 00:01.');
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  return { ...row, errors, warnings };
}

function stripFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```[a-zA-Z0-9_-]*\s*\n([\s\S]*?)\n?```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function parseProgrammeSmartPaste(rawInput: string): ParsedProgrammeDraft {
  const text = stripFences(rawInput);
  const defaultDate = localDateKey();

  if (!text) {
    return {
      eventName: 'Imported Event Programme',
      date: defaultDate,
      startTime: '',
      targetEndTime: '',
      runMode: 'approval',
      headerWarnings: ['Paste your AI output or rough event notes to begin.'],
      rows: []
    };
  }

  // 1. JSON detection
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      const obj = Array.isArray(parsed) ? { items: parsed } : parsed;
      const itemsRaw: any[] = Array.isArray(obj.items) ? obj.items : Array.isArray(obj.activities) ? obj.activities : [];
      const rows: ParsedDraftRow[] = [];

      const visit = (list: any[], parentId?: string, depth = 0) => {
        for (const entry of list) {
          if (!entry || typeof entry !== 'object') continue;
          const id = makeId();
          const sec = Number.isFinite(entry.plannedDuration)
            ? Number(entry.plannedDuration)
            : Number.isFinite(entry.durationSeconds)
            ? Number(entry.durationSeconds)
            : Number.isFinite(entry.minutes)
            ? Math.round(Number(entry.minutes) * 60)
            : 0;
          const durationText = sec > 0 ? durationInput(sec) : (typeof entry.duration === 'string' ? entry.duration : '');
          rows.push(validateParsedRow({
            id,
            name: String(entry.name || entry.title || '').trim(),
            durationText,
            personInCharge: String(entry.personInCharge || entry.anchor || entry.speaker || '').trim(),
            notes: String(entry.notes || '').trim(),
            isFlexible: typeof entry.isFlexible === 'boolean' ? entry.isFlexible : true,
            isSubItem: depth > 0,
            depth,
            parentId,
            rawLine: JSON.stringify(entry),
            errors: [],
            warnings: []
          }));
          if (Array.isArray(entry.children) && entry.children.length > 0) {
            visit(entry.children, id, depth + 1);
          }
        }
      };

      visit(itemsRaw, undefined, 0);

      return {
        eventName: String(obj.name || obj.eventName || obj.title || 'Imported Event Programme').trim(),
        date: typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date) ? obj.date : defaultDate,
        startTime: typeof obj.startTime === 'string' ? obj.startTime : '',
        targetEndTime: typeof (obj.targetEndTime || obj.endTime) === 'string' ? (obj.targetEndTime || obj.endTime) : '',
        runMode: obj.runMode === 'continuous' ? 'continuous' : 'approval',
        headerWarnings: rows.length === 0 ? ['JSON was parsed, but no activities array was found.'] : [],
        rows
      };
    } catch {
      // Fall through to text parser
    }
  }

  // 2. Structured TIMEFLOW text or freeform human notes parser
  const lines = text.split(/\r?\n/);
  let eventName = 'Imported Event Programme';
  let date = defaultDate;
  let startTime = '';
  let targetEndTime = '';
  let runMode: RunMode = 'approval';
  const headerWarnings: string[] = [];
  const rows: ParsedDraftRow[] = [];
  const ancestorStack: { indent: number; id: string }[] = [];

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const trimmed = rawLine.trim();

    // Check metadata header lines
    const metaMatch = /^(EVENT|TITLE|PROGRAMME|PROGRAM|DATE|START|END|MODE|RUN\s*MODE)\s*:\s*(.+)$/i.exec(trimmed);
    if (metaMatch) {
      const key = metaMatch[1].toUpperCase().replace(/\s+/g, '');
      const val = metaMatch[2].trim();
      if (key === 'EVENT' || key === 'TITLE' || key === 'PROGRAMME' || key === 'PROGRAM') {
        eventName = val;
      } else if (key === 'DATE') {
        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) date = val;
        else headerWarnings.push(`Date "${val}" was skipped (use YYYY-MM-DD); kept ${date}.`);
      } else if (key === 'START') {
        try { startTime = normalizeClock(val); }
        catch { startTime = val; headerWarnings.push(`Check Start Time format: "${val}".`); }
      } else if (key === 'END') {
        try { targetEndTime = normalizeClock(val); }
        catch { targetEndTime = val; headerWarnings.push(`Check End Time format: "${val}".`); }
      } else if (key === 'MODE' || key === 'RUNMODE') {
        runMode = /continuous|auto/i.test(val) ? 'continuous' : 'approval';
      }
      continue;
    }

    // Determine hierarchical indentation (supports Activity -> Sub-Activity -> Sub-Next)
    const leadingMatch = /^[\t ]*/.exec(rawLine)?.[0] || '';
    const indentWidth = leadingMatch.replace(/\t/g, '   ').length;
    const dotNumberDepthMatch = /^(\d+(?:\.\d+)+)\s+/.exec(trimmed);
    const effectiveIndent = dotNumberDepthMatch
      ? Math.max(indentWidth, (dotNumberDepthMatch[1].split('.').length - 1) * 3)
      : indentWidth;
    const isTopNumbered = /^\d+[.)]\s*/.test(trimmed) && indentWidth < 2;

    if (isTopNumbered || effectiveIndent < 2) {
      ancestorStack.length = 0;
    } else {
      while (ancestorStack.length > 0 && ancestorStack[ancestorStack.length - 1].indent >= effectiveIndent) {
        ancestorStack.pop();
      }
    }
    const parentId = ancestorStack.length > 0 ? ancestorStack[ancestorStack.length - 1].id : undefined;
    const depth = ancestorStack.length;
    const isSub = Boolean(parentId);

    // Strip list prefixes like "1.", "1.1.", "1)", "-", "*", "•"
    const cleanBullet = trimmed.replace(/^(?:\d+(?:\.\d+)*[.)]?\s+|[-*•+↳]+\s*)/, '').trim();
    if (!cleanBullet) continue;

    // Split by pipe "|" if structured
    if (cleanBullet.includes('|')) {
      const parts = cleanBullet.split('|').map(p => p.trim()).filter(Boolean);
      const rawTitle = parts[0] || '';
      let durationText = '';
      let personInCharge = '';
      let notes = '';
      let isFlexible = true;

      for (let i = 1; i < parts.length; i++) {
        const seg = parts[i];
        if (/^\[MISSING\s*TIME\]$/i.test(seg)) {
          durationText = '';
        } else if (/^anchor\s*:|^speaker\s*:|^minister\s*:|^by\s*:/i.test(seg)) {
          personInCharge = seg.replace(/^(?:anchor|speaker|minister|by)\s*:\s*/i, '').trim();
        } else if (/^notes?\s*:/i.test(seg)) {
          notes = seg.replace(/^notes?\s*:\s*/i, '').trim();
        } else if (/^(?:fixed|locked)$/i.test(seg)) {
          isFlexible = false;
        } else if (/^flexible$/i.test(seg)) {
          isFlexible = true;
        } else if (!durationText) {
          const parsedDur = extractDurationToken(seg);
          if (parsedDur.found) durationText = parsedDur.durationText;
          else if (!notes) notes = seg;
        } else if (!personInCharge) {
          personInCharge = seg;
        }
      }

      // Check if time was tucked inside the title part too
      let finalTitle = rawTitle;
      if (!durationText) {
        const fromTitle = extractDurationToken(rawTitle);
        if (fromTitle.found) {
          durationText = fromTitle.durationText;
          finalTitle = fromTitle.cleanedText;
        }
      }

      const id = makeId();
      ancestorStack.push({ indent: effectiveIndent, id });
      rows.push(validateParsedRow({
        id,
        name: finalTitle,
        durationText,
        personInCharge,
        notes,
        isFlexible,
        isSubItem: isSub,
        depth,
        parentId,
        rawLine: trimmed,
        errors: [],
        warnings: []
      }));
      continue;
    }

    // Unstructured human line: extract anchor markers "(by Name)", "(Anchor: Name)", "- Anchor: Name"
    let working = cleanBullet;
    let personInCharge = '';
    const anchorMatch = /(?:\(|\b)(?:anchor|speaker|by)\s*:\s*([^)|\n]+)\)?/i.exec(working)
      || /\(\s*by\s+([^)\n]+)\s*\)/i.exec(working)
      || /\banchored\s+by\s+([^,;\n-]+)/i.exec(working);
    if (anchorMatch) {
      personInCharge = anchorMatch[1].trim();
      working = (working.slice(0, anchorMatch.index) + ' ' + working.slice(anchorMatch.index + anchorMatch[0].length)).trim();
    }

    const durResult = extractDurationToken(working);
    let cleanTitle = durResult.cleanedText
      .replace(/^[-–—:|,\s]+/, '')
      .replace(/[-–—:|,\s]+$/, '')
      .trim();

    // Remove stray leftover parentheses around old anchor or time
    cleanTitle = cleanTitle.replace(/\(\s*\)/g, '').trim();

    const id = makeId();
    ancestorStack.push({ indent: effectiveIndent, id });
    rows.push(validateParsedRow({
      id,
      name: cleanTitle,
      durationText: durResult.durationText,
      personInCharge,
      notes: '',
      isFlexible: true,
      isSubItem: isSub,
      depth,
      parentId,
      rawLine: trimmed,
      errors: [],
      warnings: []
    }));
  }

  return {
    eventName,
    date,
    startTime,
    targetEndTime,
    runMode,
    headerWarnings,
    rows
  };
}

export function buildEventFromParsedDraft(draft: ParsedProgrammeDraft): EventModel {
  const cleanTitle = draft.eventName.trim();
  if (!cleanTitle) throw new Error('Event title is required.');
  if (draft.rows.length === 0) throw new Error('Add or paste at least one activity.');

  const normalizedStart = draft.startTime.trim() ? normalizeClock(draft.startTime) : undefined;
  const normalizedEnd = draft.targetEndTime.trim() ? normalizeClock(draft.targetEndTime) : undefined;
  resolveClockWindow({
    date: draft.date,
    startTime: normalizedStart,
    targetEndTime: normalizedEnd
  });

  const validatedRows = draft.rows.map(validateParsedRow);
  const firstBroken = validatedRows.find(r => r.errors.length > 0);
  if (firstBroken) {
    throw new Error(`Fix "${firstBroken.name || 'Unnamed activity'}": ${firstBroken.errors[0]}`);
  }

  const rootItems: ProgrammeItem[] = [];
  const itemById = new Map<string, ProgrammeItem>();

  for (const row of validatedRows) {
    const secs = parseDurationInput(row.durationText);
    const progItem: ProgrammeItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'segment',
      name: row.name.trim(),
      plannedDuration: secs,
      personInCharge: row.personInCharge.trim() || undefined,
      notes: row.notes.trim() || undefined,
      isFlexible: row.isFlexible,
      warningThreshold: 0,
      soundMode: 'bell_only',
      bellTone: 'timeflow_hand_bell',
      voiceMode: 'tts'
    };

    itemById.set(row.id, progItem);
    if (row.parentId && itemById.has(row.parentId)) {
      const parent = itemById.get(row.parentId)!;
      parent.children = parent.children || [];
      parent.children.push(progItem);
    } else {
      rootItems.push(progItem);
    }
  }

  // Ensure every parent duration bottom-up covers sum of its nested sub-items
  const enforceParentCoversChildren = (node: ProgrammeItem): void => {
    if (!node.children || node.children.length === 0) return;
    node.children.forEach(enforceParentCoversChildren);
    const childSum = node.children.reduce((sum, c) => sum + c.plannedDuration, 0);
    if (childSum > node.plannedDuration) {
      node.plannedDuration = childSum;
    }
  };
  rootItems.forEach(enforceParentCoversChildren);

  const now = new Date().toISOString();
  return {
    id: `event-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: cleanTitle,
    date: draft.date || localDateKey(),
    startTime: normalizedStart,
    targetEndTime: normalizedEnd,
    runMode: draft.runMode,
    soundMode: 'bell_only',
    bellTone: 'timeflow_hand_bell',
    voiceMode: 'tts',
    items: rootItems,
    isTemplate: false,
    createdAt: now,
    updatedAt: now
  };
}
