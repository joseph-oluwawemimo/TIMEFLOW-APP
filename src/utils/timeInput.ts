export function parseDurationInput(text: string): number {
  const match = /^([+-])?(\d{1,4}):([0-5]\d)$/.exec(text.trim());
  if (!match) throw new Error('Enter minutes:seconds, for example 07:30. Seconds must be 00–59.');
  const seconds = Number(match[2]) * 60 + Number(match[3]);
  if (seconds > 86400) throw new Error('Time cannot exceed 24 hours.');
  return match[1] === '-' ? -seconds : seconds;
}
export function durationInput(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}
