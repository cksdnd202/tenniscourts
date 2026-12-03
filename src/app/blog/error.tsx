"use client";
import styles from "./blog.module.css";
export default function BlogError({ reset }: { reset: () => void }) {
  return <main id="blog-main" className={styles.error}><h1>이야기를 불러오지 못했어요.</h1><p>잠시 후 다시 방문해 주세요.</p><button onClick={reset}>다시 시도하기</button></main>;
}
