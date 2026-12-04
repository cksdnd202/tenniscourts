import { getPublicPlayUrl } from "@/lib/appLaunch";
import Link from "next/link";
import { BLOG_LABELS, BLOG_PAGE_SIZE, blogDate, blogPath, type BlogSport, type BlogSummary } from "@/lib/blog/types";
import { BlogSportChip } from "./BlogSportChip";
import { BlogHero } from "./BlogHero";
import { BlogImage } from "./BlogImage";
import styles from "../blog.module.css";
export function BlogListing({ posts, popular, sport, page = 1 }: { posts: BlogSummary[]; popular: BlogSummary[]; sport?: BlogSport; page?: number }) {
  const featured = posts.filter(post => post.featured);
  const pages = Math.max(1, Math.ceil(posts.length / BLOG_PAGE_SIZE));
  const visible = posts.slice((page - 1) * BLOG_PAGE_SIZE, page * BLOG_PAGE_SIZE);
  const base = sport ? `/blog/category/${sport}` : "/blog";
  const pageHref = (number: number) => number === 1 ? base : `${base}?page=${number}`;
  const previousArrow = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>;
  const nextArrow = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg>;
  return <main id="blog-main" className={styles.listing}>
    <h1 className={styles.srOnly}>{sport ? `${BLOG_LABELS[sport]} 이야기` : "Courts Korea 블로그 — 코트에서 시작되는 이야기"}</h1>
    {!sport ? <BlogHero key={featured.map(post => post.id).join(",")} posts={featured} /> : null}
    <div className={styles.articleLayout}>
      <section><div className={styles.listHeading}><h2>{sport ? `${BLOG_LABELS[sport]} 이야기` : "전체 이야기"}</h2><span>{posts.length}</span></div>

        {visible.length ? <div className={styles.articleList}>{visible.map(post => <article key={post.id}><Link href={blogPath(post.slug)} className={styles.articleRow}><div className={styles.rowCopy}><div className={styles.articleMeta}><BlogSportChip sport={post.sport} /></div><h3>{post.title}</h3><p>{post.excerpt}</p><time dateTime={post.published_at ?? undefined}>{blogDate(post.published_at)}</time></div><BlogImage post={post}/></Link></article>)}</div> : <div className={styles.empty}><h3>곧, 코트에서 만나요.</h3><p>{sport ? BLOG_LABELS[sport] : "스포츠"}의 즐거움을 나눌 이야기를 준비하고 있어요.</p><Link href={sport ? `/${sport}` : "/tennis"}>먼저 코트 둘러보기 ↗</Link></div>}
        {pages > 1 ? <nav className={styles.pagination} aria-label="글 목록 페이지">
          {page > 1 ? <Link href={pageHref(page - 1)} aria-label="이전 페이지">{previousArrow}</Link> : <span className={styles.pageDisabled} aria-disabled="true" aria-label="이전 페이지">{previousArrow}</span>}
          {Array.from({ length: pages }, (_, i) => i + 1).filter(p => p === 1 || p === pages || Math.abs(p - page) <= 2).map((p, index, numbers) => <span key={p} className={styles.pageNumber}>{index > 0 && p - numbers[index - 1] > 1 ? <span>…</span> : null}<Link href={pageHref(p)} aria-current={page === p ? "page" : undefined}>{p}</Link></span>)}
          {page < pages ? <Link href={pageHref(page + 1)} aria-label="다음 페이지">{nextArrow}</Link> : <span className={styles.pageDisabled} aria-disabled="true" aria-label="다음 페이지">{nextArrow}</span>}
        </nav> : null}
      </section>
      <aside className={styles.sidebar}><section className={styles.recent} aria-labelledby="popular-posts-heading"><h2 id="popular-posts-heading">인기 있는 글</h2><ol>{popular.map((post, i) => <li key={post.id}><Link href={blogPath(post.slug)}><span className={styles.rank} aria-label={`${i + 1}위`}>{i + 1}</span><div><h3>{post.title}</h3></div></Link></li>)}</ol>{!popular.length ? <p className={styles.popularEmpty}>최근 30일 동안 조회된 글이 없어요.</p> : null}</section><section className={styles.courtCta}><Link href="/">코트 찾아보기 <span aria-hidden="true">↗</span></Link></section><section className={styles.appCta} aria-label="앱 다운로드"><h2>앱으로 더 편하게</h2><a href={getPublicPlayUrl()} target="_blank" rel="noopener noreferrer" aria-label="Google Play에서 Courts Korea 앱 다운로드"><svg width="24" height="27" viewBox="0 0 24 27" aria-hidden="true"><path fill="#4285F4" d="M1 1 14 13.5 1 26Z"/><path fill="#34A853" d="m1 1 16 9-3 3.5Z"/><path fill="#FBBC04" d="m17 10 6 3.5-6 3.5-3-3.5Z"/><path fill="#EA4335" d="m1 26 13-12.5 3 3.5Z"/></svg><span>Google Play <span aria-hidden="true">↗</span></span></a></section></aside>
    </div>
  </main>;
}
