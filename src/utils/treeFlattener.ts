import { ProgrammeItem } from '../types';

export interface FlattenedItem extends ProgrammeItem {
  flatIndex: number;
  parentNames: string[];
  parentIds: string[];
  depth: number;
  hasChildren: boolean;
}

export function flattenProgrammeTree(
  items: ProgrammeItem[],
  parentNames: string[] = [],
  depth: number = 0,
  result: FlattenedItem[] = [],
  parentIds: string[] = []
): FlattenedItem[] {
  for (const item of items) {
    const hasChildren = Boolean(item.children && item.children.length > 0);
    
    // If it has children, we add the children sequentially. If the parent itself is a container without distinct leaf execution,
    // we can either execute the leaf items, or if the container has duration and no children, execute itself.
    if (hasChildren && item.children) {
      // Parent container entry for visualization
      const currentParents = [...parentNames, item.name];
      flattenProgrammeTree(item.children, currentParents, depth + 1, result, [...parentIds, item.id]);
    } else {
      result.push({
        ...item,
        flatIndex: result.length,
        parentNames: [...parentNames],
        parentIds: [...parentIds],
        depth,
        hasChildren: false
      });
    }
  }
  return result;
}

export function calculateTotalPlannedSeconds(items: ProgrammeItem[]): number {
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

export function countTotalSegments(items: ProgrammeItem[]): number {
  let count = 0;
  for (const item of items) {
    if (item.children && item.children.length > 0) {
      count += countTotalSegments(item.children);
    } else {
      count += 1;
    }
  }
  return count;
}

// Tree immutability helpers for adding, deleting, updating, and reordering
export function updateItemInTree(
  items: ProgrammeItem[],
  id: string,
  updater: (item: ProgrammeItem) => ProgrammeItem
): ProgrammeItem[] {
  return items.map(item => {
    if (item.id === id) {
      return updater(item);
    }
    if (item.children && item.children.length > 0) {
      return {
        ...item,
        children: updateItemInTree(item.children, id, updater)
      };
    }
    return item;
  });
}

export function deleteItemFromTree(items: ProgrammeItem[], id: string): ProgrammeItem[] {
  return items
    .filter(item => item.id !== id)
    .map(item => {
      if (item.children && item.children.length > 0) {
        return {
          ...item,
          children: deleteItemFromTree(item.children, id)
        };
      }
      return item;
    });
}

export function addChildToTree(
  items: ProgrammeItem[],
  parentId: string,
  newItem: ProgrammeItem
): ProgrammeItem[] {
  return items.map(item => {
    if (item.id === parentId) {
      const existingChildren = item.children || [];
      return {
        ...item,
        children: [...existingChildren, newItem],
        expanded: true
      };
    }
    if (item.children && item.children.length > 0) {
      return {
        ...item,
        children: addChildToTree(item.children, parentId, newItem)
      };
    }
    return item;
  });
}

export function moveItemInArray<T>(list: T[], startIndex: number, endIndex: number): T[] {
  const result = Array.from(list);
  const [removed] = result.splice(startIndex, 1);
  result.splice(endIndex, 0, removed);
  return result;
}
