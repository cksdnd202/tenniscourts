export const BLOG_PAGE_SIZE = 5;
export const BLOG_SPORTS = ["tennis", "badminton", "basketball"] as const;
export type BlogSport = (typeof BLOG_SPORTS)[number];
export const BLOG_LABELS: Record<BlogSport, string> = { tennis: "테니스", badminton: "배드민턴", basketball: "농구" };
export type BlogPost = {
  id: string; slug: string; title: string; excerpt: string; content: string;
  sport: BlogSport; thumbnail_url: string | null; thumbnail_alt: string;
  author: string; status: "draft" | "published"; featured: boolean;
  seo_title: string; seo_description: string;
  published_at: string | null; created_at: string; updated_at: string;
};
export type BlogSummary = Omit<BlogPost, "content">;
export type BlogInput = Pick<BlogPost, "slug" | "title" | "excerpt" | "content" | "sport" | "thumbnail_url" | "thumbnail_alt" | "author" | "status" | "featured" | "seo_title" | "seo_description">;
export function isBlogSport(value: unknown): value is BlogSport {
  return BLOG_SPORTS.includes(value as BlogSport);
}
export function blogPath(slug: string) { return `/blog/${encodeURIComponent(slug)}`; }
export function blogDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(new Date(value)) : "";
}
export function isPublished(post: BlogPost) {
  return post.status === "published" && !!post.published_at && Date.parse(post.published_at) <= Date.now();
}
export function toSummary(post: BlogPost): BlogSummary {
  const { content, ...summary } = post;
  void content;
  return summary;
}
export function safeBlogImage(value: string) {
  if (/^\/(?!\/)[^\s\\]*$/.test(value)) return value;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}

export function isAiGeneratedBlogImage(src: string) {
  try { return new URL(src, "https://courtskorea.com").searchParams.get("ck_ai") === "1"; }
  catch { return false; }
}
