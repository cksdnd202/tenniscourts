import type { Court } from "@/app/types";
import { normalizeCourtDescription } from "./normalizeCourtDescription";

export function getPublicCourtDescription(court: Pick<Court, "sport_type" | "etc_desc" | "public_description">) {
  // Never infer public copy from research notes or delete the original evidence.
  return normalizeCourtDescription(court.sport_type === "futsal" ? court.public_description : court.etc_desc);
}
