"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { ReminderDownloadDialog } from "../detail/ReminderDownloadDialog";
import { promotionAnalyticsAllowed, trackAppPromotion } from "@/lib/appPromotionAnalytics";
import { isReminderPhoneBrowser, REMINDER_EXPERIMENT } from "@/lib/reminderExperiment";
import { isAppWebView } from "@/lib/posthogClient";

const subscribe = () => () => undefined;
const serverSnapshot = () => false;
function canShowPopup() {
  const app = isAppWebView() || document.documentElement.dataset.courtsKoreaApp === "true"
    || new URLSearchParams(location.search).get("app") === "1";
  return promotionAnalyticsAllowed() && isReminderPhoneBrowser(navigator.userAgent, window.innerWidth, app);
}

/** Android browser fallback runs only when the installed app cannot handle the intent. */
export function ReminderAppFallback({ path }: { path: string }) {
  const visible = useSyncExternalStore(subscribe, canShowPopup, serverSnapshot);
  const recorded = useRef(false);
  useEffect(() => {
    if (!canShowPopup()) {
      location.replace(path);
      return;
    }
    if (recorded.current) return;
    recorded.current = true;
    void trackAppPromotion("app_reminder_popup_viewed", "detail_card", {
      action: "reminder_popup_open", placement: "app_missing_fallback",
      facility_path: path, experiment: REMINDER_EXPERIMENT, variant: "test",
    });
  }, [path, visible]);
  return <main>
    <a href={path}>시설 상세페이지로 돌아가기</a>
    {visible ? <ReminderDownloadDialog path={path} preview={false} onDismiss={() => location.replace(path)} /> : null}
  </main>;
}
