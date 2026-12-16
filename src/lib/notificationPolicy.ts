export function seoulDayStart(value: Date) {
  const shifted = new Date(value.getTime() + 9 * 3600000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), -9));
}
export function subscriptionDueAt(opensAt: string, leadMinutes: number, notifyAtMinutes: number | null | undefined) {
  if (notifyAtMinutes != null) {
    if (!Number.isInteger(notifyAtMinutes) || notifyAtMinutes < 0 || notifyAtMinutes > 1439) return NaN;
    return seoulDayStart(new Date(opensAt)).getTime() + notifyAtMinutes * 60000;
  }
  return Date.parse(opensAt) - leadMinutes * 60000;
}

export const NOTIFICATION_GRACE_MS = 5 * 60_000;

export function reminderDue(opensAt: string, minutes: number, subscribedAt: string, now: Date, notifyAtMinutes?: number | null, timeConfirmed = true) {
  const due = subscriptionDueAt(opensAt, minutes, notifyAtMinutes);
  const custom = notifyAtMinutes != null;
  return (custom || (timeConfirmed && [10, 1440].includes(minutes))) && Number.isFinite(due)
    && due <= now.getTime() && due >= now.getTime() - NOTIFICATION_GRACE_MS
    && due >= Date.parse(subscribedAt) && (custom || Date.parse(opensAt) > now.getTime());
}

// Include yesterday only during the dispatch grace window across midnight.
export function reminderWindowStart(now: Date) {
  return seoulDayStart(new Date(now.getTime() - NOTIFICATION_GRACE_MS));
}
