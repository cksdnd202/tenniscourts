import Link from "next/link";
import styles from "./blog.module.css";
export default function BlogNotFound() { return <main id="blog-main" className={styles.error}><h1>이야기를 찾을 수 없어요.</h1><p>주소를 다시 확인하거나 다른 이야기를 만나보세요.</p><Link href="/blog">블로그로 돌아가기</Link></main>; }
