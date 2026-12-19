import type { Court } from "@/app/types";
import { extractXmlTag, type SeoulReservationRow } from "./seoulReservation";

const targets = {
  "ae60c8b3-6f9c-432b-903f-3f63369daeff": { number: 1, session: "평일" },
  "9a1d53a3-8d00-4918-8dc4-a3dd37c79e8a": { number: 1, session: "토/일/공휴일" },
  "3a43a2ee-8b6e-41c7-9856-aae4264f2600": { number: 2, session: "평일" },
  "3e27d333-ceaf-4033-a25b-0bd08c1541ee": { number: 2, session: "토/일/공휴일" },
} as const;

export const DAEHYEONSAN_COURT_IDS = Object.keys(targets);
type Target = (typeof targets)[keyof typeof targets];
type CourtIdentity = Pick<Court, "id" | "basic_court_name" | "basic_city" | "basic_address" | "sport_type">;

export function isDaehyeonsanCourtId(id: string) {
  return Object.hasOwn(targets, id);
}

export function getDaehyeonsanCourt(court: CourtIdentity): Target | null {
  if (!isDaehyeonsanCourtId(court.id)) return null;
  const target = targets[court.id as keyof typeof targets];
  return court.sport_type === "tennis" && court.basic_city === "성동구" &&
    court.basic_address === "서울특별시 성동구 금호로 172-1" &&
    court.basic_court_name === `대현산배수지${target.number}(${target.session})` ? target : null;
}

const kstDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
export function getDaehyeonsanDate(now = new Date()) {
  return kstDate.format(now);
}

function expectedTitle(target: Target, year: number) {
  return `테니스장${target.number}(${target.session})-${year}년 응봉공원(대현산배수지)`;
}

function officialUrl(value: string, svcId: string) {
  if (!/^S\d+$/.test(svcId)) return null;
  const expected = `https://yeyak.seoul.go.kr/web/reservation/selectReservView.do?rsv_svc_id=${svcId}`;
  return value.trim() === expected ? expected : null;
}

export function getDaehyeonsanOptions(target: Target, rows: SeoulReservationRow[], date: string) {
  const year = Number(date.slice(0, 4));
  return [year, year + 1].flatMap((usageYear) => {
    const matches = rows.filter((row) =>
      row.areaName === "성동구" && row.placeName === "응봉공원" &&
      row.svcName.trim() === expectedTitle(target, usageYear) &&
      extractXmlTag(row.raw, "MINCLASSNM") === "테니스장"
    );
    // A new or ambiguous notice never falls back to a different court or session.
    if (matches.length !== 1) return [];
    const row = matches[0];
    const url = officialUrl(row.svcUrl, row.svcId);
    const receptionEnd = extractXmlTag(row.raw, "RCPTENDDT").slice(0, 10);
    if (!url || !/^\d{4}-\d{2}-\d{2}$/.test(receptionEnd) || receptionEnd < date) return [];
    return [{ year: usageYear, url, row }];
  });
}

export function getStoredDaehyeonsanUrl(
  court: Pick<Court, "booking_site_link" | "source_service_id" | "source_service_name">,
  target: Target,
  year: number,
) {
  if (court.source_service_name !== expectedTitle(target, year)) return null;
  return officialUrl(court.booking_site_link ?? "", court.source_service_id ?? "");
}
