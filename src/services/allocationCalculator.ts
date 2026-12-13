// Advanced Time Allocation Calculator Service
// Intelligently distributes meeting/service time across fixed and dynamic segments.
import { TimeAllocationItem, TimeAllocationResult, AllocationDistributionMode } from '../types';

export class TimeAllocationCalculatorService {
  /**
   * Calculates time distribution given total duration and a list of items (some fixed, some dynamic).
   */
  public static calculate(
    totalDurationSeconds: number,
    items: TimeAllocationItem[],
    mode: AllocationDistributionMode = 'equal'
  ): TimeAllocationResult {
    // 1. Separate fixed vs dynamic
    const fixedItems = items.filter(i => i.isFixed);
    const dynamicItems = items.filter(i => !i.isFixed);

    const fixedDurationSeconds = fixedItems.reduce((acc, item) => acc + (item.durationSeconds || 0), 0);
    const remainingDurationSeconds = Math.max(0, totalDurationSeconds - fixedDurationSeconds);
    const remainingCount = dynamicItems.length;

    // Equal allocation per remaining activity
    const equalPerItemSeconds = remainingCount > 0 
      ? Math.floor(remainingDurationSeconds / remainingCount) 
      : 0;

    // Remaining seconds after equal integer division (to distribute rounding seconds)
    const remainderSeconds = remainingCount > 0
      ? remainingDurationSeconds % remainingCount
      : 0;

    let computedItems: TimeAllocationResult['items'] = [];

    if (mode === 'equal') {
      computedItems = items.map(item => {
        if (item.isFixed) {
          return {
            id: item.id,
            name: item.name,
            isFixed: true,
            assignedSeconds: item.durationSeconds,
            weight: item.weight
          };
        }
        // Give remainder seconds to the first few dynamic items
        const dynamicIndex = dynamicItems.findIndex(d => d.id === item.id);
        const bonus = dynamicIndex < remainderSeconds ? 1 : 0;
        return {
          id: item.id,
          name: item.name,
          isFixed: false,
          assignedSeconds: equalPerItemSeconds + bonus,
          weight: item.weight
        };
      });
    } else if (mode === 'proportional') {
      const totalWeight = dynamicItems.reduce((acc, item) => acc + (item.weight && item.weight > 0 ? item.weight : 1), 0);

      // Largest-remainder allocation guarantees that the final whole-second
      // assignments add up to the requested total exactly.
      const shares = dynamicItems.map(item => {
        const weight = item.weight && item.weight > 0 ? item.weight : 1;
        const exact = totalWeight > 0 ? (weight / totalWeight) * remainingDurationSeconds : 0;
        return { id: item.id, weight, base: Math.floor(exact), remainder: exact - Math.floor(exact) };
      });
      let secondsLeft = remainingDurationSeconds - shares.reduce((sum, share) => sum + share.base, 0);
      [...shares]
        .sort((a, b) => b.remainder - a.remainder)
        .forEach(share => {
          if (secondsLeft > 0) {
            share.base += 1;
            secondsLeft -= 1;
          }
        });

      computedItems = items.map(item => {
        if (item.isFixed) {
          return {
            id: item.id,
            name: item.name,
            isFixed: true,
            assignedSeconds: item.durationSeconds,
            weight: item.weight
          };
        }
        const share = shares.find(candidate => candidate.id === item.id)!;
        return {
          id: item.id,
          name: item.name,
          isFixed: false,
          assignedSeconds: share.base,
          weight: share.weight
        };
      });
    } else {
      // Manual mode keeps existing assigned seconds
      computedItems = items.map(item => ({
        id: item.id,
        name: item.name,
        isFixed: item.isFixed,
        assignedSeconds: item.durationSeconds,
        weight: item.weight
      }));
    }

    return {
      totalDurationSeconds,
      fixedDurationSeconds,
      remainingDurationSeconds,
      remainingItemsCount: remainingCount,
      equalPerItemSeconds,
      items: computedItems
    };
  }

  /**
   * Helper to format seconds as MM:SS or HH:MM:SS
   */
  public static formatSeconds(totalSecs: number): string {
    const isNegative = totalSecs < 0;
    const abs = Math.abs(Math.floor(totalSecs));
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    const prefix = isNegative ? '-' : '';

    if (h > 0) {
      return `${prefix}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${prefix}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
}
