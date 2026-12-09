export const REMINDER_EXPERIMENT = "web-detail-reminder-cta";
export type ReminderVariant = "control" | "test";

/** Phone browsers only; width alone must never enroll desktop or tablet visitors. */
export function isReminderPhoneBrowser(ua: string, width: number, app: boolean) {
  return !app && width < 1032 && !/iPad|Tablet|CourtsKoreaApp/i.test(ua)
    && (/iPhone|iPod/i.test(ua) || /Android.*Mobile/i.test(ua));
}

export function reminderVariant(value: unknown): ReminderVariant | null {
  return value === "control" || value === "test" ? value : null;
}

/** Preview is never enabled by a query parameter alone or in a production build. */
export function isLocalReminderPreview(mode: string | undefined, host: string, app: boolean) {
  return mode === "development" && !app && (
    host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1"
    || /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})$/.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)
  );
}
