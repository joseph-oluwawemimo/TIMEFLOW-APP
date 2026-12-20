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

export type DragHierarchyIntent = 'reorder' | 'indent' | 'outdent';

export interface HierarchyOverflowDetails {
  dragId: string;
  dragName: string;
  dragDuration: number;
  minRequiredForDragChildren: number;
  targetParentId: string;
  targetParentName: string;
  targetParentDuration: number;
  existingChildrenSum: number;
  remainingInParent: number;
  shortfallSeconds: number;
  intent: 'indent' | 'reorder';
  dropTargetId: string;
}

export type ApplyDragHierarchyResult =
  | { status: 'applied'; items: ProgrammeItem[]; nestedUnderId?: string }
  | { status: 'overflow'; overflow: HierarchyOverflowDetails }
  | { status: 'noop' };

function findNode(items: ProgrammeItem[], id: string): ProgrammeItem | undefined {
  for (const item of items) {
    if (item.id === id) return item;
    if (item.children?.length) {
      const found = findNode(item.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

function findParentNode(items: ProgrammeItem[], childId: string, currentParent?: ProgrammeItem): ProgrammeItem | undefined {
  for (const item of items) {
    if (item.id === childId) return currentParent;
    if (item.children?.length) {
      const found = findParentNode(item.children, childId, item);
      if (found !== undefined || item.children.some(c => c.id === childId)) {
        return found ?? item;
      }
    }
  }
  return undefined;
}

function findPrevSiblingId(items: ProgrammeItem[], targetId: string): string | undefined {
  for (let i = 0; i < items.length; i++) {
    if (items[i].id === targetId) return i > 0 ? items[i - 1].id : undefined;
    if (items[i].children?.length) {
      const found = findPrevSiblingId(items[i].children!, targetId);
      if (found) return found;
    }
  }
  return undefined;
}

function treeContainsId(node: ProgrammeItem, id: string): boolean {
  if (node.id === id) return true;
  return Boolean(node.children?.some(child => treeContainsId(child, id)));
}

function ensureAncestorsCoverChildren(items: ProgrammeItem[]): ProgrammeItem[] {
  return items.map(item => {
    if (!item.children || item.children.length === 0) return item;
    const nextChildren = ensureAncestorsCoverChildren(item.children);
    const childSum = nextChildren.reduce((sum, c) => sum + c.plannedDuration, 0);
    return {
      ...item,
      children: nextChildren,
      plannedDuration: Math.max(item.plannedDuration, childSum)
    };
  });
}

function insertAdjacentInTree(items: ProgrammeItem[], anchorId: string, nodeToInsert: ProgrammeItem): { next: ProgrammeItem[]; inserted: boolean } {
  const rootIdx = items.findIndex(i => i.id === anchorId);
  if (rootIdx >= 0) {
    const next = [...items];
    next.splice(rootIdx + 1, 0, nodeToInsert);
    return { next, inserted: true };
  }
  let inserted = false;
  const mapped = items.map(item => {
    if (item.children?.length) {
      const res = insertAdjacentInTree(item.children, anchorId, nodeToInsert);
      if (res.inserted) {
        inserted = true;
        return { ...item, children: res.next };
      }
    }
    return item;
  });
  return { next: mapped, inserted };
}

export function applyHierarchyDrop(
  items: ProgrammeItem[],
  dragId: string,
  dropTargetId: string,
  intent: DragHierarchyIntent,
  resolution?: 'cap' | 'expand'
): ApplyDragHierarchyResult {
  if (!dragId) return { status: 'noop' };
  const draggedNode = findNode(items, dragId);
  if (!draggedNode) return { status: 'noop' };

  // Outdent promotes nested item one level up, right after its current parent
  if (intent === 'outdent') {
    const parent = findParentNode(items, dragId);
    if (!parent) return { status: 'noop' };
    const withoutDrag = deleteItemFromTree(items, dragId);
    const inserted = insertAdjacentInTree(withoutDrag, parent.id, draggedNode);
    return inserted.inserted ? { status: 'applied', items: inserted.next } : { status: 'noop' };
  }

  // Determine effective parent target for indent (if dropped back onto itself after pulling right, use preceding sibling)
  const effectiveTargetId =
    intent === 'indent' && dropTargetId === dragId
      ? (findPrevSiblingId(items, dragId) || '')
      : dropTargetId;

  if (!effectiveTargetId || effectiveTargetId === dragId) return { status: 'noop' };
  if (treeContainsId(draggedNode, effectiveTargetId)) return { status: 'noop' };

  const withoutDrag = deleteItemFromTree(items, dragId);
  const dragChildrenSum = (draggedNode.children || []).reduce((s, c) => s + c.plannedDuration, 0);

  if (intent === 'indent') {
    const targetParent = findNode(withoutDrag, effectiveTargetId);
    if (!targetParent) return { status: 'noop' };
    const existingChildrenSum = (targetParent.children || []).reduce((s, c) => s + c.plannedDuration, 0);
    const remainingInParent = targetParent.plannedDuration - existingChildrenSum;

    if (draggedNode.plannedDuration > remainingInParent) {
      if (!resolution) {
        return {
          status: 'overflow',
          overflow: {
            dragId,
            dragName: draggedNode.name,
            dragDuration: draggedNode.plannedDuration,
            minRequiredForDragChildren: dragChildrenSum,
            targetParentId: targetParent.id,
            targetParentName: targetParent.name,
            targetParentDuration: targetParent.plannedDuration,
            existingChildrenSum,
            remainingInParent: Math.max(0, remainingInParent),
            shortfallSeconds: draggedNode.plannedDuration - Math.max(0, remainingInParent),
            intent: 'indent',
            dropTargetId: effectiveTargetId
          }
        };
      }
      if (resolution === 'cap') {
        if (remainingInParent < Math.max(1, dragChildrenSum)) return { status: 'noop' };
        const capped = { ...draggedNode, plannedDuration: remainingInParent };
        return {
          status: 'applied',
          items: addChildToTree(withoutDrag, targetParent.id, capped),
          nestedUnderId: targetParent.id
        };
      }
      // expand
      const nextTree = ensureAncestorsCoverChildren(addChildToTree(withoutDrag, targetParent.id, draggedNode));
      return { status: 'applied', items: nextTree, nestedUnderId: targetParent.id };
    }

    return {
      status: 'applied',
      items: addChildToTree(withoutDrag, targetParent.id, draggedNode),
      nestedUnderId: targetParent.id
    };
  }

  // Reorder at same sibling list or cross-parent target level
  const dragOldParent = findParentNode(items, dragId);
  const targetParentOrig = findParentNode(items, effectiveTargetId);

  if (dragOldParent?.id === targetParentOrig?.id) {
    const reorderSame = (list: ProgrammeItem[]): { next: ProgrammeItem[]; handled: boolean } => {
      const fromIdx = list.findIndex(i => i.id === dragId);
      const toIdx = list.findIndex(i => i.id === effectiveTargetId);
      if (fromIdx >= 0 && toIdx >= 0) {
        return { next: moveItemInArray(list, fromIdx, toIdx), handled: true };
      }
      let handled = false;
      const mapped = list.map(it => {
        if (it.children?.length) {
          const res = reorderSame(it.children);
          if (res.handled) {
            handled = true;
            return { ...it, children: res.next };
          }
        }
        return it;
      });
      return { next: mapped, handled };
    };
    const res = reorderSame(items);
    return res.handled ? { status: 'applied', items: res.next } : { status: 'noop' };
  }

  if (!targetParentOrig) {
    const inserted = insertAdjacentInTree(withoutDrag, effectiveTargetId, draggedNode);
    return inserted.inserted ? { status: 'applied', items: inserted.next } : { status: 'noop' };
  }

  const targetParent = findNode(withoutDrag, targetParentOrig.id);
  if (!targetParent) return { status: 'noop' };
  const existingChildrenSum = (targetParent.children || []).reduce((s, c) => s + c.plannedDuration, 0);
  const remainingInParent = targetParent.plannedDuration - existingChildrenSum;

  if (draggedNode.plannedDuration > remainingInParent) {
    if (!resolution) {
      return {
        status: 'overflow',
        overflow: {
          dragId,
          dragName: draggedNode.name,
          dragDuration: draggedNode.plannedDuration,
          minRequiredForDragChildren: dragChildrenSum,
          targetParentId: targetParent.id,
          targetParentName: targetParent.name,
          targetParentDuration: targetParent.plannedDuration,
          existingChildrenSum,
          remainingInParent: Math.max(0, remainingInParent),
          shortfallSeconds: draggedNode.plannedDuration - Math.max(0, remainingInParent),
          intent: 'reorder',
          dropTargetId: effectiveTargetId
        }
      };
    }
    if (resolution === 'cap') {
      if (remainingInParent < Math.max(1, dragChildrenSum)) return { status: 'noop' };
      const capped = { ...draggedNode, plannedDuration: remainingInParent };
      return {
        status: 'applied',
        items: addChildToTree(withoutDrag, targetParent.id, capped),
        nestedUnderId: targetParent.id
      };
    }
    return {
      status: 'applied',
      items: ensureAncestorsCoverChildren(addChildToTree(withoutDrag, targetParent.id, draggedNode)),
      nestedUnderId: targetParent.id
    };
  }

  return {
    status: 'applied',
    items: addChildToTree(withoutDrag, targetParent.id, draggedNode),
    nestedUnderId: targetParent.id
  };
}
