import type { Court } from "@/app/types";

export const COURT_COVER_AMENITIES = [
  { key: "roof_canopy", label: "지붕/천막", description: "경기 공간을 덮는 지붕·천막입니다. 우천 시 운영 여부는 시설 안내를 확인해주세요." },
  { key: "dome_net", label: "돔/그물", description: "공 이탈을 막도록 경기 공간 위를 덮은 돔·그물입니다. 방수 여부와는 다릅니다." },
] as const;
export type CourtCoverAmenityKey = (typeof COURT_COVER_AMENITIES)[number]["key"];
export type CourtCoverAmenity = (typeof COURT_COVER_AMENITIES)[number] & { status: "present" | "absent" | "unknown" };

/** Existing fields are reused; indoor courts and side fences do not imply covers. */
export function getCourtCoverAmenities(court: Pick<Court, "sport_type" | "has_outdoor_canopy" | "has_outdoor_dome">): CourtCoverAmenity[] {
  if (court.sport_type !== "basketball" && court.sport_type !== "futsal") return [];
  return COURT_COVER_AMENITIES.map(item => {
    const value = item.key === "roof_canopy" ? court.has_outdoor_canopy : court.has_outdoor_dome;
    return { ...item, status: value === true ? "present" : value === false ? "absent" : "unknown" };
  });
}
