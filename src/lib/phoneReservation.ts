import type { Court, CourtBookingRule } from "@/app/types";

export function isPhoneBookingRule(rule: CourtBookingRule | null | undefined) {
  return rule?.rule_type === "phone";
}

export function getActivePhoneBookingRule(court: Court) {
  return (court.court_booking_rules ?? []).find(
    (rule) => rule.is_active && isPhoneBookingRule(rule)
  );
}

export function isPhoneReservationCourt(court: Court) {
  return court.booking_rule_type === "phone" || Boolean(getActivePhoneBookingRule(court));
}

export function getPhoneHref(phoneNumber: string | null | undefined) {
  const raw = phoneNumber?.trim();
  if (!raw) return "";
  // A booking URL can contain IDs and dates; those digits are not a phone number.
  const candidate = raw.replace(/^tel:/i, "").trim();
  if (!/^[+\d()\s.-]+$/.test(candidate)) return "";
  const normalized = candidate.replace(/[^\d+]/g, "");
  return /^(?:0\d{8,11}|1[568]\d{6}|\+82\d{8,11})$/.test(normalized) ? `tel:${normalized}` : "";
}

export function getPhoneReservationHref(
  court: Court,
  rule?: CourtBookingRule | null
) {
  return getPhoneHref(rule?.reservation_url || court.booking_site_link);
}
