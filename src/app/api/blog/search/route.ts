import { NextRequest, NextResponse } from "next/server";
import { listPublicPosts } from "@/lib/blog/repository";
import { isBlogSport } from "@/lib/blog/types";
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100).toLocaleLowerCase("ko-KR");
  const sport = req.nextUrl.searchParams.get("sport");
  if (sport && !isBlogSport(sport)) return NextResponse.json({ error: "종목을 확인해 주세요." }, { status: 400 });
  try {
    const posts = await listPublicPosts(isBlogSport(sport) ? sport : undefined);
    const matches = posts.filter(p => !q || `${p.title} ${p.excerpt} ${p.author}`.toLocaleLowerCase("ko-KR").includes(q));
    return NextResponse.json({ posts: matches.slice(0, 30), total: matches.length }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  } catch { return NextResponse.json({ error: "검색 결과를 불러오지 못했습니다. 다시 시도해 주세요." }, { status: 503 }); }
}
