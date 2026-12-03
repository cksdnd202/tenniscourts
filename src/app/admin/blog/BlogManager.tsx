"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { BLOG_LABELS, BLOG_SPORTS, blogDate, blogPath, safeBlogImage, type BlogInput, type BlogPost } from "@/lib/blog/types";
import { getBlogContentImages } from "@/lib/blog/images";
import { BlogSportChip } from "@/app/blog/_components/BlogSportChip";
import { BlogBody } from "@/app/blog/_components/BlogBody";
import { BlogContentEditor, type BlogContentEditorHandle } from "./BlogContentEditor";
import { AdminPageHeader } from "../AdminUI";
import styles from "./editor.module.css";
const blank = (): BlogInput => ({ title: "", slug: "", excerpt: "", content: "", sport: "tennis", thumbnail_url: null, thumbnail_alt: "", author: "Courts Korea", status: "draft", featured: false, seo_title: "", seo_description: "" });
type Draft = BlogInput & { id?: string; updated_at?: string };
async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (session) headers.set("Authorization", `Bearer ${session.access_token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(url, { ...init, headers, cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "요청을 처리하지 못했습니다.");
  return body as T;
}
export function BlogManager() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [snapshot, setSnapshot] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [tag, setTag] = useState("all");
  const [page, setPage] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const publishDialog = useRef<HTMLDialogElement>(null);
  const [publishStatus, setPublishStatus] = useState<BlogInput["status"]>("published");
  const openSettings = () => {
    setPublishStatus(draft?.id ? draft.status : "published");
    setError("");
    setSettingsOpen(true);
    publishDialog.current?.showModal();
  };
  const closeSettings = () => {
    if (saving || uploading) return;
    publishDialog.current?.close();
    setSettingsOpen(false);
  };
  useEffect(() => {
    if (!settingsOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [settingsOpen]);
  const contentRef = useRef<BlogContentEditorHandle>(null);
  const dirty = draft !== null && JSON.stringify(draft) !== snapshot;
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setPosts((await request<{ posts: BlogPost[] }>("/api/admin/blog")).posts); }
    catch (e) { setError(e instanceof Error ? e.message : "글을 불러오지 못했습니다."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const select = (next: Draft | null) => {
    if (dirty && !window.confirm("저장하지 않은 변경사항이 있어요. 다른 글로 이동할까요?")) return;
    setSettingsOpen(false); setDraft(next); setSnapshot(JSON.stringify(next)); setPreview(false); setError(""); setNotice("");
  };
  const change = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft(current => current ? { ...current, [key]: value } : current);
  const insert = (before: string, after = "") => contentRef.current?.insert(before, after);
  const upload = async (file: File | undefined, thumbnail = false) => {
    if (!file) return;
    setUploading(true); setError("");
    try {
      const body = new FormData(); body.set("file", file);
      const data = await request<{ url: string }>("/api/admin/blog/media", { method: "POST", body });
      if (thumbnail) setDraft(current => current ? { ...current, thumbnail_url: data.url, thumbnail_alt: "" } : current);
      else contentRef.current?.insertImage(data.url);
    } catch (e) { setError(e instanceof Error ? e.message : "이미지를 업로드하지 못했습니다."); }
    finally { setUploading(false); }
  };
  const save = async (nextStatus: BlogInput["status"]) => {
    if (!draft) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const { post } = await request<{ post: BlogPost }>("/api/admin/blog", { method: draft.id ? "PUT" : "POST", body: JSON.stringify({ ...draft, status: nextStatus }) });
      setDraft(post); setSnapshot(JSON.stringify(post));
      setPosts(current => [post, ...current.filter(p => p.id !== post.id)]);
      publishDialog.current?.close(); setSettingsOpen(false);
      setNotice(nextStatus === "published" ? "글을 발행했습니다." : "초안을 저장했습니다.");
    } catch (e) { setSettingsOpen(true); setError(e instanceof Error ? e.message : "글을 저장하지 못했습니다."); }
    finally { setSaving(false); }
  };
  const visible = posts.filter(p => (status === "all" || p.status === status) && (tag === "all" || p.sport === tag) && p.title.toLowerCase().includes(query.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(visible.length / 10));
  const currentPage = Math.min(page, pages);
  const pagePosts = visible.slice((currentPage - 1) * 10, currentPage * 10);
  const contentImages = useMemo(() => getBlogContentImages(draft?.content ?? ""), [draft?.content]);
  const thumbnailInBody = contentImages.some(image => image.url === draft?.thumbnail_url);
  const imageUrl = draft?.thumbnail_url && safeBlogImage(draft.thumbnail_url);
  const wasPublished = posts.some(p => p.id === draft?.id && p.published_at);
  if (!draft) return <div className={styles.management}>
    <AdminPageHeader eyebrow="EDITORIAL" title="블로그 관리" description="작성한 글을 확인하고 새로운 이야기를 시작하세요.">
      <div className={styles.headerButtons}><Link href="/blog" target="_blank">블로그 보기 ↗</Link><button onClick={() => select(blank())}>새 글 작성</button></div>
    </AdminPageHeader>
    {error ? <div role="alert" className={styles.error}>{error}</div> : null}
    <section className={styles.managementPanel} aria-label="블로그 글 목록">
      <div className={styles.filters}>
        <label>상태<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="all">전체 상태</option><option value="draft">초안</option><option value="published">발행</option></select></label>
        <label>태그<select value={tag} onChange={e => { setTag(e.target.value); setPage(1); }}><option value="all">전체 태그</option>{BLOG_SPORTS.map(sport => <option key={sport} value={sport}>{BLOG_LABELS[sport]}</option>)}</select></label>
        <label className={styles.titleSearch}>제목 검색<input placeholder="검색할 제목을 입력하세요" value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} /></label>
      </div>
      <div className={styles.listSummary}><span>전체 <strong>{visible.length}</strong>개</span><button onClick={() => void load()} disabled={loading}>새로고침</button></div>
      <div className={styles.postTable}>
        <div className={styles.tableHeading} aria-hidden="true"><span>제목</span><span>태그</span><span>상태</span><span>수정일</span></div>
        {loading ? <p className={styles.listEmpty}>불러오는 중…</p> : pagePosts.length ? pagePosts.map(post => <button className={styles.tableRow} key={post.id} onClick={() => select(post)}>
          <span className={styles.tableTitle}><strong>{post.title}</strong>{post.featured ? <small>히어로</small> : null}</span>
          <span><BlogSportChip sport={post.sport} /></span><span className={post.status === "published" ? styles.published : styles.draftBadge}>{post.status === "published" ? "발행" : "초안"}</span>
          <time dateTime={post.updated_at}>{blogDate(post.updated_at)}</time>
        </button>) : <p className={styles.listEmpty}>{posts.length ? "조건에 맞는 글이 없습니다." : "아직 작성한 글이 없습니다."}</p>}
      </div>
      {pages > 1 ? <nav className={styles.adminPagination} aria-label="관리자 글 목록 페이지"><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="이전 페이지">‹</button>{Array.from({length:pages}, (_, i) => i + 1).filter(number => number === 1 || number === pages || Math.abs(number-currentPage) <= 2).map((number, index, numbers) => <span key={number}>{index > 0 && number-numbers[index-1] > 1 ? <span>…</span> : null}<button aria-current={number === currentPage ? "page" : undefined} onClick={() => setPage(number)}>{number}</button></span>)}<button disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} aria-label="다음 페이지">›</button></nav> : null}
    </section>
  </div>;
  return <section className={styles.writingScreen} aria-label="블로그 글쓰기">
    <div className={styles.writingTop}>
      <button onClick={() => select(null)} disabled={saving || uploading} className={styles.backToList}>‹ 글 목록</button>
      <span className={styles.writingStatus}>{uploading ? "이미지 업로드 중…" : dirty ? "저장하지 않은 변경사항" : draft.id ? "저장됨" : "새 글"}</span>
      <div className={styles.writingActions}><button onClick={() => setPreview(current => !current)} disabled={saving || uploading} aria-pressed={preview}>{preview ? "작성으로 돌아가기" : "미리보기"}</button></div>
    </div>
    {error ? <div role="alert" className={styles.error}>{error}</div> : null}
    {notice ? <div role="status" className={styles.notice}>{notice}</div> : null}
    <fieldset disabled={saving || uploading} className={styles.fields}>
    {!preview ? <div className={styles.toolbar}><button type="button" onClick={() => insert("## ")}>소제목</button><button type="button" onClick={() => insert("**", "**")}><b>굵게</b></button><button type="button" onClick={() => insert("*", "*")}><i>기울임</i></button><button type="button" onClick={() => insert("- ")}>목록</button><button type="button" onClick={() => insert("> ")}>인용</button><button type="button" onClick={() => insert("[", "](https://)")}>링크</button><label className={styles.bodyUpload}>이미지<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }} /></label></div> : null}
    <div className={styles.writingCanvas}>
    {preview ? <div className={styles.preview}><div className={styles.previewLabel}>미리보기</div><BlogSportChip sport={draft.sport} /><h1>{draft.title || "제목을 입력해 주세요"}</h1><p>{draft.excerpt}</p>{imageUrl && !thumbnailInBody ? <Image src={imageUrl} alt={draft.thumbnail_alt || "썸네일 미리보기"} width={1200} height={720} unoptimized className={styles.previewCover} /> : null}<BlogBody content={draft.content || "이야기를 작성해 보세요."}/></div> : <>
      <select aria-label="글 태그" className={styles.categorySelect} value={draft.sport} onChange={e => change("sport", e.target.value as Draft["sport"])}>{BLOG_SPORTS.map(sport => <option key={sport} value={sport}>{BLOG_LABELS[sport]}</option>)}</select>
      <textarea aria-label="글 제목" className={styles.canvasTitle} placeholder="제목을 입력하세요" value={draft.title} maxLength={150} rows={2} onChange={e => change("title", e.target.value)} />
      <textarea aria-label="한 줄 소개" className={styles.canvasExcerpt} placeholder="이 글을 소개하는 짧은 문장을 적어주세요" value={draft.excerpt} maxLength={300} rows={2} onChange={e => change("excerpt", e.target.value)} />
      <div className={styles.canvasBody}><BlogContentEditor key={draft.id ?? "new"} ref={contentRef} value={draft.content} onChange={value => change("content", value)} /></div>
    </>}

    </div>
    </fieldset>
    <div className={styles.saveBar}><div>{draft.id && draft.status === "published" ? <Link target="_blank" href={blogPath(draft.slug)}>글 보기 ↗</Link> : null}<button className={styles.publishButton} disabled={saving || uploading} onClick={openSettings} aria-haspopup="dialog">저장</button></div></div>
    <dialog ref={publishDialog} className={styles.publishDialog} aria-labelledby="publish-dialog-heading" onCancel={event => { event.preventDefault(); closeSettings(); }}>
      <div className={styles.publishDialogHeader}><h2 id="publish-dialog-heading">발행 설정</h2><button type="button" onClick={closeSettings} disabled={saving || uploading} aria-label="발행 설정 닫기">×</button></div>
      <form onSubmit={event => { event.preventDefault(); void save(publishStatus); }}>
      <fieldset disabled={saving || uploading} className={styles.fields}>
      <div className={styles.publishDialogBody}><h3>{draft.title || "제목 없는 글"}</h3>
      <div className={styles.visibilityOptions}><span>공개 설정</span><label><input type="radio" name="publish-status" checked={publishStatus === "published"} onChange={() => setPublishStatus("published")} />공개</label><label><input type="radio" name="publish-status" checked={publishStatus === "draft"} onChange={() => setPublishStatus("draft")} />비공개 (초안)</label></div>
      <div className={styles.form}>
            <div className={styles.heroSetting}><label className={styles.checkbox}><input type="checkbox" checked={draft.featured} onChange={e => change("featured", e.target.checked)} />블로그 상단 히어로에 노출</label><p>체크 후 저장하면 발행된 글이 블로그 메인의 히어로에 표시됩니다. 여러 글을 선택하면 최신 발행순으로 좌우 이동하며 볼 수 있어요.</p></div>            <div className={styles.thumbnailField}>
              <div className={styles.fieldTitle}>대표 이미지 (썸네일)<span>본문 이미지에서 선택하거나 별도 이미지를 올려 주세요.</span></div>
              <div className={styles.thumbnailGallery} role="group" aria-label="본문 이미지에서 대표 이미지 선택">{contentImages.map((image, index) => <label key={image.url} className={`${styles.thumbnailOption} ${draft.thumbnail_url === image.url ? styles.thumbnailSelected : ""}`}>
                <input type="radio" name="blog-thumbnail" checked={draft.thumbnail_url === image.url} onChange={() => setDraft(current => current ? { ...current, thumbnail_url: image.url, thumbnail_alt: (image.alt || current.title).slice(0, 200) } : current)} />
                <Image src={image.url} alt={image.alt || `본문 이미지 ${index + 1}`} width={240} height={150} unoptimized />
                <span>{draft.thumbnail_url === image.url ? "✓ 대표 이미지" : `이미지 ${index + 1}`}</span>
              </label>)}<label className={styles.coverUpload}>＋ 이미지 추가<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { void upload(e.target.files?.[0], true); e.target.value = ""; }} /><span>JPG, PNG, WebP · 최대 5MB</span></label></div>
              {imageUrl && !thumbnailInBody ? <div className={styles.thumbnailPreview}><Image src={imageUrl} alt={draft.thumbnail_alt || "기존 대표 이미지"} width={800} height={480} unoptimized /><p className={styles.help}>현재 선택된 대표 이미지입니다.</p></div> : null}
              {draft.thumbnail_url ? <button type="button" className={styles.clearThumbnail} onClick={() => setDraft(current => current ? { ...current, thumbnail_url: null, thumbnail_alt: "" } : current)}>대표 이미지 선택 해제</button> : null}
              <label>대표 이미지 설명<input value={draft.thumbnail_alt} maxLength={200} onChange={e => change("thumbnail_alt", e.target.value)} placeholder="이미지 내용을 설명해 주세요." /></label>
            </div>

            <label>글 주소<span className={styles.slugInput}><span>/blog/</span><input value={draft.slug} disabled={wasPublished} maxLength={120} onChange={e => change("slug", e.target.value)} placeholder="tennis-court-booking-guide" /></span><small>영문 소문자·숫자·하이픈을 사용하세요. 발행한 주소는 유지됩니다.</small></label><details className={styles.seoSettings}><summary>검색 노출 설정</summary><label>검색 결과 제목<input value={draft.seo_title} maxLength={100} onChange={e => change("seo_title", e.target.value)} placeholder="비워두면 글 제목을 사용합니다" /></label><label>검색 결과 설명<textarea value={draft.seo_description} maxLength={200} rows={3} onChange={e => change("seo_description", e.target.value)} placeholder="비워두면 한 줄 소개를 사용합니다" /></label><div className={styles.seoPreview}><span>courtskorea.com › blog › {draft.slug || "글-주소"}</span><strong>{draft.seo_title || `${draft.title || "글 제목"} | Courts Korea`}</strong><p>{draft.seo_description || draft.excerpt || "글 소개가 검색 결과에 표시됩니다."}</p></div></details>
      </div></div>
      </fieldset>
      {error ? <p role="alert" className={styles.modalError}>{error}</p> : null}
      <div className={styles.publishDialogFooter}><button type="button" onClick={closeSettings} disabled={saving || uploading}>취소</button><button type="submit" className={styles.confirmPublish} disabled={saving || uploading}>{uploading ? "이미지 업로드 중…" : saving ? "저장 중…" : publishStatus === "published" ? "공개 저장" : "비공개 저장"}</button></div>
      </form>
    </dialog>
  </section>;
}
