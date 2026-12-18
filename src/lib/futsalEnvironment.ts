import { CourtAmenityValidationError } from "./courtAmenities";

export const FUTSAL_ENVIRONMENT_FIELDS = [
  { key: "has_indoor_courts", label: "실내 코트" },
  { key: "has_outdoor_courts", label: "실외 코트" },
  { key: "has_outdoor_canopy", label: "지붕/천막" },
  { key: "has_outdoor_dome", label: "돔/그물" },
] as const;

/** Dome/net means an overhead enclosure that keeps balls in play; side fences do not qualify. */
export function parseFutsalEnvironment(input: Record<string, unknown>, sportType?: string) {
  const result: Partial<Record<(typeof FUTSAL_ENVIRONMENT_FIELDS)[number]["key"], boolean | null>> = {};
  if (sportType !== "futsal" && sportType !== "basketball") return result;
  for (const { key, label } of FUTSAL_ENVIRONMENT_FIELDS) {
    if (!(key in input)) continue;
    const value = input[key];
    if (value !== null && typeof value !== "boolean") {
      throw new CourtAmenityValidationError(`${label}은 있음 / 없음 / 미확인으로 선택해주세요.`);
    }
    result[key] = value;
  }
  if (input.has_outdoor_courts === false &&
      input.has_outdoor_canopy === true) {
    throw new CourtAmenityValidationError("실외 지붕/천막이 있으면 실외 코트 여부도 확인해주세요.");
  }
  return result;
}
