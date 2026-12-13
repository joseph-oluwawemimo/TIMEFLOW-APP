import { ProgrammeItem } from '../types';

export function findProgrammeItem(items: ProgrammeItem[], id: string): ProgrammeItem | undefined {
  for (const item of items) {
    if (item.id === id) return item;
    const nested = item.children && findProgrammeItem(item.children, id);
    if (nested) return nested;
  }
  return undefined;
}

export function findProgrammeParent(items: ProgrammeItem[], id: string): ProgrammeItem | undefined {
  for (const item of items) {
    if (item.children?.some(child => child.id === id)) return item;
    const nested = item.children && findProgrammeParent(item.children, id);
    if (nested) return nested;
  }
  return undefined;
}

export function remainingChildBudget(parent: ProgrammeItem): number {
  return parent.plannedDuration - (parent.children || []).reduce((sum, child) => sum + child.plannedDuration, 0);
}

export function validateProgrammeBudget(items: ProgrammeItem[]): void {
  const visit = (item: ProgrammeItem): void => {
    if (!Number.isInteger(item.plannedDuration) || item.plannedDuration < 0) throw new Error(`Invalid duration for “${item.name}”.`);
    for (const child of item.children || []) visit(child);
    const remaining = remainingChildBudget(item);
    if (remaining < 0) throw new Error(`“${item.name}” is over its allowance by ${-remaining} seconds.`);
  };
  items.forEach(visit);
}
