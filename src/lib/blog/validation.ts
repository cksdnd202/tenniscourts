import { isBlogSport, safeBlogImage, type BlogInput } from "./types";
function text(body: Record<string, unknown>, name: string, max: number) {
  const value = typeof body[name] === "string" ? body[name].trim() : "";
  if (value.length > max) throw new Error(`${name} 입력 길이를 초과했습니다. (최대 ${max}자)`);
  return value;
}
export function validateBlogInput(body: Record<string, unknown>): BlogInput {
  const title = text(body, "title", 150);
  const slug = text(body, "slug", 120);
  const excerpt = text(body, "excerpt", 300);
  const content = text(body, "content", 100000);
  if (!title || !content) throw new Error("제목과 본문을 입력해 주세요.");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || ["category", "search", "preview"].includes(slug)) throw new Error("글 주소는 영문 소문자, 숫자, 하이픈으로 입력해 주세요.");
  if (!isBlogSport(body.sport)) throw new Error("종목을 선택해 주세요.");
  if (body.status !== "draft" && body.status !== "published") throw new Error("올바른 게시 상태를 선택해 주세요.");
  const image = text(body, "thumbnail_url", 2000);
  const thumbnail_url = image ? safeBlogImage(image) : null;
  if (image && !thumbnail_url) throw new Error("이미지는 HTTPS 주소 또는 사이트 내 경로를 입력해 주세요.");
  const thumbnail_alt = text(body, "thumbnail_alt", 200);
  if (body.status === "published" && (!excerpt || !thumbnail_url || !thumbnail_alt)) throw new Error("발행하려면 요약, 썸네일, 이미지 설명을 입력해 주세요.");
  return { title, slug, excerpt, content, sport: body.sport, status: body.status, thumbnail_url, thumbnail_alt,
    author: text(body, "author", 80) || "Courts Korea", featured: body.featured === true,
    seo_title: text(body, "seo_title", 100), seo_description: text(body, "seo_description", 200) };
}
