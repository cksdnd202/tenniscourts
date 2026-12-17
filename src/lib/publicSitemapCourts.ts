import { supabase } from "@/lib/supabase";

type SitemapCourtRow = { id: string; slug: string | null };

// Only query public, active facility identifiers; no booking data or admin key.
export async function fetchPublicSitemapCourts(
  sportType: "badminton" | "basketball" | "futsal"
): Promise<SitemapCourtRow[]> {
  const courts: SitemapCourtRow[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("courtinfo")
      .select("id, slug")
      .eq("sport_type", sportType)
      .eq("use_or_not", true)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(`sitemap: failed to fetch ${sportType} court slugs: ${error.message}`);
    const rows = (data ?? []) as SitemapCourtRow[];
    courts.push(...rows);
    if (rows.length < pageSize) return courts;
  }
}
