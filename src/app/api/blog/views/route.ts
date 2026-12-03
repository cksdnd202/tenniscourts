import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { recordBlogView } from "@/lib/blog/popularity";
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin) {
    try { if (new URL(origin).host !== req.headers.get("host")) return new NextResponse(null, { status: 403 }); }
    catch { return new NextResponse(null, { status: 403 }); }
  }
  if (/bot|crawler|spider|headless|preview|facebookexternalhit/i.test(req.headers.get("user-agent") ?? "")) return new NextResponse(null, { status: 204 });
  if (Number(req.headers.get("content-length")) > 1024) return new NextResponse(null, { status: 413 });
  try {
    const { slug } = await req.json();
    if (typeof slug !== "string" || slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return new NextResponse(null, { status: 400 });
    const cookie = req.cookies.get("ck_blog_reader")?.value;
    const visitor = cookie && /^[a-f0-9-]{36}$/i.test(cookie) ? cookie : randomUUID();
    await recordBlogView(slug, createHash("sha256").update(visitor).digest("hex"));
    const response = new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    if (visitor !== cookie) response.cookies.set("ck_blog_reader", visitor, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 31 * 86400, path: "/api/blog/views" });
    return response;
  } catch (error) {
    console.error("blog view recording failed", error);
    return new NextResponse(null, { status: 503 });
  }
}
