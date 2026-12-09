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
