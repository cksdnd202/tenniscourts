import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicPost, listPublicPosts } from "@/lib/blog/repository";
import { BLOG_LABELS, blogDate, blogPath } from "@/lib/blog/types";
import { getBlogContentImages } from "@/lib/blog/images";
import { BLOG_SITE, jsonLd } from "@/lib/blog/seo";
import { BlogViewTracker } from "../_components/BlogViewTracker";
import { BlogSportChip } from "../_components/BlogSportChip";
import { BlogBody } from "../_components/BlogBody";
import { BlogImage } from "../_components/BlogImage";
import { ShareButton } from "../_components/ShareButton";
import styles from "../blog.module.css";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPublicPost((await params).slug); if (!post) notFound();
  const title = post.seo_title || `${post.title} | Courts Korea`;
  const description = post.seo_description || post.excerpt;
  const url = `${BLOG_SITE}${blogPath(post.slug)}`;
  const images = post.thumbnail_url ? [{ url: post.thumbnail_url, alt: post.thumbnail_alt }] : ["/courtskroea_ogimg.png"];
  return { title, description, alternates: { canonical: url }, authors: [{ name: post.author }], openGraph: { type: "article", title, description, url, images, publishedTime: post.published_at!, modifiedTime: post.updated_at, authors: [post.author], section: BLOG_LABELS[post.sport], locale: "ko_KR", siteName: "Courts Korea" }, twitter: { card: "summary_large_image", title, description, images } };
}
export default async function ArticlePage({ params }: Props) {
  const post = await getPublicPost((await params).slug); if (!post) notFound();
  const related = (await listPublicPosts(post.sport)).filter(p => p.id !== post.id).slice(0, 2);
  const url = `${BLOG_SITE}${blogPath(post.slug)}`;
  const thumbnailInBody = getBlogContentImages(post.content).some(image => image.url === post.thumbnail_url);
  const schema = { "@context": "https://schema.org", "@graph": [
    { "@type": "BlogPosting", "@id": `${url}#article`, mainEntityOfPage: url, headline: post.title, description: post.seo_description || post.excerpt, image: post.thumbnail_url ? [new URL(post.thumbnail_url, BLOG_SITE).href] : undefined, datePublished: post.published_at, dateModified: post.updated_at, author: { "@type": "Organization", name: post.author, url: BLOG_SITE }, publisher: { "@type": "Organization", name: "Courts Korea", url: BLOG_SITE, logo: { "@type": "ImageObject", url: `${BLOG_SITE}/courtskorea_favicon.png` } }, inLanguage: "ko-KR", articleSection: BLOG_LABELS[post.sport] },
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "블로그", item: `${BLOG_SITE}/blog` }, { "@type": "ListItem", position: 2, name: BLOG_LABELS[post.sport], item: `${BLOG_SITE}/blog/category/${post.sport}` }, { "@type": "ListItem", position: 3, name: post.title, item: url }] }
  ] };
  return <main id="blog-main" className={styles.detail}><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} /><article><BlogViewTracker slug={post.slug} />
    <header className={styles.articleHeader}><Link href={`/blog/category/${post.sport}`}><BlogSportChip sport={post.sport} /></Link><h1>{post.title}</h1><p className={styles.articleExcerpt}>{post.excerpt}</p><div className={styles.byline}><time dateTime={post.published_at!}>{blogDate(post.published_at)}</time></div></header>
    {post.thumbnail_url && !thumbnailInBody ? <div className={styles.cover}><BlogImage post={post} priority /></div> : null}
    <BlogBody content={post.content}/>
    <div className={styles.articleEnd}><ShareButton key={post.id} /></div>
  </article><section className={styles.related}><div className={styles.relatedHeading}><h2>이런 이야기도 있어요</h2><Link href={`/blog/category/${post.sport}`}>전체 보기 ↗</Link></div><div className={styles.relatedGrid}>{related.map(p => <Link key={p.id} href={blogPath(p.slug)}><BlogImage post={p}/><BlogSportChip sport={p.sport} /><h3>{p.title}</h3></Link>)}</div><Link className={styles.backLink} href="/blog">← 블로그 목록으로</Link></section></main>;
}
