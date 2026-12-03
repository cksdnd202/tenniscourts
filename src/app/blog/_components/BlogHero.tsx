"use client";

import Link from "next/link";
import { useState } from "react";
import { blogPath, type BlogSummary } from "@/lib/blog/types";
import { BlogImage } from "./BlogImage";
import styles from "../blog.module.css";

export function BlogHero({ posts }: { posts: BlogSummary[] }) {
  const [index, setIndex] = useState(0);
  if (!posts.length) return null;
  const activeIndex = index % posts.length;
  const post = posts[activeIndex];
  const move = (direction: number) => setIndex(current => (current + direction + posts.length) % posts.length);

  return (
    <section
      className={styles.featured}
      aria-label="블로그 추천 글"
      aria-roledescription="캐러셀"
      onKeyDown={event => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className={styles.featuredCopy}>
        <div className={styles.heroText} aria-live="polite" aria-atomic="true">
          <Link href={blogPath(post.slug)} className={styles.heroLink}><h2>{post.title}</h2><p>{post.excerpt}</p></Link>
          <span className={styles.srOnly}>{`${activeIndex + 1} / ${posts.length}`}</span>
        </div>
        <div className={styles.heroControls}>
          <button type="button" onClick={() => move(-1)} disabled={posts.length < 2} aria-label="이전 추천 글">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
          </button>
          <button type="button" onClick={() => move(1)} disabled={posts.length < 2} aria-label="다음 추천 글">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg>
          </button>
        </div>
      </div>
      <Link href={blogPath(post.slug)} className={styles.heroImage} aria-label={`${post.title} 읽기`}>
        <BlogImage key={post.id} post={post} priority={activeIndex === 0} />
      </Link>
    </section>
  );
}
