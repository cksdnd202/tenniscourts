"use client";
import { useEffect } from "react";
export function BlogViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    let sent = false;
    let timer: ReturnType<typeof setTimeout>;
    const track = () => {
      clearTimeout(timer);
      if (sent || document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        sent = true;
        void fetch("/api/blog/views", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug }), keepalive: true }).catch(() => undefined);
      }, 1000);
    };
    track();
    document.addEventListener("visibilitychange", track);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", track); };
  }, [slug]);
  return null;
}
