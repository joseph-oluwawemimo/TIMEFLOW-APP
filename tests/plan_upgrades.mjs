import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { build } from 'esbuild';

console.log('>>> RUNNING PLAN UPGRADES VERIFICATION SUITE <<<');

// 1. UI & CSS Contracts
const css = fs.readFileSync('src/index.css', 'utf8');
assert.ok(css.includes('.tf-timer-tall'), '.tf-timer-tall must exist in src/index.css');
assert.ok(css.includes('scaleY(1.18)'), '.tf-timer-tall must scale Y cleanly without reducing width');

const craze = fs.readFileSync('src/components/common/CrazeTimerDisplay.tsx', 'utf8');
assert.ok(craze.includes('tf-timer-tall'), 'StageTimerGlyphText must apply tf-timer-tall');

const liveRoom = fs.readFileSync('src/components/live/LiveControlRoom.tsx', 'utf8');
assert.ok(!liveRoom.includes('FlipClockTimer'), 'FlipClockTimer must be removed from LiveControlRoom');
assert.ok(!liveRoom.includes('Flip Clock'), 'Flip Clock switcher must be removed from LiveControlRoom');
assert.ok(liveRoom.includes('End Turn &amp; Restart Loop'), 'Emergency Loop controls must be inside LiveControlRoom timer deck');

const remoteView = fs.readFileSync('src/components/remote/MobileRemoteControllerView.tsx', 'utf8');
const timerSection = remoteView.slice(remoteView.indexOf("activeTab === 'timer'"), remoteView.indexOf("activeTab === 'controls'"));
assert.ok(timerSection.includes("run(paused ? 'RESUME' : 'PAUSE')"), 'Phone remote timer tab must have Pause/Resume under timer');
assert.ok(timerSection.includes("RESTART_EVENT"), 'Phone remote timer tab must have Restart under timer');
assert.ok(timerSection.includes("TOGGLE_EMERGENCY_LOOP"), 'Phone remote timer tab must have Emergency Loop under timer');
console.log('✓ TEST 1 PASSED: CSS taller numerals, Flip view removal, and desktop/phone controls under timer.');

// 2. Bundle TS helpers for pure runtime assertions
const built = await build({
  stdin: {
    contents: `
      export { deriveTimerDisplayPhase } from './src/utils/timerPhase';
      export { TIMEFLOW_AI_ARRANGER_PROMPT, parseProgrammeSmartPaste, buildEventFromParsedDraft } from './src/services/programmeTextImporter';
      export { applyHierarchyDrop } from './src/utils/treeFlattener';
      export { buildEventTransferExport, parseTransferPayload, resolveAdditiveEventImport } from './src/services/eventBundleTransfer';
    `,
    resolveDir: process.cwd(),
    loader: 'ts'
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  define: { 'import.meta.hot': 'false' }
});

const sandbox = {
  module: { exports: {} },
  exports: {},
  console,
  Date,
  Math,
  JSON,
  Error,
  setTimeout,
  clearTimeout
};
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(built.outputFiles[0].text, sandbox);
const m = sandbox.module.exports;

// 3. Overtime negative digits (-00:01) & paused negative digits
{
  const extra = m.deriveTimerDisplayPhase({
    timerStatus: 'TIME_UP',
    runMode: 'approval',
    remainingSeconds: -6,
    plannedDurationSeconds: 60,
    overtimeSeconds: 6
  });
  assert.equal(extra.phase, 'EXTRA_TIME_BLINK');
  assert.equal(extra.digits, '-00:01');

  const pausedOver = m.deriveTimerDisplayPhase({
    timerStatus: 'PAUSED',
    runMode: 'approval',
    remainingSeconds: -4,
    plannedDurationSeconds: 60,
    isPaused: true
  });
  assert.equal(pausedOver.phase, 'PAUSED');
  assert.equal(pausedOver.digits, '-00:04');
  console.log('✓ TEST 2 PASSED: Extra time and paused overtime display minus (-00:01) numerals.');
}

// 4. Multi-level AI Prompt & 3-depth Importer
{
  assert.ok(m.TIMEFLOW_AI_ARRANGER_PROMPT.includes('Sub-Next Activity'), 'Prompt must document Sub-Next nesting');
  const input = `
EVENT: Revival Night
DATE: 2026-12-20
START: 06:00 PM
END: 08:00 PM
MODE: approval

1. Praise & Worship | 25:00 | Anchor: Choir
   - Opening Songs | 15:00
      * Chorus Intro | 05:00
      * High Praise | 10:00
   - Worship Flow | 10:00
2. Sermon | 45:00 | Anchor: Pastor
`;
  const draft = m.parseProgrammeSmartPaste(input);
  assert.equal(draft.rows.length, 6);
  assert.equal(draft.rows[0].depth, 0);
  assert.equal(draft.rows[1].depth, 1);
  assert.equal(draft.rows[2].depth, 2);
  assert.equal(draft.rows[3].depth, 2);
  const evt = m.buildEventFromParsedDraft(draft);
  assert.equal(evt.items.length, 2);
  assert.equal(evt.items[0].children.length, 2);
  assert.equal(evt.items[0].children[0].children.length, 2);
  assert.equal(evt.items[0].children[0].children[0].name, 'Chorus Intro');
  console.log('✓ TEST 3 PASSED: AI prompt and multi-level (depth 0/1/2) importer validated.');
}

// 5. WordPress-style applyHierarchyDrop: indent, overflow prompt trigger, auto-cap, auto-expand, outdent
{
  const items = [
    { id: 'a1', name: 'Main Praise', type: 'segment', plannedDuration: 600, isFlexible: true, warningThreshold: 0 },
    { id: 'a2', name: 'Special Song', type: 'segment', plannedDuration: 900, isFlexible: true, warningThreshold: 0 }
  ];
  const overflowRes = m.applyHierarchyDrop(items, 'a2', 'a1', 'indent');
  assert.equal(overflowRes.status, 'overflow');
  assert.equal(overflowRes.overflow.remainingInParent, 600);
  assert.equal(overflowRes.overflow.dragDuration, 900);

  const capped = m.applyHierarchyDrop(items, 'a2', 'a1', 'indent', 'cap');
  assert.equal(capped.status, 'applied');
  assert.equal(capped.items.length, 1);
  assert.equal(capped.items[0].plannedDuration, 600);
  assert.equal(capped.items[0].children[0].plannedDuration, 600);

  const expanded = m.applyHierarchyDrop(items, 'a2', 'a1', 'indent', 'expand');
  assert.equal(expanded.status, 'applied');
  assert.equal(expanded.items[0].plannedDuration, 900);
  assert.equal(expanded.items[0].children[0].plannedDuration, 900);

  const promoted = m.applyHierarchyDrop(expanded.items, 'a2', 'a2', 'outdent');
  assert.equal(promoted.status, 'applied');
  assert.equal(promoted.items.length, 2);
  assert.equal(promoted.items[1].id, 'a2');
  console.log('✓ TEST 4 PASSED: WordPress drag-to-indent, cap, expand, and outdent work cleanly.');
}

// 6. Single-event & multi-event WhatsApp/Bluetooth export + additive import
{
  const mkEvt = (id, name) => ({
    id,
    name,
    date: '2026-12-20',
    runMode: 'approval',
    items: [{ id: `${id}-1`, name: 'Intro', type: 'segment', plannedDuration: 300, isFlexible: true, warningThreshold: 0 }],
    isTemplate: false,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z'
  });

  const e1 = mkEvt('evt-1', 'Morning Prayer');
  const e2 = mkEvt('evt-2', 'Evening Service');
  const e3 = mkEvt('evt-3', 'Youth Hangout');

  const singleExport = m.buildEventTransferExport([e1]);
  assert.ok(singleExport.filename.endsWith('.timeflow.json'));
  const parsedSingle = m.parseTransferPayload(singleExport.json);
  assert.equal(parsedSingle.kind, 'events');
  assert.equal(parsedSingle.events.length, 1);

  const batchExport = m.buildEventTransferExport([e1, e2, e3]);
  assert.ok(batchExport.filename.endsWith('.timeflowpack.json'));
  const parsedBatch = m.parseTransferPayload(batchExport.json);
  assert.equal(parsedBatch.kind, 'events');
  assert.equal(parsedBatch.events.length, 3);

  const mergeCopy = m.resolveAdditiveEventImport(parsedBatch.events, [e1], 'copy');
  assert.equal(mergeCopy.addedEvents.length, 3);
  assert.notEqual(mergeCopy.addedEvents[0].id, 'evt-1');
  assert.ok(mergeCopy.addedEvents[0].name.includes('(Imported)'));

  const mergeSkip = m.resolveAdditiveEventImport(parsedBatch.events, [e1], 'skip');
  assert.equal(mergeSkip.skippedCount, 1);
  assert.equal(mergeSkip.addedEvents.length, 2);
  console.log('✓ TEST 5 PASSED: Single & multi-event JSON transfer + additive duplicate-safe import verified.');
}

console.log('🎉 ALL PLAN UPGRADE TESTS PASSED.');
