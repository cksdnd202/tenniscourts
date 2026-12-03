import { NextRequest, NextResponse } from "next/server";
import { authorizeBlogAdmin } from "@/lib/blog/admin";
import { listAdminPosts, saveBlogPost } from "@/lib/blog/repository";
import { validateBlogInput } from "@/lib/blog/validation";
import { isLocalBlogEnabled } from "@/lib/blog/local-store";
import { revalidatePath } from "next/cache";
export async function GET(req: NextRequest) {
  const denied = await authorizeBlogAdmin(req); if (denied) return denied;
  try { return NextResponse.json({ posts: await listAdminPosts() }, { headers: { "Cache-Control": "no-store", "X-Blog-Store": isLocalBlogEnabled() ? "local" : "supabase" } }); }
  catch (error) { console.error("blog admin load", error); return NextResponse.json({ error: "글을 불러오지 못했습니다. 블로그 저장소 설정을 확인해 주세요." }, { status: 503 }); }
}
async function save(req: NextRequest, editing: boolean) {
  const denied = await authorizeBlogAdmin(req); if (denied) return denied;
  try {
    const body = await req.json();
    if (!body || Array.isArray(body) || typeof body !== "object") throw new Error("글 정보를 확인해 주세요.");
    if (editing && (typeof body.id !== "string" || !/^[\da-f-]{36}$/i.test(body.id) || typeof body.updated_at !== "string" || !Number.isFinite(Date.parse(body.updated_at)))) throw new Error("수정할 글 정보를 확인해 주세요.");
    const post = await saveBlogPost(validateBlogInput(body), editing ? body.id : undefined, body.updated_at);
    revalidatePath("/blog", "layout"); revalidatePath("/sitemap.xml");
    return NextResponse.json({ post }, { status: editing ? 200 : 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "글을 저장하지 못했습니다." }, { status: 400 }); }
}
export function POST(req: NextRequest) { return save(req, false); }
export function PUT(req: NextRequest) { return save(req, true); }
