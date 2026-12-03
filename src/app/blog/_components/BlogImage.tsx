import Image from "next/image";
import { BLOG_LABELS, type BlogSummary } from "@/lib/blog/types";
import styles from "../blog.module.css";
export function BlogImage({ post, priority = false }: { post: BlogSummary; priority?: boolean }) {
  return <div className={styles.imageFrame}>{post.thumbnail_url ? <Image src={post.thumbnail_url} alt={post.thumbnail_alt || post.title} fill unoptimized priority={priority} sizes="(max-width: 700px) 90vw, 560px" /> : <div className={`${styles.imageFallback} ${styles[post.sport]}`}><span>{BLOG_LABELS[post.sport]}</span><span>Courts Korea</span></div>}</div>;
}
