import { ReminderBookingActions } from "./ReminderExperiment";
import { PhoneCallIcon } from "./PhoneCallIcon";
import type { Court, CourtBookingRule } from "../types";
import {
  getNextBookingRuleOpen,
  getNextNormalBookingOpen,
  getNextOwnerBookingOpen,
  getPriorityBookingLabel,
  type NextOpenResult,
} from "@/lib/nextBookingOpen";
import {
  getBookingOpenLabelTextClass,
  getBookingOpenLabelTextColor,
  type BookingOpenLabelTone,
} from "./detailLayoutStyles";
import type { CalendarAndroidEventPayload } from "./calendarAndroidPayload";
import { CalendarRegisterButton } from "./CalendarRegisterButton";
import { MobileScrollHideBar } from "./MobileScrollHideBar";
import { getReservationHref } from "@/lib/reservationLink";
import {
  getActivePhoneBookingRule,
  getPhoneReservationHref,
  isPhoneReservationCourt,
} from "@/lib/phoneReservation";
import { getBookingRuleTargetText } from "@/lib/bookingRuleDisplay";
import { normalizeSportType } from "@/lib/sports";

const DEFAULT_CAL_DURATION_MIN = 10;

type NextOpenPreview = {
  key: string;
  badge: string;
  badgeTone: BookingOpenLabelTone;
  open: NextOpenResult;
  rule?: CourtBookingRule;
};



function hasRuleSpecificReservation(rule: CourtBookingRule | null | undefined) {
  return Boolean(
    rule?.reservation_url?.trim() ||
      rule?.booking_round_label?.trim() ||
      rule?.usage_period_label?.trim()
  );
}

function getRuleReservationUrl(rule: CourtBookingRule | null | undefined) {
  return rule?.reservation_url?.trim() || "";
}

function sortActiveBookingRules(court: Court) {
  return (court.court_booking_rules ?? [])
    .filter((rule) => rule.is_active)
    .slice()
    .sort((a, b) => {
      const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return (a.label ?? "").localeCompare(b.label ?? "", "ko");
    });
}

function getNextOpenPreviews(court: Court): NextOpenPreview[] {
  const activeRules = sortActiveBookingRules(court);

  if (activeRules.length > 0) {
    const previews = activeRules
      .map<NextOpenPreview | null>((rule) => {
        const open = getNextBookingRuleOpen(court, rule);
        if (!open) return null;
        const badge = getBookingRuleTargetText(rule);
        return {
          key: rule.id,
          badge,
          badgeTone: getBookingRuleBadgeTone(rule.eligibility),
          open,
          rule,
        };
      })
      .filter((item): item is NextOpenPreview => Boolean(item));

    return previews;
  }

  const priorityLabel = getPriorityBookingLabel(court);
  const ownerOpen = priorityLabel ? getNextOwnerBookingOpen(court) : null;
  const normalOpen = getNextNormalBookingOpen(court);

  const fallbackPreviews: Array<NextOpenPreview | null> = [
    ownerOpen && priorityLabel
      ? { key: "priority", badge: priorityLabel, badgeTone: "priority" as const, open: ownerOpen }
      : null,
    normalOpen ? { key: "normal", badge: "누구나", badgeTone: "general" as const, open: normalOpen } : null,
  ];

  return fallbackPreviews.filter((item): item is NextOpenPreview => Boolean(item));
}

function getBookingRuleBadgeTone(value: string | null | undefined): BookingOpenLabelTone {
  const key = value?.trim();
  if (key === "citizen" || key === "resident" || key === "inhabitant" || key === "none") {
    return key;
  }
  return key === "normal" || !key ? "normal" : "priority";
}

function buildDeviceCalendarUrl(params: {
  courtName: string;
  badge: string;
  start: Date;
  address?: string | null;
}): string {
  const { courtName, badge, start, address } = params;
  const title = `[${badge}] ${courtName} 예약 오픈`;
  const details = `${courtName} 예약 오픈 시간입니다.`;
  const q = new URLSearchParams({
    title,
    description: details,
    start: start.toISOString(),
    durationMin: String(DEFAULT_CAL_DURATION_MIN),
  });
  if (address && address.trim()) {
    q.set("location", address.trim());
  }
  return `/api/calendar-event?${q.toString()}`;
}

function toGoogleCalendarUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/** 안드로이드: 인텐트 실패 시 Chrome 폴백용 구글 캘린더 웹 */
function buildGoogleCalendarAddUrl(params: {
  courtName: string;
  badge: string;
  start: Date;
  address?: string | null;
}): string {
  const { courtName, badge, start, address } = params;
  const end = new Date(start.getTime() + DEFAULT_CAL_DURATION_MIN * 60 * 1000);
  const title = `[${badge}] ${courtName} 예약 오픈`;
  const details = `${courtName} 예약 오픈 시간입니다.`;
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${toGoogleCalendarUtc(start)}/${toGoogleCalendarUtc(end)}`,
    details,
  });
  if (address && address.trim()) {
    q.set("location", address.trim());
  }
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export function buildCalendarLinks(params: {
  courtName: string;
  badge: string;
  start: Date;
  address?: string | null;
}): { ics: string; google: string; androidEvent: CalendarAndroidEventPayload } {
  const { courtName, badge, start, address } = params;
  const end = new Date(start.getTime() + DEFAULT_CAL_DURATION_MIN * 60 * 1000);
  const title = `[${badge}] ${courtName} 예약 오픈`;
  const description = `${courtName} 예약 오픈 시간입니다.`;
  return {
    ics: buildDeviceCalendarUrl(params),
    google: buildGoogleCalendarAddUrl(params),
    androidEvent: {
      title,
      description,
      location: address?.trim() || undefined,
      startIso: start.toISOString(),
      endIso: end.toISOString(),
    },
  };
}

/** 다음 예약 오픈: 뱃지(구민·시민·일반) + 제목 한 줄, 날짜(좌)·시간(우) 한 줄 */
export function NextOpenPreviewCard({
  badge,
  badgeTone,
  title = "다음 예약 오픈 일",
  dateLabel,
  timeLabel,
  calendarLinks,
  reservationUrl,
  reservationUnavailableText,
  compact = false,
  isBadminton = false,
  isFutsal = false,
  isBasketball = false,
  courtId,
  courtName,
}: {
  badge: string;
  badgeTone: BookingOpenLabelTone;
  title?: string;
  dateLabel: string;
  timeLabel: string;
  calendarLinks?: { ics: string; google: string; androidEvent: CalendarAndroidEventPayload };
  reservationUrl?: string;
  reservationUnavailableText?: string;
  compact?: boolean;
  isBadminton?: boolean;
  isFutsal?: boolean;
  isBasketball?: boolean;
  courtId?: string;
  courtName?: string | null;
}) {
  const badgeTextClass = getBookingOpenLabelTextClass(badgeTone, badge);
  const badgeTextColor = isBasketball ? (badgeTone === "normal" || badgeTone === "general" ? "#FFFFFF" : "#E6611E") : getBookingOpenLabelTextColor(badgeTone, badge);
  const accentTextClass = isBadminton ? "text-[#337DFF]" : "text-[#4ADE80]";
  const strongActionClass = isBadminton
    ? "bg-[#375AE6] text-white hover:bg-[#2F4ECC]"
    : "bg-[#4ADE80] text-black hover:bg-[#3FCF6F]";

  return (
    <div
      className={`rounded-xl border border-[#2C2C2C] bg-[#1A1A1B] ${
        compact ? "px-4 pt-4 pb-3" : "px-4 py-4"
      }`}
    >
      <div className={`flex items-center justify-between gap-2 ${compact ? "mb-3" : "mb-4"}`}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            data-detail-auth-label="true"
            className={`max-w-full break-keep rounded-md bg-[#0D0D0F] font-medium ring-1 ring-white/5 ${badgeTextClass} ${
              compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs"
            }`}
            style={{ color: badgeTextColor }}
          >
            {badge}
          </span>
          <span className={compact ? "text-xs text-white" : "text-sm text-white"}>
            {title}
          </span>
        </div>
        {calendarLinks ? (
          <CalendarRegisterButton
            icsPath={calendarLinks.ics}
            googleCalendarUrl={calendarLinks.google}
            androidEvent={calendarLinks.androidEvent}
            compact={compact}
            gtmAction={badgeTone === "general" || badgeTone === "normal" ? "calendar_register_general_click" : "calendar_register_priority_click"}
            courtId={courtId}
            courtName={courtName ?? undefined}
            badge={badge}
          />
        ) : null}
      </div>
      <div className="flex w-full min-w-0 flex-nowrap items-baseline justify-between gap-3">
        <span
          className={`${accentTextClass} min-w-0 shrink font-bold tracking-tight ${
            compact ? "text-lg" : "text-xl"
          }`}
          style={{ color: isFutsal ? "#A1AD2E" : isBasketball ? "#E6611E" : isBadminton ? "#337DFF" : "#4ADE80" }}
        >
          {dateLabel}
        </span>
        <span
          className={`${accentTextClass} shrink-0 text-right font-bold tracking-tight ${
            compact ? "text-lg" : "text-xl"
          }`}
          style={{ color: isFutsal ? "#A1AD2E" : isBasketball ? "#E6611E" : isBadminton ? "#337DFF" : "#4ADE80" }}
        >
          {timeLabel}
        </span>
      </div>
      {reservationUrl ? (
        <ReminderBookingActions>
        <a
          href={reservationUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-gtm="reserve_click"
          data-court-id={courtId}
          data-court-name={courtName ?? undefined}
          className={`${strongActionClass} mt-4 flex w-full items-center justify-center rounded-lg text-center font-semibold transition ${
            compact ? "py-2.5 text-xs" : "py-3 text-sm"
          }`}
          style={{
            backgroundColor: isFutsal ? "#7C8525" : isBadminton ? "#375AE6" : "#4ADE80",
            color: isFutsal ? "#FFFFFF" : isBadminton ? "#FFFFFF" : "#000000",
          }}
        >
          예약하러가기
        </a>
        </ReminderBookingActions>
      ) : reservationUnavailableText ? (
        <span
          className={`mt-4 flex w-full items-center justify-center rounded-lg bg-[#252525] text-center font-medium text-[#8A8F98] ${
            compact ? "px-3 py-2.5 text-[11px]" : "px-4 py-3 text-xs"
          }`}
        >
          {reservationUnavailableText}
        </span>
      ) : null}
    </div>
  );
}

/** PC 우측 사이드: 다음 오픈 일 + 예약 CTA */
export function CourtDetailAside({ court }: { court: Court }) {
  const isBadminton = normalizeSportType(court.sport_type) === "badminton";
  const isFutsal = court.sport_type === "futsal";
  const strongActionClass = isBadminton
    ? "bg-[#375AE6] text-white hover:bg-[#2F4ECC]"
    : "bg-[#4ADE80] text-black hover:bg-[#3FCF6F]";
  const previews = getNextOpenPreviews(court);
  const reservationHref = getReservationHref(court);
  const phoneRule = getActivePhoneBookingRule(court);
  const isPhoneReservation = isPhoneReservationCourt(court);
  const phoneHref = getPhoneReservationHref(court, phoneRule);
  const useRuleReservationActions = previews.some((preview) =>
    hasRuleSpecificReservation(preview.rule)
  );

  return (
    <div className="sticky top-[calc(73px+0.75rem)] z-20 w-full min-w-0 max-h-[calc(100vh-96px)] overflow-y-auto pr-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <aside className="flex flex-col gap-4 w-full">
        {previews.map((preview) => (
          <NextOpenPreviewCard
            key={preview.key}
            badge={preview.badge}
            badgeTone={preview.badgeTone}
            title="다음 예약 오픈 일"
            dateLabel={preview.open.dateLabel}
            timeLabel={preview.open.timeLabel}
            reservationUrl={
              useRuleReservationActions ? getRuleReservationUrl(preview.rule) : undefined
            }
            reservationUnavailableText={
              useRuleReservationActions && !getRuleReservationUrl(preview.rule)
                ? "아직 다음 예약 링크가 열리지 않았습니다."
                : undefined
            }
            calendarLinks={buildCalendarLinks({
              courtName: court.basic_court_name ?? "시설",
              badge: preview.badge,
              start: preview.open.instant,
              address: court.basic_address,
            })}
            courtId={court.id}
            courtName={court.basic_court_name}
            isBadminton={isBadminton}
            isFutsal={isFutsal}
          />
        ))}

        {!useRuleReservationActions && isPhoneReservation && phoneHref ? (
          <a
            href={phoneHref}
            data-gtm="reserve_click"
            data-court-id={court.id}
            data-court-name={court.basic_court_name}
            className={`${strongActionClass} flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-center text-sm font-semibold transition`}
            style={{
              backgroundColor: isFutsal ? "#7C8525" : isBadminton ? "#375AE6" : "#4ADE80",
              color: isFutsal ? "#FFFFFF" : isBadminton ? "#FFFFFF" : "#000000",
            }}
          >
            <PhoneCallIcon className="h-4 w-4" />
            전화 문의하기
          </a>
        ) : !useRuleReservationActions && isPhoneReservation ? (
          <span className="flex w-full items-center justify-center rounded-xl bg-[#2C2C2C] px-5 py-3.5 text-center text-sm text-[#6B7280]">
            전화번호 없음
          </span>
        ) : !useRuleReservationActions && court.booking_site_link ? (
          <ReminderBookingActions>
          <a
            href={reservationHref}
            target="_blank"
            rel="noopener noreferrer"
            data-gtm="reserve_click"
            data-court-id={court.id}
            data-court-name={court.basic_court_name}
            className={`${strongActionClass} flex w-full items-center justify-center rounded-xl px-5 py-3.5 text-center text-sm font-semibold transition`}
            style={{
              backgroundColor: isFutsal ? "#7C8525" : isBadminton ? "#375AE6" : "#4ADE80",
              color: isFutsal ? "#FFFFFF" : isBadminton ? "#FFFFFF" : "#000000",
            }}
          >
            예약하러가기
          </a>
          </ReminderBookingActions>
        ) : !useRuleReservationActions ? (
          <span className="flex w-full items-center justify-center rounded-xl bg-[#2C2C2C] px-5 py-3.5 text-center text-sm text-[#6B7280]">
            예약 링크 없음
          </span>
        ) : null}
      </aside>
    </div>
  );
}

/** 모바일 하단 고정: 다음 오픈 + 예약 CTA */
export function CourtDetailMobileBookBar({ court }: { court: Court }) {
  const isBadminton = normalizeSportType(court.sport_type) === "badminton";
  const isFutsal = court.sport_type === "futsal";
  const primaryActionClass = isBadminton
    ? "bg-[#375AE6] text-white hover:bg-[#2F4ECC]"
    : "bg-[#2C8B56] text-white hover:bg-[#53A978]";
  const previews = getNextOpenPreviews(court);
  const reservationHref = getReservationHref(court);
  const phoneRule = getActivePhoneBookingRule(court);
  const isPhoneReservation = isPhoneReservationCourt(court);
  const phoneHref = getPhoneReservationHref(court, phoneRule);
  const hasMultiplePreviews = previews.length > 1;
  const useRuleReservationActions = previews.some((preview) =>
    hasRuleSpecificReservation(preview.rule)
  );

  const previewBlocks =
    previews.length > 0 ? (
      <div className={hasMultiplePreviews ? "" : "space-y-3"}>
        {hasMultiplePreviews ? (
          <div className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {previews.map((preview) => (
              <div key={preview.key} className="w-[86%] min-w-[86%] snap-start">
                <NextOpenPreviewCard
                  badge={preview.badge}
                  badgeTone={preview.badgeTone}
                  title="다음 예약 오픈 일"
                  dateLabel={preview.open.dateLabel}
                  timeLabel={preview.open.timeLabel}
                  reservationUrl={
                    useRuleReservationActions ? getRuleReservationUrl(preview.rule) : undefined
                  }
                  reservationUnavailableText={
                    useRuleReservationActions && !getRuleReservationUrl(preview.rule)
                      ? "아직 다음 예약 링크가 열리지 않았습니다."
                      : undefined
                  }
                  calendarLinks={buildCalendarLinks({
                    courtName: court.basic_court_name ?? "시설",
                    badge: preview.badge,
                    start: preview.open.instant,
                    address: court.basic_address,
                  })}
                  courtId={court.id}
                  courtName={court.basic_court_name}
                  isBadminton={isBadminton}
                  isFutsal={isFutsal}
                  compact
                />
              </div>
            ))}
          </div>
        ) : null}
        {!hasMultiplePreviews && previews[0] ? (
          <NextOpenPreviewCard
            badge={previews[0].badge}
            badgeTone={previews[0].badgeTone}
            title="다음 예약 오픈 일"
            dateLabel={previews[0].open.dateLabel}
            timeLabel={previews[0].open.timeLabel}
            reservationUrl={
              useRuleReservationActions ? getRuleReservationUrl(previews[0].rule) : undefined
            }
            reservationUnavailableText={
              useRuleReservationActions && !getRuleReservationUrl(previews[0].rule)
                ? "아직 다음 예약 링크가 열리지 않았습니다."
                : undefined
            }
            calendarLinks={buildCalendarLinks({
              courtName: court.basic_court_name ?? "시설",
              badge: previews[0].badge,
              start: previews[0].open.instant,
              address: court.basic_address,
            })}
            courtId={court.id}
            courtName={court.basic_court_name}
            isBadminton={isBadminton}
            isFutsal={isFutsal}
            compact
          />
        ) : null}
      </div>
    ) : null;

  return (
    <MobileScrollHideBar>
      <div data-courts-korea-book-bar-content="true" className="border-t border-[#2C2C2C] bg-black pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {previewBlocks ? (
        <div className="bg-[#000000] px-4 pt-3">
          {previewBlocks}
        </div>
      ) : null}
      {!useRuleReservationActions ? (
      <div className="px-4 pt-3">
        {isPhoneReservation && phoneHref ? (
          <a
            href={phoneHref}
            data-gtm="reserve_click"
            data-court-id={court.id}
            data-court-name={court.basic_court_name}
            className={`${primaryActionClass} flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-medium transition`}
            style={{ backgroundColor: isFutsal ? "#7C8525" : isBadminton ? "#375AE6" : "#2C8B56", color: "#FFFFFF" }}
          >
            <PhoneCallIcon className="h-4 w-4" />
            전화 문의하기
          </a>
        ) : isPhoneReservation ? (
          <span className="flex w-full items-center justify-center rounded-xl bg-[#2C2C2C] py-3.5 text-sm text-[#6B7280]">
            전화번호 없음
          </span>
        ) : court.booking_site_link ? (
          <ReminderBookingActions>
          <a
            href={reservationHref}
            target="_blank"
            rel="noopener noreferrer"
            data-gtm="reserve_click"
            data-court-id={court.id}
            data-court-name={court.basic_court_name}
            className={`${primaryActionClass} flex w-full items-center justify-center rounded-xl py-3.5 text-sm font-medium transition`}
            style={{ backgroundColor: isFutsal ? "#7C8525" : isBadminton ? "#375AE6" : "#2C8B56", color: "#FFFFFF" }}
          >
            예약하러가기
          </a>
          </ReminderBookingActions>
        ) : (
          <span className="flex w-full items-center justify-center rounded-xl bg-[#2C2C2C] py-3.5 text-sm text-[#6B7280]">
            예약 링크 없음
          </span>
        )}
      </div>
      ) : null}
      </div>
    </MobileScrollHideBar>
  );
}
