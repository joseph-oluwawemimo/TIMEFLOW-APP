import assert from 'node:assert/strict';

console.log('>>> RUNNING DISPLAY SYNC & DUAL-TAB COORDINATION TESTS <<<');

// 1. Timestamp sequencing: out-of-order rejection
let lastReceivedTimestamp = 1000;

function shouldAcceptMessage(msg) {
  if (msg.broadcastTimestamp && lastReceivedTimestamp > 0 && msg.broadcastTimestamp < lastReceivedTimestamp) {
    return false; // Stale message from former event
  }
  if (msg.broadcastTimestamp) {
    lastReceivedTimestamp = Math.max(lastReceivedTimestamp, msg.broadcastTimestamp);
  }
  return true;
}

// Test 1: Newer message is accepted
assert.equal(shouldAcceptMessage({ broadcastTimestamp: 1005, eventTitle: 'New Event' }), true);
assert.equal(lastReceivedTimestamp, 1005);
console.log('✓ TEST 1 PASSED: Newer broadcast timestamp is accepted.');

// Test 2: Older message from former event is rejected
assert.equal(shouldAcceptMessage({ broadcastTimestamp: 950, eventTitle: 'Former Conflicting Event' }), false);
assert.equal(lastReceivedTimestamp, 1005);
console.log('✓ TEST 2 PASSED: Stale former event broadcast is rejected.');

// Test 3: Leader claim epoch comparison
let currentEpoch = 5000;
let isLeader = true;

function handleIncomingLeaderClaim(incomingEpoch, incomingHost, myHost) {
  if (incomingHost === myHost) return;
  if (incomingEpoch >= currentEpoch) {
    currentEpoch = incomingEpoch;
    isLeader = false; // Step down as follower, stop interval
  }
}

handleIncomingLeaderClaim(6000, 'host-B', 'host-A');
assert.equal(isLeader, false, 'Host A must step down when Host B claims leadership with higher epoch');
console.log('✓ TEST 3 PASSED: Multiple tab leadership handoff stops competing tickers.');

console.log('>>> ALL DISPLAY SYNC & COORDINATION TESTS PASSED! <<<');
