"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import styles from "../blog.module.css";

type Toast = { id: number; message: string; success: boolean; closing: boolean };

export function ShareButton() {
  const [toast, setToast] = useState<Toast | null>(null);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragging = useRef<{ startY: number } | null>(null);
  const sequence = useRef(0);
  const dismiss = () => {
    dragging.current = null;
    setIsDragging(false);
    setToast(current => current ? { ...current, closing: true } : null);
  };

  const toastId = toast?.id;
  const closing = toast?.closing;
  useEffect(() => {
    if (toastId === undefined) return;
    const timer = setTimeout(() => {
      if (closing) { setToast(null); setDragY(0); }
      else setToast(current => current ? { ...current, closing: true } : null);
    }, closing ? 180 : 3000);
    return () => clearTimeout(timer);
  }, [toastId, closing]);

  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const distance = event.clientY - dragging.current.startY;
    dragging.current = null;
    setIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (distance < -32) dismiss();
    else setDragY(0);
  };

  return <>
    <button type="button" className={styles.shareButton} onClick={async () => {
      let success = true;
      try { await navigator.clipboard.writeText(window.location.href); }
      catch { success = false; }
      dragging.current = null;
      setIsDragging(false);
      setDragY(0);
      setToast({ id: ++sequence.current, message: success ? "링크가 복사됐어요" : "주소창의 링크를 복사해 주세요", success, closing: false });
    }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m10 13 4-4M8.5 15.5l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0M15.5 8.5l1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0"/></svg>
      공유하기
    </button>
    {toast ? createPortal(
      <div className={styles.toastPosition}>
        <div key={toast.id} className={`${styles.toastMotion} ${toast.closing ? styles.toastClosing : ""}`}>
          <div role="status" aria-live="polite" aria-atomic="true" className={styles.shareToast}
            style={{ transform: `translateY(${dragY}px)`, opacity: Math.max(.15, 1 + dragY / 150), transition: isDragging ? "none" : "transform 160ms ease, opacity 160ms ease" }}
            onPointerDown={event => {
              if (event.button !== 0 || toast.closing) return;
              dragging.current = { startY: event.clientY };
              setIsDragging(true);
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => { if (dragging.current) setDragY(Math.min(0, event.clientY - dragging.current.startY)); }}
            onPointerUp={release}
            onPointerCancel={() => { dragging.current = null; setIsDragging(false); setDragY(0); }}
          >
            <svg className={toast.success ? styles.toastSuccess : styles.toastInfo} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="currentColor"/>{toast.success ? <path d="m6.5 12 3.5 3.5L17.5 8" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/> : <path d="M12 7v6m0 3v1" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>}</svg>
            <span>{toast.message}</span>
          </div>
        </div>
      </div>, document.body
    ) : null}
  </>;
}
