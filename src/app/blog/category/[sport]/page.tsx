import { BLOG_PAGE_SIZE } from "@/lib/blog/types";
import { listPopularPosts } from "@/lib/blog/popularity";
import { notFound } from "next/navigation";
import { listPublicPosts } from "@/lib/blog/repository";
import { isBlogSport } from "@/lib/blog/types";
import { listingMetadata, parseBlogPage } from "@/lib/blog/seo";
import { BlogListing } from "../../_components/BlogListing";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ sport: string }>; searchParams: Promise<{ page?: string | string[] }> };
export async function generateMetadata({ params, searchParams }: Props) {
  const { sport } = await params; if (!isBlogSport(sport)) notFound();
  return listingMetadata(sport, parseBlogPage((await searchParams).page));
}
export default async function CategoryPage({ params, searchParams }: Props) {
  const { sport } = await params; if (!isBlogSport(sport)) notFound();
  const page = parseBlogPage((await searchParams).page);
  const [posts, popular] = await Promise.all([listPublicPosts(sport), listPopularPosts(sport)]);
  if (page > Math.max(1, Math.ceil(posts.length / BLOG_PAGE_SIZE))) notFound();
  return <BlogListing popular={popular} posts={posts} sport={sport} page={page} />;
}
