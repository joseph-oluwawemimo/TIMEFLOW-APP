import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: `export * from './src/services/programmeExportData'; export * from './src/services/imagePdfWriter'; export * from './src/utils/announcements';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false });
const { buildProgrammeExportRows, buildPersonalProgrammeMessage, parseProgrammeStart, programmeFileName, createImagePdf, buildStartAnnouncement, buildTimeUpAnnouncement } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const item = (id, seconds, extra = {}) => ({ id, name: id, type: 'segment', plannedDuration: seconds, isFlexible: false, warningThreshold: 0, ...extra });
const event = { id: 'export-qa', name: 'Programme QA', date: '2026-10-13', createdAt: '', updatedAt: '', items: [
  item('Opening', 120, { personInCharge: 'Prayer Leader', personPhone: '+2348012345678' }),
  item('Worship', 300, { speaker: { name: 'Legacy Lead', role: 'Leader' } }),
  item('Group', 999, { children: [item('Hymn', 180, { personInCharge: 'Choir Lead' }), item('Closing', 120)] })
] };
const relative = buildProgrammeExportRows(event);
assert.equal(relative.length, 4);
assert.deepEqual(relative.map(row => row.startOffsetSeconds), [0, 120, 420, 600]);
assert.equal(relative[3].endOffsetSeconds, 720);
assert.equal(relative[2].parentNames[0], 'Group');
assert.equal(relative[0].personInCharge, 'Prayer Leader');
assert.equal(relative[0].personPhone, '+2348012345678');
assert.equal(relative[1].personInCharge, 'Legacy Lead');
assert.equal(relative[2].startLabel, '+07:00');
assert.deepEqual(buildProgrammeExportRows(event, '09:00').map(row => row.startLabel), ['09:00:00', '09:02:00', '09:07:00', '09:10:00']);
const personal = buildPersonalProgrammeMessage(event, buildProgrammeExportRows(event, '09:00'), 2, true);
assert.match(personal, /Hello Choir Lead/);
assert.match(personal, /under Group/);
assert.match(personal, /09:07:00–09:10:00/);
assert.match(personal, /Worship.*Legacy Lead.*before your part/);
assert.match(personal, /Closing.*after your part/);
assert.match(buildPersonalProgrammeMessage(event, relative, 0, false), /Your part opens the programme/);
assert.match(buildPersonalProgrammeMessage(event, relative, 3, false), /Your part closes the programme/);
assert.equal(buildProgrammeExportRows(event, '23:58')[1].startLabel, '00:00:00 (+1d)');
assert.equal(parseProgrammeStart(''), null);
assert.throws(() => parseProgrammeStart('25:00'), /valid start time/);
assert.throws(() => buildProgrammeExportRows({ ...event, items: [] }), /at least one/);
assert.throws(() => buildProgrammeExportRows({ ...event, items: [item('Bad timing', NaN)] }), /Bad timing/);
assert.equal(programmeFileName('Sunday Worship / Service'), 'sunday-worship-service');
assert.equal(buildTimeUpAnnouncement('Praise and worship', 'Hymn'), 'Praise and worship. Time is over. Hymn. Time is starting.');
assert.equal(buildTimeUpAnnouncement('Closing'), 'Closing. Time is over.');
assert.equal(buildStartAnnouncement(' Hymn '), 'Hymn. Time is starting.');

// Check real PDF object offsets and page structure; visual/JPEG validity is
// additionally checked against the actual browser-generated programme file.
const pdf = createImagePdf([{ bytes: Uint8Array.from([255, 216, 255, 217]), width: 1240, height: 1754 }, { bytes: Uint8Array.from([255, 216, 255, 217]), width: 1240, height: 1754 }]);
const text = Buffer.from(pdf).toString('latin1');
assert.ok(text.startsWith('%PDF-1.4'));
assert.match(text, /\/Count 2/);
const xrefOffset = Number(text.match(/startxref\n(\d+)/)[1]);
assert.equal(text.slice(xrefOffset, xrefOffset + 4), 'xref');
const entries = text.slice(xrefOffset).split('\n').slice(3, 11);
entries.forEach((entry, index) => assert.ok(text.slice(Number(entry.slice(0, 10))).startsWith(`${index + 1} 0 obj`)));
assert.throws(() => createImagePdf([]), /No programme pages/);
console.log('✓ Programme exports: nested order, people, exact durations, start times, midnight rollover, validation, PDF offsets, and short announcement wording passed.');
