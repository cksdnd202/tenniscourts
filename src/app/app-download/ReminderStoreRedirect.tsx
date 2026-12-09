"use client";

import { useCallback, useEffect, useRef } from "react";
import { getFacilityPlayUrl } from "@/lib/appLaunch";
import { trackAppPromotion } from "@/lib/appPromotionAnalytics";
import { isReminderPhoneBrowser, REMINDER_EXPERIMENT, type ReminderVariant } from "@/lib/reminderExperiment";

/** Missing-app fallback, not an app-open attempt or an installation measurement. */
export function ReminderStoreRedirect({ path, variant }: { path: string; variant: ReminderVariant }) {
  const recorded = useRef<Promise<void> | null>(null);
  const target = getFacilityPlayUrl(path);
  const record = useCallback(() => recorded.current ??= isReminderPhoneBrowser(navigator.userAgent, window.innerWidth, false)
    ? trackAppPromotion("app_handoff_store_clicked", "detail_card", {
      action: "store_open", origin_path: path, facility_path: path,
      placement: variant === "test" ? "bottom_button" : "booking_banner",
      experiment: REMINDER_EXPERIMENT, variant,
    }) : Promise.resolve(), [path, variant]);
  useEffect(() => {
    let active = true;
    const pending = record();
    void pending.then(() => { if (active) location.replace(target); });
    return () => { active = false; };
  }, [record, target]);
  return <main style={{ maxWidth: 420, margin: "80px auto", padding: 24, textAlign: "center" }}>
    <h1>Google Play로 이동하고 있어요</h1>
    <a href={target} onClick={(event) => {
      event.preventDefault();
      void record().then(() => location.replace(target));
    }}>Google Play에서 다운로드</a>
  </main>;
}
