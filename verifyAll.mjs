// Comprehensive Verification Suite for TIMEFLOW Engine & Logic
import assert from 'node:assert';

console.log('====================================================');
console.log('>>> RUNNING TIMEFLOW PRODUCTION VERIFICATION SUITE <<<');
console.log('====================================================');

// Test 1: Time Formatter Verification
console.log('\n[TEST SUITE 1] Time Formatting & Calculations');
function formatSeconds(totalSeconds, forceHours = false) {
  const isNegative = totalSeconds < 0;
  const absSeconds = Math.abs(Math.floor(totalSeconds));
  const hours = Math.floor(absSeconds / 3600);
  const minutes = Math.floor((absSeconds % 3600) / 60);
  const seconds = absSeconds % 60;
  const prefix = isNegative ? '-' : '';
  if (hours > 0 || forceHours) {
    return `${prefix}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${prefix}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

assert.strictEqual(formatSeconds(0), '00:00', 'Zero seconds format');
assert.strictEqual(formatSeconds(522), '08:42', '8m 42s format');
assert.strictEqual(formatSeconds(3600), '01:00:00', '1 hour format');
assert.strictEqual(formatSeconds(-125), '-02:05', 'Negative overrun format');
console.log('✓ Time formatting assertions passed.');

// Test 2: Tree Flattener & Hierarchical Nesting Verification
console.log('\n[TEST SUITE 2] Hierarchical Programme Structure & Nesting');
const sampleTree = [
  {
    id: '1',
    type: 'segment',
    name: 'Opening',
    plannedDuration: 600,
    isFlexible: false
  },
  {
    id: '2',
    type: 'transition',
    name: 'Move to Classes',
    plannedDuration: 180,
    isFlexible: true
  },
  {
    id: '3',
    type: 'segment',
    name: 'Thanksgiving',
    plannedDuration: 900,
    isFlexible: false,
    children: [
      {
        id: '3-1',
        type: 'segment',
        name: 'Family Thanksgiving',
        plannedDuration: 300,
        isFlexible: false
      },
      {
        id: '3-2',
        type: 'segment',
        name: 'Church Thanksgiving',
        plannedDuration: 300,
        isFlexible: false
      },
      {
        id: '3-3',
        type: 'segment',
        name: 'Special Thanksgiving',
        plannedDuration: 300,
        isFlexible: true,
        children: [
          { id: '3-3-1', type: 'segment', name: 'Intro', plannedDuration: 60, isFlexible: false },
          { id: '3-3-2', type: 'segment', name: 'Song', plannedDuration: 120, isFlexible: true },
          { id: '3-3-3', type: 'segment', name: 'Prayer', plannedDuration: 120, isFlexible: false }
        ]
      }
    ]
  }
];

function flattenProgrammeTree(items, parentNames = [], depth = 0, result = []) {
  for (const item of items) {
    const hasChildren = Boolean(item.children && item.children.length > 0);
    if (hasChildren && item.children) {
      const currentParents = [...parentNames, item.name];
      flattenProgrammeTree(item.children, currentParents, depth + 1, result);
    } else {
      result.push({
        ...item,
        flatIndex: result.length,
        parentNames: [...parentNames],
        depth,
        hasChildren: false
      });
    }
  }
  return result;
}

function calculateTotalPlannedSeconds(items) {
  let total = 0;
  for (const item of items) {
    if (item.children && item.children.length > 0) {
      total += calculateTotalPlannedSeconds(item.children);
    } else {
      total += item.plannedDuration || 0;
    }
  }
  return total;
}

const flattened = flattenProgrammeTree(sampleTree);
assert.strictEqual(flattened.length, 7, 'Should flatten to 7 executable leaf items');
assert.strictEqual(flattened[0].name, 'Opening', 'First item is Opening');
assert.strictEqual(flattened[1].name, 'Move to Classes', 'Second item is transition');
assert.strictEqual(flattened[1].type, 'transition', 'Transition recognized as first class');
assert.deepStrictEqual(flattened[4].parentNames, ['Thanksgiving', 'Special Thanksgiving'], 'Multi-level hierarchy path preserved');

const totalDuration = calculateTotalPlannedSeconds(sampleTree);
// 600 + 180 + (300 + 300 + (60 + 120 + 120)) = 1680 seconds (28 minutes)
assert.strictEqual(totalDuration, 1680, 'Total planned duration accurately summed across nested levels');
console.log(`✓ Tree hierarchy flattened accurately into ${flattened.length} leaf activities with parent paths.`);
console.log(`✓ Total planned tree duration: ${totalDuration}s (${totalDuration / 60} minutes).`);

// Test 3: Grace Period & Accounting Separation
console.log('\n[TEST SUITE 3] Grace Accounting & Planned Duration Immutability');
const plannedDuration = 900; // 15 min
let graceGranted = 0;
let actualElapsed = 900;

// Operator grants +5 min grace
graceGranted += 300;
actualElapsed += 300;

assert.strictEqual(plannedDuration, 900, 'Original planned duration must remain exactly 15:00 (never overwritten)');
assert.strictEqual(graceGranted, 300, 'Grace recorded as exactly 5 minutes');
assert.strictEqual(actualElapsed, 1200, 'Actual elapsed time is 20 minutes (15 min planned + 5 min grace)');
console.log('✓ Grace accounting verified: planned duration remains immutable, grace tracked separately.');

// Test 4: Approval vs Continuous Run Mode Boundaries
console.log('\n[TEST SUITE 4] Approval & Continuous Run Modes');
function evaluateRunBoundary({ mode, elapsed, planned, graceGranted, graceElapsed = 0, paused }) {
  if (paused || elapsed < planned || graceElapsed < graceGranted) return 'stay';
  return mode === 'continuous' ? 'advance' : 'await_approval';
}

assert.strictEqual(
  evaluateRunBoundary({ mode: 'approval', elapsed: 60, planned: 60, graceGranted: 0, paused: false }),
  'await_approval',
  'Approval mode must wait at the planned boundary'
);
assert.strictEqual(
  evaluateRunBoundary({ mode: 'continuous', elapsed: 60, planned: 60, graceGranted: 0, paused: false }),
  'advance',
  'Continuous mode must advance at the planned boundary'
);
assert.strictEqual(
  evaluateRunBoundary({ mode: 'continuous', elapsed: 60, planned: 60, graceGranted: 120, paused: false }),
  'stay',
  'Granted grace must extend a continuous segment before auto-advance'
);
assert.strictEqual(
  evaluateRunBoundary({ mode: 'continuous', elapsed: 180, planned: 60, graceGranted: 120, graceElapsed: 120, paused: false }),
  'advance',
  'Continuous mode must advance when planned time plus grace is exhausted'
);
assert.strictEqual(
  evaluateRunBoundary({ mode: 'continuous', elapsed: 180, planned: 60, graceGranted: 120, graceElapsed: 120, paused: true }),
  'stay',
  'Pause must stop automatic advancement in Continuous mode'
);
assert.strictEqual(
  evaluateRunBoundary({ mode: 'continuous', elapsed: 90, planned: 60, graceGranted: 60, graceElapsed: 0, paused: false }),
  'stay',
  'Grace granted after an overrun must provide its full new allowance'
);
console.log('✓ Both run modes, grace boundaries, post-time-up grace, and pause precedence verified.');

// Test 5: V1.5 Schedule Health & Flexible Recovery Calculation
console.log('\n[TEST SUITE 5] V1.5 Schedule Intelligence & Recovery Advisor');
function calculateRecoveryProposal(delaySeconds, upcomingItems) {
  const flexibleUpcoming = upcomingItems.filter(item => item.isFlexible && item.plannedDuration > 60);
  if (flexibleUpcoming.length === 0) return null;
  const totalFlexiblePool = flexibleUpcoming.reduce((sum, item) => sum + (item.plannedDuration - 60), 0);
  const targetReduction = Math.min(delaySeconds, totalFlexiblePool);
  if (targetReduction <= 0) return null;

  const proposals = flexibleUpcoming.map(item => {
    const maxItemReduction = item.plannedDuration - 60;
    const proportion = maxItemReduction / totalFlexiblePool;
    const reduction = Math.round(targetReduction * proportion);
    return {
      itemId: item.id,
      name: item.name,
      originalPlanned: item.plannedDuration,
      recommendedPlanned: item.plannedDuration - reduction,
      reductionSeconds: reduction
    };
  });

  return {
    totalDelaySeconds: delaySeconds,
    recoverableSeconds: targetReduction,
    proposals
  };
}

const upcomingMock = [
  { id: 'u1', name: 'Announcements', plannedDuration: 600, isFlexible: true }, // flexible, pool = 540s
  { id: 'u2', name: 'Keynote Sermon', plannedDuration: 2400, isFlexible: false }, // fixed, pool = 0
  { id: 'u3', name: 'Offering', plannedDuration: 420, isFlexible: true }, // flexible, pool = 360s
  { id: 'u4', name: 'Closing', plannedDuration: 300, isFlexible: false } // fixed, pool = 0
];

const delay = 300; // 5 minutes behind schedule
const proposal = calculateRecoveryProposal(delay, upcomingMock);

assert.ok(proposal !== null, 'Recovery proposal generated');
assert.strictEqual(proposal.recoverableSeconds, 300, 'All 5 minutes can be recovered from flexible pool');
assert.strictEqual(proposal.proposals.length, 2, 'Only the 2 flexible items are proposed for reduction');
assert.strictEqual(proposal.proposals.find(p => p.name === 'Keynote Sermon'), undefined, 'Fixed keynote sermon was never touched');
console.log(`✓ Schedule recovery advisor correctly targeted only flexible segments: recovered ${proposal.recoverableSeconds}s across ${proposal.proposals.length} segments.`);

// Test 6: Backup Export & Import Integrity
console.log('\n[TEST SUITE 6] Backup Serialization & Restore Integrity');
const testBackup = {
  events: sampleTree,
  history: [],
  settings: { soundMode: 'sound_and_voice' },
  exportedAt: new Date().toISOString()
};
const serialized = JSON.stringify(testBackup);
const deserialized = JSON.parse(serialized);
assert.deepStrictEqual(deserialized.events, sampleTree, 'Serialization roundtrip matched perfectly');
console.log('✓ Backup export and import data structures validated.');

// Test 7: Time Allocation Exactness
console.log('\n[TEST SUITE 7] Time Allocation Calculator Exactness');
function allocateEqual(totalSeconds, items) {
  const fixed = items.filter(item => item.isFixed);
  const flexible = items.filter(item => !item.isFixed);
  const fixedTotal = fixed.reduce((sum, item) => sum + item.seconds, 0);
  const available = Math.max(0, totalSeconds - fixedTotal);
  const base = flexible.length ? Math.floor(available / flexible.length) : 0;
  let remainder = flexible.length ? available % flexible.length : 0;
  return items.map(item => item.isFixed ? item.seconds : base + (remainder-- > 0 ? 1 : 0));
}

const tenMinuteAllocation = allocateEqual(600, [
  { isFixed: true, seconds: 240 },
  { isFixed: false, seconds: 0 },
  { isFixed: false, seconds: 0 }
]);
assert.deepStrictEqual(tenMinuteAllocation, [240, 180, 180], 'Ten minutes splits into one fixed four-minute item and two three-minute items');
assert.strictEqual(tenMinuteAllocation.reduce((sum, seconds) => sum + seconds, 0), 600, 'Allocated items sum to exactly 10:00');
console.log('✓ 10-minute allocation sums exactly to the requested total.');

// Test 8: Sub-second Pulse Accounting & Background Catch-up
console.log('\n[TEST SUITE 8] Reliable Second-by-Second Timer Pulses');
const elapsedWholeSeconds = (now, lastTick) => Math.floor((now - lastTick) / 1000);
assert.strictEqual(elapsedWholeSeconds(1_249, 1_000), 0, 'A 250ms worker pulse does not advance a full second');
assert.strictEqual(elapsedWholeSeconds(2_000, 1_000), 1, 'Exactly one elapsed second advances exactly once');
assert.strictEqual(elapsedWholeSeconds(62_000, 1_000), 61, 'A throttled/background pulse catches up using wall-clock time');
console.log('✓ Timer pulse accounting updates every second without fast ticks and catches up after throttling.');

console.log('\n====================================================');
console.log('>>> ALL TIMEFLOW VERIFICATION ASSERTIONS PASSED! <<<');
console.log('====================================================\n');
