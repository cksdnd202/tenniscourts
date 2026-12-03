import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { isLocalBlogEnabled, localBlogDirectory, readLocalPosts } from "./local-store";
import { listPublicPosts } from "./repository";
import { isPublished, type BlogSport, type BlogSummary } from "./types";
type LocalView = { post_id: string; visitor_hash: string; view_window: number; viewed_at: string };
const file = path.join(localBlogDirectory, "views.json");
let pending: Promise<unknown> = Promise.resolve();
async function localViews(): Promise<LocalView[]> {
  try { return JSON.parse(await readFile(file, "utf8")); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
}
export async function recordBlogView(slug: string, visitorHash: string) {
  if (!isLocalBlogEnabled()) {
    const { error } = await getSupabaseAdmin().rpc("record_editorial_blog_view", { p_slug: slug, p_visitor_hash: visitorHash });
    if (error) throw new Error("블로그 조회 집계 실패", { cause: error });
    return;
  }
  const work = pending.catch(() => undefined).then(async () => {
    const post = (await readLocalPosts()).find(p => p.slug === slug && isPublished(p));
    if (!post) return;
    const now = Date.now();
    const window = Math.floor(now / 1800000);
    const views = (await localViews()).filter(v => Date.parse(v.viewed_at) >= now - 30 * 86400000);
    if (views.some(v => v.post_id === post.id && v.visitor_hash === visitorHash && v.view_window === window)) return;
    views.push({ post_id: post.id, visitor_hash: visitorHash, view_window: window, viewed_at: new Date(now).toISOString() });
    await mkdir(localBlogDirectory, { recursive: true });
    const temp = `${file}.${crypto.randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(views));
    await rename(temp, file);
  });
  pending = work;
  await work;
}
export const listPopularPosts = cache(async (sport?: BlogSport): Promise<BlogSummary[]> => {
  try {
    const posts = sport ? await listPublicPosts(sport) : await listPublicPosts();
    if (isLocalBlogEnabled()) {
      const now = Date.now();
      const counts = new Map<string, number>();
      for (const view of await localViews()) {
        const time = Date.parse(view.viewed_at);
        if (time >= now - 30 * 86400000 && time <= now) counts.set(view.post_id, (counts.get(view.post_id) ?? 0) + 1);
      }
      return posts.filter(p => counts.has(p.id)).sort((a,b) => (counts.get(b.id)! - counts.get(a.id)!) || b.published_at!.localeCompare(a.published_at!) || a.id.localeCompare(b.id)).slice(0,3);
    }
    const { data, error } = await getSupabaseAdmin().rpc("popular_editorial_blog_posts", { p_sport: sport ?? null });
    if (error) throw error;
    const byId = new Map(posts.map(p => [p.id, p]));
    return (data as { post_id: string }[]).flatMap(row => { const post = byId.get(row.post_id); return post ? [post] : []; });
  } catch (error) {
    // Analytics availability must not take article listings offline.
    console.error("blog popularity unavailable", error);
    return [];
  }
});
