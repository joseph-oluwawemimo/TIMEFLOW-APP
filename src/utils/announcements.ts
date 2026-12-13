const activityName = (name: string) => name.trim().replace(/\s+/g, ' ') || 'This activity';
export function buildStartAnnouncement(name: string): string {
  return `${activityName(name)}. Time is starting.`;
}
export function buildTimeUpAnnouncement(name: string, nextName?: string): string {
  return `${activityName(name)}. Time is over.${nextName?.trim() ? ` ${buildStartAnnouncement(nextName)}` : ''}`;
}
