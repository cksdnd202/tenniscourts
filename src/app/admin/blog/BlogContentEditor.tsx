"use client";

import Image from "next/image";
import { forwardRef, useImperativeHandle, useMemo, useRef, useState, type PointerEvent } from "react";
import { blogImageMarkdown, getBlogEditorBlocks } from "@/lib/blog/images";
import styles from "./editor.module.css";

export type BlogContentEditorHandle = {
  insert: (before: string, after?: string) => void;
  insertImage: (url: string) => void;
};

export const BlogContentEditor = forwardRef<BlogContentEditorHandle, {
  value: string;
  onChange: (value: string) => void;
}> (function BlogContentEditor({ value, onChange }, ref) {
  const blocks = useMemo(() => getBlogEditorBlocks(value), [value]);
  const selection = useRef({ start: value.length, end: value.length });
  const fields = useRef(new Map<number, HTMLTextAreaElement>());
  const replace = (start: number, end: number, replacement: string) => {
    onChange(value.slice(0, start) + replacement + value.slice(end));
  };
  useImperativeHandle(ref, () => ({
    insert(before, after = "") {
      const start = Math.min(selection.current.start, value.length);
      const end = Math.min(selection.current.end, value.length);
      replace(start, end, before + value.slice(start, end) + after);
      selection.current = { start: start + before.length, end: end + before.length };
      requestAnimationFrame(() => {
        const field = document.getElementById("blog-content")?.querySelector<HTMLTextAreaElement>(`textarea[data-block-start="${[...fields.current.keys()].filter(offset => offset <= start).pop() ?? 0}"]`);
        if (!field) return;
        const offset = Number(field.dataset.blockStart);
        field.focus();
        field.setSelectionRange(start - offset + before.length, end - offset + before.length);
      });
    },
    insertImage(url) {
      const start = Math.min(selection.current.start, value.length);
      const end = Math.min(selection.current.end, value.length);
      const image = "\n\n" + blogImageMarkdown(url, "") + "\n\n";
      replace(start, end, image);
      selection.current = { start: start + image.length, end: start + image.length };
    },
  }));
  let imageIndex = 0;
  return <div id="blog-content" className={styles.visualEditor} role="group" aria-label="본문 편집기">
    {blocks.map((block, index) => {
      if (block.type === "text") return <textarea
        key={index}
        ref={element => {
          if (element) {
            fields.current.set(block.start, element);
            element.style.height = "auto";
            element.style.height = `${Math.max(70, element.scrollHeight)}px`;
          } else fields.current.delete(block.start);
        }}
        data-block-start={block.start}
        aria-label={index === 0 ? "본문 텍스트" : "이미지 다음 본문 텍스트"}
        value={block.text}
        rows={2}
        placeholder={index === 0 ? "이야기를 작성하세요. 원하는 위치에 커서를 두고 이미지를 넣을 수 있어요." : "이미지 아래에 글을 이어서 작성하세요."}
        onSelect={event => { selection.current = { start: block.start + event.currentTarget.selectionStart, end: block.start + event.currentTarget.selectionEnd }; }}
        onChange={event => replace(block.start, block.end, event.target.value)}
      />;
      imageIndex++;
      return <EditorImage key={index} url={block.url} alt={block.alt} width={block.width} caption={block.caption} number={imageIndex}
        onDelete={() => replace(block.start, block.end, "")}
        onChange={(alt, width, caption) => replace(block.start, block.end, blogImageMarkdown(block.url, alt, width, block.title, caption))}
      />;

    })}
  </div>;
});


function EditorImage({ url, alt, width, caption, number, onDelete, onChange }: {
  url: string; alt: string; width: number; caption: string; number: number;
  onDelete: () => void; onChange: (alt: string, width: number, caption: string) => void;
}) {
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const container = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; width: number; containerWidth: number; side: number; last: number } | null>(null);
  const begin = (event: PointerEvent<HTMLButtonElement>, side: number) => {
    event.preventDefault();
    const containerWidth = container.current?.getBoundingClientRect().width;
    if (!containerWidth) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width, containerWidth, side, last: width };
    setDragWidth(width);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current) return;
    const next = Math.round(Math.max(20, Math.min(100, current.width + (event.clientX - current.x) * current.side * 200 / current.containerWidth)));
    current.last = next;
    setDragWidth(next);
  };
  const end = () => {
    if (!drag.current) return;
    const next = drag.current.last;
    drag.current = null;
    setDragWidth(null);
    onChange(alt, next, caption);
  };
  return <figure ref={container} className={styles.inlineImage}>
    <div className={styles.resizableImage} style={{ width: `${dragWidth ?? width}%` }} tabIndex={0} role="group" aria-label={`본문 이미지 ${number}`} onClick={event => { if (event.target === event.currentTarget || (event.target as HTMLElement).tagName === "IMG") event.currentTarget.focus(); }}>
      <Image src={url} alt={alt} width={1200} height={800} unoptimized draggable={false} />
      <button type="button" className={styles.deleteImage} onClick={onDelete} aria-label={`본문 이미지 ${number} 삭제`} title="이미지 삭제">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/></svg>
      </button>
      {([-1, 1] as const).map(side => <button key={side} type="button" role="slider"
        className={`${styles.resizeHandle} ${side < 0 ? styles.resizeLeft : styles.resizeRight}`}
        aria-label={`이미지 ${number} ${side < 0 ? "왼쪽" : "오른쪽"} 크기 조절`}
        aria-valuemin={20} aria-valuemax={100} aria-valuenow={dragWidth ?? width} aria-valuetext={`본문 너비의 ${dragWidth ?? width}%`}
        onPointerDown={event => begin(event, side)} onPointerMove={move} onPointerUp={end}
        onPointerCancel={() => { drag.current = null; setDragWidth(null); }}
        onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? 20 : event.key === "End" ? 100 : Math.max(20, Math.min(100, width + (event.key === "ArrowRight" ? 2 : -2) * side));
          onChange(alt, next, caption);
        }}
      ><span /></button>)}
    </div>
    <figcaption><input aria-label={`이미지 ${number} 캡션`} value={caption} maxLength={300} placeholder="이미지 설명(캡션)을 입력하세요" onChange={event => onChange(alt, width, event.target.value)} /></figcaption>
    <details className={styles.imageAltSettings}><summary>대체 텍스트 (alt)</summary><input aria-label={`이미지 ${number} 대체 텍스트`} value={alt} maxLength={200} placeholder="검색엔진과 스크린리더에 전달할 이미지 내용" onChange={event => onChange(event.target.value, width, caption)} /></details>
  </figure>;
}
