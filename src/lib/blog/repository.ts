import "server-only";
import { assertBlogThumbnail } from "./images";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { mutateLocalPosts, readLocalPosts, isLocalBlogEnabled } from "./local-store";
import { isPublished, toSummary, type BlogInput, type BlogPost, type BlogSport, type BlogSummary } from "./types";
const SUMMARY_FIELDS = "id,slug,title,excerpt,sport,thumbnail_url,thumbnail_alt,author,status,featured,seo_title,seo_description,published_at,created_at,updated_at";
function publicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }) },
  });
}
export const listPublicPosts = cache(async (sport?: BlogSport): Promise<BlogSummary[]> => {
  if (isLocalBlogEnabled()) return (await readLocalPosts()).filter(p => isPublished(p) && (!sport || p.sport === sport)).sort((a,b) => b.published_at!.localeCompare(a.published_at!)).map(toSummary);
  const all: BlogSummary[] = [];
  // Paginate instead of silently losing articles after PostgREST's default row limit.
  for (let offset = 0; ; offset += 500) {
    let query = publicClient().from("blog_posts").select(SUMMARY_FIELDS).eq("status", "published").lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).order("id").range(offset, offset + 499);
    if (sport) query = query.eq("sport", sport);
    const { data, error } = await query;
    if (error) throw new Error("블로그 글을 불러오지 못했습니다.", { cause: error });
    all.push(...(data as BlogSummary[]));
    if (data.length < 500) return all;
  }
});
export const getPublicPost = cache(async (slug: string): Promise<BlogPost | null> => {
  if (isLocalBlogEnabled()) return (await readLocalPosts()).find(p => p.slug === slug && isPublished(p)) ?? null;
  const { data, error } = await publicClient().from("blog_posts").select("*").eq("slug", slug).eq("status", "published").lte("published_at", new Date().toISOString()).maybeSingle();
  if (error) throw new Error("블로그 글을 불러오지 못했습니다.", { cause: error });
  return data as BlogPost | null;
});
export async function listAdminPosts(): Promise<BlogPost[]> {
  if (isLocalBlogEnabled()) return (await readLocalPosts()).sort((a,b) => b.updated_at.localeCompare(a.updated_at));
  const posts: BlogPost[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await getSupabaseAdmin().from("blog_posts").select("*").order("updated_at", { ascending: false }).order("id").range(offset, offset + 499);
    if (error) throw new Error("블로그 저장소를 확인해 주세요. DB 마이그레이션 적용이 필요할 수 있습니다.", { cause: error });
    posts.push(...(data as BlogPost[]));
    if (data.length < 500) return posts;
  }
}
export async function saveBlogPost(input: BlogInput, id?: string, expectedUpdatedAt?: string): Promise<BlogPost> {
  const now = new Date().toISOString();
  if (isLocalBlogEnabled()) return mutateLocalPosts(posts => {
    const existing = id ? posts.find(p => p.id === id) : undefined;
    if (id && !existing) throw new Error("수정할 글을 찾을 수 없습니다.");
    assertBlogThumbnail(input);
    if (existing && existing.updated_at !== expectedUpdatedAt) throw new Error("다른 창에서 수정된 글입니다. 목록을 새로고침한 후 다시 열어 주세요.");
    if (existing?.published_at && existing.slug !== input.slug) throw new Error("발행한 글의 주소는 변경할 수 없습니다.");
    if (posts.some(p => p.slug === input.slug && p.id !== id)) throw new Error("이미 사용 중인 글 주소입니다.");
    const post: BlogPost = { ...input, id: existing?.id ?? crypto.randomUUID(), created_at: existing?.created_at ?? now, updated_at: now, published_at: input.status === "published" ? existing?.published_at ?? now : existing?.published_at ?? null };
    return { posts: [...posts.filter(p => p.id !== id), post], result: post };
  });
  const admin = getSupabaseAdmin();
  const { data: existing, error: readError } = id ? await admin.from("blog_posts").select("*").eq("id", id).single() : { data: null, error: null };
  if (readError) throw new Error("수정할 글을 찾을 수 없습니다.");
  assertBlogThumbnail(input);
  if (existing?.published_at && existing.slug !== input.slug) throw new Error("발행한 글의 주소는 변경할 수 없습니다.");
  const payload = { ...input, updated_at: now, published_at: input.status === "published" ? existing?.published_at ?? now : existing?.published_at ?? null };
  const query = id ? admin.from("blog_posts").update(payload).eq("id", id).eq("updated_at", expectedUpdatedAt ?? "") : admin.from("blog_posts").insert(payload);
  const { data, error } = await query.select("*").maybeSingle();
  if (error?.code === "23505") throw new Error("이미 사용 중인 글 주소입니다.");
  if (error) throw new Error("글을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", { cause: error });
  if (!data) throw new Error("다른 창에서 수정된 글입니다. 목록을 새로고침한 후 다시 열어 주세요.");
  return data as BlogPost;
}
