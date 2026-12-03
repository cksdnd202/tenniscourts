import type { Metadata } from "next";
import { BLOG_LABELS, type BlogSport } from "./types";
export const BLOG_SITE = "https://courtskorea.com";
export function listingMetadata(sport?: BlogSport, page = 1): Metadata {
  const title = `${sport ? `${BLOG_LABELS[sport]} 이야기` : "블로그"}${page > 1 ? ` · ${page}페이지` : ""} | Courts Korea`;
  const description = `${sport ? BLOG_LABELS[sport] : "테니스, 배드민턴, 농구"} 시설과 예약 가이드, 코트에서 만나는 스포츠 이야기. Courts Korea 블로그에서 만나보세요.`;
  const path = `${sport ? `/blog/category/${sport}` : "/blog"}${page > 1 ? `?page=${page}` : ""}`;
  return { title, description, alternates: { canonical: path }, openGraph: { title, description, url: path, type: "website", locale: "ko_KR", siteName: "Courts Korea", images: [{ url: "/courtskroea_ogimg.png", width: 1200, height: 630 }] }, twitter: { card: "summary_large_image", title, description, images: ["/courtskroea_ogimg.png"] } };
}
export function jsonLd(value: unknown) { return JSON.stringify(value).replace(/</g, "\\u003c"); }
export function parseBlogPage(value?: string | string[]) { return typeof value === "string" && /^[1-9]\d*$/.test(value) ? Math.min(Number(value), 1000000) : 1; }
