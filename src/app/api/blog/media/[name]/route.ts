import { readFile } from "node:fs/promises";
import path from "node:path";
import { localBlogDirectory, isLocalBlogEnabled } from "@/lib/blog/local-store";
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!isLocalBlogEnabled() || !/^[\da-f-]{36}\.(png|jpg|webp)$/.test(name)) return new Response(null, { status: 404 });
  try {
    const data = await readFile(path.join(localBlogDirectory, "media", name));
    return new Response(data, { headers: { "Content-Type": name.endsWith("png") ? "image/png" : name.endsWith("webp") ? "image/webp" : "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch { return new Response(null, { status: 404 }); }
}
