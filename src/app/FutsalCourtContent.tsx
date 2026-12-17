import { FutsalEnvironmentSummary } from "./FutsalEnvironmentSummary";
import Image from "next/image";
import Link from "next/link";
import type { Court } from "./types";
import { FavoriteButton } from "./FavoriteButton";
import { formatBookingRuleCardText } from "./BookingRulesContent";
import { getBookingFallbackText, getBookingRuleTargetText } from "@/lib/bookingRuleDisplay";
import { getCourtDetailPath } from "@/lib/courtPath";
import { getReservationHref } from "@/lib/reservationLink";
import { getActivePhoneBookingRule, getPhoneReservationHref, isPhoneReservationCourt } from "@/lib/phoneReservation";

/** Futsal uses verified environment badges instead of the tennis surface grid. */
export function FutsalCourtContent({ court }: { court: Court }) {
  const rules = (court.court_booking_rules ?? [])
    .filter((rule) => rule.is_active)
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const visibleRules = rules.slice(0, 2);
  const detailHref = getCourtDetailPath(court);
  const freeOnly = rules.length > 0
    ? rules.every((rule) => rule.rule_type === "outdoor_open")
    : court.booking_rule_type === "outdoor_open";
  const isPhoneReservation = isPhoneReservationCourt(court);
  const phone = isPhoneReservation
    ? getPhoneReservationHref(court, getActivePhoneBookingRule(court)) : null;
  const ruleUrl = rules.find((rule) => rule.rule_type !== "outdoor_open" && /^https?:\/\//i.test(rule.reservation_url ?? ""))?.reservation_url;
  const reserveHref = phone || (court.booking_site_link ? getReservationHref(court) : ruleUrl);
  const hasCoordinates = typeof court.basic_latitude === "number" && Number.isFinite(court.basic_latitude)
    && typeof court.basic_longitude === "number" && Number.isFinite(court.basic_longitude);
  const mapHref = court.basic_map_link || (hasCoordinates
    ? `https://map.kakao.com/link/map/${encodeURIComponent(court.basic_court_name ?? "풋살장")},${court.basic_latitude},${court.basic_longitude}`
    : court.basic_address ? `https://map.kakao.com/link/search/${encodeURIComponent(court.basic_address)}` : null);
  const actionClass = "flex min-h-11 flex-1 items-center justify-center rounded px-3 py-2.5 text-sm font-semibold text-white transition-colors";

  return (
    <>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 className="min-w-0 flex-1 truncate text-xl font-semibold text-white" title={court.basic_court_name ?? undefined}>
          {court.basic_court_name || "이름 없는 풋살장"}
        </h2>
        <FavoriteButton courtId={court.id} accentColor="#A1AD2E" />
      </div>
      <div className="my-2 flex h-[112px] shrink-0 flex-col justify-center gap-2 overflow-hidden rounded-lg bg-[#2C2C2C] px-3 py-3.5 text-sm">
        <p className="text-xs font-semibold text-[#a7a7a7]">
          {freeOnly ? "자유이용 안내" : rules.length ? `예약 오픈 정보 ${rules.length}개` : "예약·이용 안내"}
          {rules.length > visibleRules.length ? <Link href={detailHref} className="ml-2 underline underline-offset-4">+{rules.length - visibleRules.length}개 상세보기</Link> : null}
        </p>
        {visibleRules.length > 0 ? visibleRules.map((rule) => {
          // Keep the target concise; do not append research or team conditions.
          const target = getBookingRuleTargetText({ ...rule, target_condition: "" });
          const text = formatBookingRuleCardText({ ...rule, open_date_adjustment: null }, true);
          if (!rule.rule_type && target === "대상 미확인") {
            return <p key={rule.id} className="truncate font-semibold text-[#B0B0B0]">예약 방법 확인 중</p>;
          }
          return (
            <div key={rule.id} className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0 text-sm font-bold text-[#A1AD2E]">{target} :</span><span className="min-w-0 truncate text-sm font-semibold text-white" title={text}>{text}</span>
            </div>
          );
        }) : <p className="truncate font-semibold text-white">{freeOnly ? "예약 없이 자유이용" : court.booking_rule_type === "phone" ? "전화 예약" : court.booking_rule_type === "on_site" ? "현장 예약" : getBookingFallbackText(court.sport_type, court.booking_rule_type)}</p>}

      </div>
      <div className="flex min-w-0 items-center gap-1 text-sm text-[#A4AAB4]">
        <Image src="/icon/icon_map.svg" alt="" width={16} height={16} />
        <span className="min-w-0 flex-1 truncate" title={court.basic_address ?? undefined}>
          {court.basic_address || "상세 주소 확인 필요"}
        </span>
        {mapHref ? <a href={mapHref} target="_blank" rel="noopener noreferrer" className="shrink-0 underline underline-offset-4">위치보기</a> : null}
      </div>
      <FutsalEnvironmentSummary court={court} />
      <div className="mt-3 flex gap-2">
        <Link href={detailHref} data-gtm="detail_click" data-court-id={court.id} className={`${actionClass} bg-[#222222] hover:bg-[#333333]`}>상세보기</Link>
        {!freeOnly && reserveHref ? <a href={reserveHref} target={phone ? undefined : "_blank"} rel="noopener noreferrer" data-gtm="reserve_click" data-court-id={court.id} className={`${actionClass} bg-[#7C8525] hover:bg-[#697021]`}>{phone ? "전화하기" : court.booking_online_reserve_possible === true || rules.some((rule) => ["rolling", "fixed_schedule", "lottery", "ordinal"].includes(rule.rule_type ?? "")) ? "예약하러가기" : "이용안내"}</a>
          : !freeOnly ? <span className={`${actionClass} bg-[#333333] text-[#B0B0B0]`} aria-disabled="true">{isPhoneReservation ? "전화번호 확인 중" : rules.some((rule) => rule.rule_type === "on_site") ? "현장 접수" : "예약 링크 확인 중"}</span> : null}
      </div>
    </>
  );
}
