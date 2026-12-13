export function formatSeconds(totalSeconds: number, forceHours: boolean = false): string {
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

export function formatDurationHuman(totalSeconds: number): string {
  const abs = Math.abs(Math.round(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;

  if (h > 0) {
    return `${h}h ${m}m${s > 0 ? ` ${s}s` : ''}`;
  }
  if (m > 0) {
    return `${m}m${s > 0 ? ` ${s}s` : ''}`;
  }
  return `${s}s`;
}

export function formatTimeOfDay(date: Date = new Date(), withSeconds: boolean = true): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hour12: true
  });
}

export function calculateExpectedFinish(startDate: Date, remainingSeconds: number): string {
  const finishTime = new Date(startDate.getTime() + remainingSeconds * 1000);
  return finishTime.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}
