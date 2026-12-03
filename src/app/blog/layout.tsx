import type { Metadata } from "next";
import Link from "next/link";
import { BlogHeader } from "./_components/BlogHeader";
import styles from "./blog.module.css";
export const metadata: Metadata = { title: "블로그 | Courts Korea", description: "테니스, 배드민턴, 농구. 코트를 찾는 순간부터 경기가 끝난 뒤까지, 스포츠를 더 즐겁게 만드는 이야기.", robots: { index: true, follow: true } };
export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${styles.surface} blog-document-surface`}><a href="#blog-main" className={styles.skip}>본문 바로가기</a><BlogHeader />{children}<footer className={styles.footer}><div><Link href="/" className={styles.footerBrand}>Courts Korea</Link><span>© {new Date().getFullYear()} Courts Korea</span></div><nav aria-label="블로그 하단 메뉴"><Link href="/blog">블로그</Link><Link href="/tennis">코트 찾기</Link><Link href="/support">고객문의</Link><Link href="/privacy">개인정보처리방침</Link></nav></footer></div>;
}
