"use client";

import Image from "next/image";
import { useEffect, useId } from "react";
import { getFacilityPlayUrl } from "@/lib/appLaunch";
import { trackAppPromotion } from "@/lib/appPromotionAnalytics";
import { REMINDER_EXPERIMENT } from "@/lib/reminderExperiment";
import styles from "./ReminderDownloadDialog.module.css";

export function ReminderDownloadDialog({ path, preview, onDismiss }: {
  path: string; preview: boolean; onDismiss: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const target = getFacilityPlayUrl(path);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);
  return <dialog role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}
    ref={node => { if (node && !node.open) node.showModal(); }} className={styles.dialog}
    onCancel={event => { event.preventDefault(); onDismiss(); }}
    onClick={event => { if (event.target === event.currentTarget) onDismiss(); }}>
    <div className={styles.content}>
      <button type="button" className={styles.close} aria-label="예약 알림 안내 닫기" onClick={onDismiss}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
      <h2 id={titleId}>예약 알림은<br />앱에서 신청할 수 있어요</h2>
      <p id={descriptionId} className={styles.description}>Courts Korea 앱에서 예약 알림을 신청하고<br />예약 오픈 알림을 원하는 시간에 받아보세요.</p>
      <div className={styles.media}>
        <Image unoptimized src="/images/app-launch/app-preview.png" alt="Courts Korea 앱의 코트 검색과 예약 오픈 정보 화면" width={922} height={1474} />
      </div>
      <a className={styles.download} href={target} onClick={async event => {
        if (preview) return; // Local preview can open Play, but must never send analytics.
        event.preventDefault();
        try {
          await trackAppPromotion("app_handoff_store_clicked", "detail_card", {
            facility_path: path, action: "store_open", placement: "reminder_popup_download", experiment: REMINDER_EXPERIMENT, variant: "test",
          });
        } finally { window.location.href = target; }
      }}>앱 다운로드</a>
      <button type="button" className={styles.continue} onClick={onDismiss}>웹에서 계속 보기</button>
    </div>
  </dialog>;
}
