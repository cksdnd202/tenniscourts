import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { authorizeBlogAdmin } from "@/lib/blog/admin";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { localBlogDirectory, isLocalBlogEnabled } from "@/lib/blog/local-store";
export const runtime = "nodejs";
const MAX_BYTES = 5 * 1024 * 1024;
export async function POST(req: NextRequest) {
  const denied = await authorizeBlogAdmin(req); if (denied) return denied;
  if (Number(req.headers.get("content-length")) > MAX_BYTES + 65536) return NextResponse.json({ error: "5MB 이하의 이미지를 선택해 주세요." }, { status: 413 });
  try {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || !file.size || file.size > MAX_BYTES) throw new Error("5MB 이하의 JPG, PNG, WebP 이미지를 선택해 주세요.");
    const buffer = Buffer.from(await file.arrayBuffer());
    const png = buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const jpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const webp = buffer.toString("ascii",0,4) === "RIFF" && buffer.toString("ascii",8,12) === "WEBP";
    const type = png ? "image/png" : jpg ? "image/jpeg" : webp ? "image/webp" : null;
    if (!type || file.type !== type) throw new Error("JPG, PNG, WebP 형식의 이미지 파일만 업로드할 수 있습니다.");
    const name = `${crypto.randomUUID()}.${png ? "png" : jpg ? "jpg" : "webp"}`;
    if (isLocalBlogEnabled()) {
      await mkdir(path.join(localBlogDirectory, "media"), { recursive: true });
      await writeFile(path.join(localBlogDirectory, "media", name), buffer);
      return NextResponse.json({ url: `/api/blog/media/${name}` }, { status: 201 });
    }
    const admin = getSupabaseAdmin();
    const { error } = await admin.storage.from("blog-media").upload(name, buffer, { contentType: type, cacheControl: "31536000", upsert: false });
    if (error) { console.error("blog image upload", error); return NextResponse.json({ error: "이미지를 업로드하지 못했습니다. 블로그 이미지 저장소를 확인해 주세요." }, { status: 503 }); }
    return NextResponse.json({ url: admin.storage.from("blog-media").getPublicUrl(name).data.publicUrl }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "이미지를 업로드하지 못했습니다." }, { status: 400 }); }
}
