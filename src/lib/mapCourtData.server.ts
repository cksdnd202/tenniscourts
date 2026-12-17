import { courtVisibilityFilter, previewCourts, isFutsalPreview } from "@/lib/courtVisibility.server";
import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import type { Court, CourtBlogLink, CourtBookingRule, SportType } from "@/app/types";
import { MAP_COURTS_CACHE_TAG } from "@/lib/homeCourtsCache.server";

const MAP_TEST_COURT_SELECT =
  "id, sport_type, created_at, slug, use_or_not, basic_court_name, basic_owner_type, basic_address, basic_region, basic_city, booking_site_link, booking_online_reserve_possible, map_coordinate_basis:court_environment_evidence->map_coordinates->>basis, basic_map_link, basic_latitude, basic_longitude, has_indoor_courts, has_outdoor_courts, has_outdoor_canopy, has_outdoor_dome, court_count_hard_indoor, court_count_hard_outdoor, court_count_grass_indoor, court_count_grass_outdoor, court_count_clay_indoor, court_count_clay_outdoor, booking_rule_type, booking_lottery_desc, booking_open_type, booking_eligibility_first, booking_eligibility_second, booking_open_offset, booking_open_day_of_month, booking_open_day_of_week, booking_open_ordinal, booking_open_day_owner, booking_open_time_owner, booking_open_day_normal, booking_open_time_normal, booking_normal_iscurrentmonth, court_surface_counts(id, court_id, surface_type, indoor_count, outdoor_count)";

function chunkCourtIds(courts: Court[]) {
  const courtIds = courts.map((court) => court.id).filter(Boolean);
  return Array.from(
    { length: Math.ceil(courtIds.length / 100) },
    (_, index) => courtIds.slice(index * 100, index * 100 + 100)
  );
}

async function attachBookingRules(courts: Court[]) {
  const courtIdChunks = chunkCourtIds(courts);
  if (courtIdChunks.length === 0) {
    return courts.map((court) => ({ ...court, court_booking_rules: [] }));
  }

  const bookingRuleChunks = await Promise.all(
    courtIdChunks.map(async (idChunk) => {
      const { data: rules, error } = await getSupabaseAdmin()
        .from("court_booking_rules")
        .select("*")
        .in("court_id", idChunk)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

      if (error) throw new Error(error.message);
      return (rules ?? []) as CourtBookingRule[];
    })
  );

  const rulesByCourtId = new Map<string, CourtBookingRule[]>();
  for (const rule of bookingRuleChunks.flat()) {
    if (!rule.court_id) continue;
    const current = rulesByCourtId.get(rule.court_id) ?? [];
    current.push(rule);
    rulesByCourtId.set(rule.court_id, current);
  }

  return courts.map((court) => ({
    ...court,
    court_booking_rules: rulesByCourtId.get(court.id) ?? [],
  }));
}

async function attachBlogLinks(courts: Court[]) {
  const courtIdChunks = chunkCourtIds(courts);
  if (courtIdChunks.length === 0) {
    return courts.map((court) => ({ ...court, court_blog_links: [] }));
  }

  const blogLinkChunks = await Promise.all(
    courtIdChunks.map(async (idChunk) => {
      const { data: blogLinks, error } = await getSupabaseAdmin()
        .from("court_blog_links")
        .select("*")
        .in("court_id", idChunk)
        .order("sort_order", { ascending: true });

      if (error) throw new Error(error.message);
      return (blogLinks ?? []) as CourtBlogLink[];
    })
  );

  const linksByCourtId = new Map<string, CourtBlogLink[]>();
  for (const link of blogLinkChunks.flat()) {
    if (!link.court_id) continue;
    const current = linksByCourtId.get(link.court_id) ?? [];
    current.push(link);
    linksByCourtId.set(link.court_id, current);
  }

  return courts.map((court) => ({
    ...court,
    court_blog_links: linksByCourtId.get(court.id) ?? [],
  }));
}

const MAP_COURTS_PAGE_SIZE = 1_000;

async function fetchMapCourtBase(sportType?: SportType) {
  const courts: Court[] = [];

  for (let offset = 0; ; offset += MAP_COURTS_PAGE_SIZE) {
    let courtRequest = getSupabaseAdmin()
      .from("courtinfo")
      .select(MAP_TEST_COURT_SELECT)
      .or(courtVisibilityFilter());

    courtRequest = sportType
      ? courtRequest.eq("sport_type", sportType)
      : courtRequest.in("sport_type", ["tennis", "badminton", "basketball", "futsal"]);

    // A unique tie-breaker keeps page boundaries stable for batch-imported courts.
    const { data, error } = await courtRequest
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + MAP_COURTS_PAGE_SIZE - 1);

    if (error) throw new Error(error.message);

    const page = (data ?? []) as Court[];
    courts.push(...page);
    if (page.length < MAP_COURTS_PAGE_SIZE) return previewCourts(courts);
  }
}

const cacheOptions = { revalidate: 60, tags: [MAP_COURTS_CACHE_TAG] };
const getCachedMapCourtBase = unstable_cache(fetchMapCourtBase, ["map-court-base-v4-futsal", isFutsalPreview() ? "preview" : "public"], cacheOptions);

// The complete map exceeds Next.js's 2 MiB cache-entry limit. Enrich/cache bounded
// chunks while preserving the original court order and every field used by the client.
const getCachedMapCourtChunk = unstable_cache(async (courts: Court[]) => {
  const courtsWithRules = await attachBookingRules(courts);
  return attachBlogLinks(courtsWithRules);
}, ["map-court-chunk-v1"], cacheOptions);

// Only public data is shared. URL, selection, login and app state remain outside the cache.
export async function getCachedMapCourts(sportType?: SportType) {
  const courts = sportType ? await getCachedMapCourtBase(sportType) : (await Promise.all(
    (["tennis", "badminton", "basketball", "futsal"] as const).map(sport => getCachedMapCourtBase(sport))
  )).flat();
  const chunks: Court[][] = [];
  for (let index = 0; index < courts.length; index += 100) {
    chunks.push(courts.slice(index, index + 100));
  }
  return (await Promise.all(chunks.map((chunk) => getCachedMapCourtChunk(chunk)))).flat();
}
