import type { Metadata } from "next";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { AdminAuthGate } from "../admin/AdminAuthGate";
import { CourtFilter } from "../CourtFilter";
import { CourtSearchHeader } from "../CourtSearchHeader";
import type { Court, CourtBookingRule } from "../types";

export const revalidate = 60;

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

const COURT_CARD_SELECT =
  "id, created_at, slug, use_or_not, basic_court_name, basic_owner_type, basic_address, basic_region, basic_city, booking_open_day_owner, booking_open_time_owner, booking_open_day_normal, booking_open_time_normal, booking_normal_iscurrentmonth, court_count_hard_indoor, court_count_hard_outdoor, court_count_grass_indoor, court_count_grass_outdoor, court_count_clay_indoor, court_count_clay_outdoor, booking_site_link, basic_map_link, booking_rule_type, booking_lottery_desc, booking_open_type, booking_eligibility_first, booking_eligibility_second, booking_open_offset, booking_open_day_of_month, booking_open_day_of_week, booking_open_ordinal";

async function attachBookingRules(courts: Court[]) {
  const courtIds = courts.map((court) => court.id).filter(Boolean);
  if (courtIds.length === 0) return courts.map((court) => ({ ...court, court_booking_rules: [] }));

  const bookingRules: CourtBookingRule[] = [];
  for (let index = 0; index < courtIds.length; index += 100) {
    const idChunk = courtIds.slice(index, index + 100);
    const { data: rules, error } = await getSupabaseAdmin()
      .from("court_booking_rules")
      .select("*")
      .in("court_id", idChunk)
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    bookingRules.push(...((rules ?? []) as CourtBookingRule[]));
  }

  const rulesByCourtId = new Map<string, NonNullable<Court["court_booking_rules"]>>();
  for (const rule of bookingRules) {
    const courtId = rule.court_id;
    if (!courtId) continue;
    const current = rulesByCourtId.get(courtId) ?? [];
    current.push(rule as NonNullable<Court["court_booking_rules"]>[number]);
    rulesByCourtId.set(courtId, current);
  }

  return courts.map((court) => ({
    ...court,
    court_booking_rules: rulesByCourtId.get(court.id) ?? [],
  }));
}

export default async function ListTestPage() {
  // Preview builds intentionally do not receive the production admin key.
  // Keep this admin-only test surface unavailable rather than fetch privileged data.
  if (process.env.VERCEL_ENV === "preview" && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <AdminAuthGate>
        <main className="mx-auto max-w-3xl p-6">
          <p>Preview 환경에서는 관리자 테스트 데이터가 제공되지 않습니다.</p>
        </main>
      </AdminAuthGate>
    );
  }

  const { data, error } = await supabase
    .from("courtinfo")
    .select(COURT_CARD_SELECT)
    .eq("sport_type", "tennis")
    .eq("use_or_not", true)
    .order("created_at", { ascending: false });

  if (error) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <h1 className="mb-4 text-2xl font-bold">Courts Korea</h1>
        <p className="text-red-500">에러: {error.message}</p>
      </main>
    );
  }

  const list = await attachBookingRules((data ?? []) as Court[]);

  return (
    <AdminAuthGate>
      <CourtSearchHeader courts={list} />
      <main className="mx-auto flex h-screen w-auto flex-col overflow-hidden bg-black pt-[73px]">
        <CourtFilter courts={list} showViewToggle />
      </main>
    </AdminAuthGate>
  );
}
