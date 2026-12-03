"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HeaderAppDownload } from "@/app/HeaderAppDownload";
import { BLOG_LABELS, BLOG_SPORTS, blogPath, type BlogSport, type BlogSummary } from "@/lib/blog/types";
import { BlogSportChip } from "./BlogSportChip";
import { BlogImage } from "./BlogImage";
import styles from "../blog.module.css";
function subscribeToScroll(notify: () => void) {
  window.addEventListener("scroll", notify, { passive: true });
  window.addEventListener("pageshow", notify);
  return () => { window.removeEventListener("scroll", notify); window.removeEventListener("pageshow", notify); };
}
const getScrolled = () => window.scrollY > 0;
const getServerScrolled = () => false;

export function BlogHeader() {
  const path = usePathname();
  const scrolled = useSyncExternalStore(subscribeToScroll, getScrolled, getServerScrolled);
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sport, setSport] = useState<BlogSport | "all">("all");
  const [results, setResults] = useState<BlogSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setError("");
      try {
        const params = new URLSearchParams({ q: query }); if (sport !== "all") params.set("sport", sport);
        const response = await fetch(`/api/blog/search?${params}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (!controller.signal.aborted) { setResults(data.posts); setTotal(data.total); }
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "검색하지 못했습니다."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, query, sport]);
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = original; };
  }, [open]);
  const close = () => { dialog.current?.close(); setOpen(false); opener.current?.focus(); };
  return <>
    <header className={styles.header} data-scrolled={scrolled}>
      <div className={styles.headerInner}>
        <Link className={styles.brand} href="/blog" aria-label="Courts Korea 블로그 메인페이지"><Image src="/courtskroea_logo_svg.svg" alt="Courts Korea" width={160} height={30} priority /><span className={styles.blogBrandLink}>blog</span></Link>
        <nav className={styles.sportNav} aria-label="블로그 종목">{BLOG_SPORTS.map(s => <Link key={s} href={`/blog/category/${s}`} aria-current={path === `/blog/category/${s}` ? "page" : undefined}>{BLOG_LABELS[s]}</Link>)}</nav>
        <div className={styles.headerActions}><Link href="/" className={styles.courtFindLink}>코트 찾기</Link><HeaderAppDownload /><button ref={opener} className={styles.searchButton} aria-label="블로그 검색 열기" aria-haspopup="dialog" onClick={() => { setOpen(true); dialog.current?.showModal(); input.current?.focus(); }}><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button></div>
      </div>
    </header>
    <dialog ref={dialog} className={styles.searchDialog} aria-labelledby="blog-search-heading" onCancel={event => { event.preventDefault(); close(); }}>
      <div className={styles.searchInner}>
        <div className={styles.searchTop}><Link href="/blog" onClick={event => { event.preventDefault(); close(); router.push("/blog"); }} className={styles.searchBrand}>Courts Korea <span>blog</span></Link><button onClick={close} className={styles.closeButton} aria-label="검색 닫기">×</button></div>
        <h2 id="blog-search-heading" className={styles.srOnly}>블로그 검색</h2>
        <div className={styles.searchInputWrap}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input ref={input} value={query} onChange={e => { setQuery(e.target.value); setLoading(true); }} placeholder="궁금한 스포츠 이야기를 검색해 보세요" aria-label="블로그 검색어" maxLength={100} autoComplete="off" />{query ? <button onClick={() => { setQuery(""); input.current?.focus(); }} aria-label="검색어 지우기">×</button> : null}</div>
        <div className={styles.searchFilters}>{(["all", ...BLOG_SPORTS] as const).map(s => <button key={s} aria-pressed={sport === s} onClick={() => { setSport(s); setLoading(true); }}>{s === "all" ? "전체" : BLOG_LABELS[s]}</button>)}</div>
        <div className={styles.searchStatus} role="status" aria-live="polite">{loading ? "검색 중…" : error || (query ? `검색 결과 ${total}개${total > 30 ? " · 최근 30개 표시" : ""}` : "최근 이야기")}</div>
        {!loading && !error ? <div className={styles.searchResults}>{results.map(post => <Link href={blogPath(post.slug)} key={post.id} onClick={event => { event.preventDefault(); close(); router.push(blogPath(post.slug)); }} className={styles.searchResult}><div><BlogSportChip sport={post.sport} /><h3>{post.title}</h3><p>{post.excerpt}</p></div><BlogImage post={post}/></Link>)}{!results.length ? <p className={styles.searchEmpty}>{query ? "검색 결과가 없어요. 다른 검색어로 찾아보세요." : "새로운 이야기를 준비하고 있어요."}</p> : null}</div> : null}
      </div>
    </dialog>
  </>;
}
