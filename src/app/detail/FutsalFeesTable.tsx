import type { Court, CourtFeePriceVariant } from "../types";
import { getBookingRuleTargetText } from "@/lib/bookingRuleDisplay";
import { detailDividerSectionStyle, detailSectionTitle, detailSectionTitleStyle } from "./detailLayoutStyles";

const money = (n: number | null) => n == null ? "미확인" : `${n.toLocaleString("ko-KR")}원`;
const scope = (v: CourtFeePriceVariant) => v.court_type === "indoor" ? "실내" : v.court_type === "outdoor" ? "실외" : "실내·외 미확인";
const period = (v: CourtFeePriceVariant) => (v.period ? { day: "주간", night: "야간", all_day: "종일" }[v.period] : "시간대 미확인");
const unit = (v: CourtFeePriceVariant) => v.unit === "person" ? "1인" : v.unit === "court" ? "코트 1면" : "단위 미확인";

export function FutsalFeesTable({ court }: { court: Court }) {
  const byId = new Map((court.court_booking_rule_fees ?? []).map(f => [f.booking_rule_id, f]));
  const rows = (court.court_booking_rules ?? []).filter(r => r.is_active !== false && byId.has(r.id)).map(rule => {
    const fee = byId.get(rule.id)!;
    const variants: CourtFeePriceVariant[] = fee.price_variants?.length ? fee.price_variants : [
      { court_type: "outdoor" as const, weekday_price: fee.outdoor_weekday_price, weekend_price: fee.outdoor_weekend_price },
      { court_type: "indoor" as const, weekday_price: fee.indoor_weekday_price, weekend_price: fee.indoor_weekend_price },
    ].filter(v => v.weekday_price != null || v.weekend_price != null).map(v => ({ ...v, period: null, unit: null, basis_hours: fee.price_basis_hours }));
    return { rule, fee, variants };
  }).filter(r => r.fee.is_free || r.variants.length);
  if (!rows.length) return null;
  return <section aria-label="이용요금 정보" data-detail-fees="true" style={detailDividerSectionStyle}>
    <h2 className={detailSectionTitle} style={{ ...detailSectionTitleStyle, marginBottom: 24 }}>이용요금 정보</h2>
    <div className="grid gap-3">{rows.map(({ rule, fee, variants }) => <article key={fee.id} className="overflow-hidden rounded-xl border border-[#303033] bg-[#18181A]">
      <h3 className="bg-[#202023] px-4 py-3 text-sm font-semibold text-white">{getBookingRuleTargetText(rule)}</h3>
      {fee.is_free ? <p className="p-5 text-lg font-semibold text-white">무료</p> : <div className="divide-y divide-[#303033]">{variants.map((v, i) => <div key={i} className="grid gap-2 p-4 text-sm text-white">
        <p className="text-[#C9C9CE]">{[scope(v), period(v), unit(v), v.basis_hours == null ? "기준 시간 미확인" : `${v.basis_hours}시간 기준`].join(" · ")}</p>
        <dl className="grid grid-cols-2 gap-3"><div><dt className="text-xs text-[#8F8F95]">평일</dt><dd className="font-semibold">{money(v.weekday_price)}</dd></div><div><dt className="text-xs text-[#8F8F95]">주말·공휴일</dt><dd className="font-semibold">{money(v.weekend_price)}</dd></div></dl>
      </div>)}</div>}
      {fee.lighting_fee_separate && !fee.is_free ? <p className="px-4 pb-4 text-xs text-[#FBBF66]">{fee.lighting_fee_amount == null ? "조명비 별도 · 금액 미확인" : `조명비 ${money(fee.lighting_fee_amount)} / ${fee.lighting_fee_basis_hours == null ? "기준 시간 미확인" : `${fee.lighting_fee_basis_hours}시간`} 별도`}{fee.lighting_start_time ? ` · ${fee.lighting_start_time.slice(0,5)} 이후 적용` : ""}</p> : null}
    </article>)}</div>
  </section>;
}
