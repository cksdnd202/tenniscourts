import type { CourtFeePriceVariant } from "@/app/types";

export function normalizeFeePriceVariants(value: unknown): CourtFeePriceVariant[] | null {
  if (value == null) return null;
  if (!Array.isArray(value) || value.length > 24) throw new Error("구분 요금은 최대 24개까지 입력해주세요.");
  const seen = new Set<string>();
  return value.map((input) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("구분 요금 형식이 올바르지 않습니다.");
    const row = input as Record<string, unknown>;
    function choice<T extends string>(key: string, allowed: readonly T[]): T | null {
      const v = row[key];
      if (v == null || v === "") return null;
      if (typeof v !== "string" || !allowed.includes(v as T)) throw new Error("구분 요금의 항목을 확인해주세요.");
      return v as T;
    }
    function amount(key: string) {
      const v = row[key];
      if (v == null || v === "") return null;
      if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0 || v > 2147483647) throw new Error("구분 요금은 0원 이상의 정수로 입력해주세요.");
      return v;
    }
    const hours = row.basis_hours;
    if (hours != null && (typeof hours !== "number" || !Number.isFinite(hours) || hours <= 0 || hours > 24)) throw new Error("구분 요금 기준 시간은 0시간 초과 24시간 이하로 입력해주세요.");
    const result: CourtFeePriceVariant = {
      court_type: choice("court_type", ["indoor", "outdoor"]),
      period: choice("period", ["day", "night", "all_day"]),
      unit: choice("unit", ["court", "person"]),
      basis_hours: hours == null ? null : hours as number,
      weekday_price: amount("weekday_price"), weekend_price: amount("weekend_price"),
    };
    if (result.weekday_price == null && result.weekend_price == null) throw new Error("구분 요금에 확인된 금액을 하나 이상 입력해주세요.");
    const key = JSON.stringify([result.court_type, result.period, result.unit, result.basis_hours]);
    if (seen.has(key)) throw new Error("같은 조건의 구분 요금이 중복되었습니다.");
    seen.add(key);
    return result;
  });
}
