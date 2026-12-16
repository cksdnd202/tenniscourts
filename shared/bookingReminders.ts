import type { Court, CourtBookingRule } from "../src/app/types";
import { getNextBookingRuleOpen } from "../src/lib/nextBookingOpen";

export const REMINDER_SPORTS = ["tennis", "badminton", "basketball", "futsal"] as const;
export const OPEN_TIME_UNKNOWN_NOTICE = "예약 오픈 시간이 확인되지 않았습니다. 예약 오픈일에 원하는 시간으로 알림을 신청할 수 있어요.";
// In-memory choice keys only. Persist custom clocks as notify_at_minutes, never as lead_minutes.
const SAME_DAY_KEY_BASE = 20000;
export function encodeSameDayReminder(minutes: number) {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1439) throw new Error("알림 시각을 확인해 주세요.");
  return SAME_DAY_KEY_BASE + minutes;
}
export function decodeSameDayReminder(choice: number): number | null {
  const minutes = choice - SAME_DAY_KEY_BASE;
  return Number.isInteger(minutes) && minutes >= 0 && minutes <= 1439 ? minutes : null;
}
export function isReminderChoice(choice: number) {
  return choice === 10 || choice === 1440 || decodeSameDayReminder(choice) !== null;
}
export function reminderChoiceLabel(choice: number) {
  const minutes = decodeSameDayReminder(choice);
  if (minutes === null) return choice === 1440 ? "1일 전" : choice === 10 ? "10분 전" : "알림 설정 확인 필요";
  const hour = Math.floor(minutes / 60);
  return `당일 ${hour < 12 ? "오전" : "오후"} ${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")}`;
}
export type ReminderRule = Pick<CourtBookingRule, "rule_type" | "open_type" | "open_day_of_month" | "open_day_of_week" | "open_ordinal" | "open_time" | "open_offset" | "anchor_date" | "interval_weeks"> & { open_date_adjustment?: string | null };
export function hasConfirmedOpenTime(rule: Pick<ReminderRule, "open_time">) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(rule.open_time?.trim() ?? "");
}
/** A supplied clock is a notification clock, not a claim about the facility's opening time. */
export function nextReminderInstant(rule: ReminderRule, from = new Date(), clockMinutes?: number): Date | null {
  if (clockMinutes !== undefined && (!Number.isInteger(clockMinutes) || clockMinutes < 0 || clockMinutes > 1439)) return null;
  const clock = clockMinutes === undefined ? rule.open_time : `${String(Math.floor(clockMinutes / 60)).padStart(2, "0")}:${String(clockMinutes % 60).padStart(2, "0")}`;
  if (!hasConfirmedOpenTime({ open_time: clock })) return null;
  // All eligibility groups follow the same date semantics. Missing eligibility stays missing in storage/display.
  return getNextBookingRuleOpen({} as Court, { ...rule, eligibility: "normal", open_time: clock } as CourtBookingRule, from)?.instant ?? null;
}
export function canScheduleReminder(rule: ReminderRule) {
  return nextReminderInstant(rule, new Date(), 12 * 60) !== null;
}
export { seoulDayStart, subscriptionDueAt } from "../src/lib/notificationPolicy";
