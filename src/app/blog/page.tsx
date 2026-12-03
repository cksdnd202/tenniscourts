import { BLOG_PAGE_SIZE } from "@/lib/blog/types";
import { listPopularPosts } from "@/lib/blog/popularity";
import { notFound } from "next/navigation";
import { listPublicPosts } from "@/lib/blog/repository";
import { listingMetadata, parseBlogPage } from "@/lib/blog/seo";
import { BlogListing } from "./_components/BlogListing";
export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ page?: string | string[] }> };
export async function generateMetadata({ searchParams }: Props) { return listingMetadata(undefined, parseBlogPage((await searchParams).page)); }
export default async function BlogPage({ searchParams }: Props) {
  const page = parseBlogPage((await searchParams).page);
  const [posts, popular] = await Promise.all([listPublicPosts(), listPopularPosts()]);
  if (page > Math.max(1, Math.ceil(posts.length / BLOG_PAGE_SIZE))) notFound();
  return <BlogListing popular={popular} posts={posts} page={page} />;
}
