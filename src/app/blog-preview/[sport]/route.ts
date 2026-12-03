import { readFile } from "node:fs/promises";
import path from "node:path";
import { localBlogDirectory, isLocalBlogEnabled } from "@/lib/blog/local-store";
export async function GET(_req: Request, { params }: { params: Promise<{ sport: string }> }) {
  const { sport } = await params;
  if (!isLocalBlogEnabled() || !/^(tennis|badminton|basketball)\.svg$/.test(sport)) return new Response(null, { status: 404 });
  try { return new Response(await readFile(path.join(localBlogDirectory, "artwork", sport)), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } }); }
  catch { return new Response(null, { status:404 }); }
}
