"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import posthog from "posthog-js";
import { promotionAnalyticsAllowed, trackAppPromotion } from "@/lib/appPromotionAnalytics";
import { isAppWebView } from "@/lib/posthogClient";
import { getAndroidAppIntent, getFacilityPlayUrl } from "@/lib/appLaunch";
import { isReminderPhoneBrowser, reminderVariant, REMINDER_EXPERIMENT, type ReminderVariant } from "@/lib/reminderExperiment";

const Context = createContext<ReminderVariant | null>(null);
export const useReminderExperiment = () => useContext(Context);

function eligibleBrowser() {
  return promotionAnalyticsAllowed() && isReminderPhoneBrowser(navigator.userAgent, window.innerWidth,
    isAppWebView() || document.documentElement.dataset.courtsKoreaApp === "true"
    || new URLSearchParams(location.search).get("app") === "1");
}

export function ReminderExperiment({ eligible, children }: { eligible: boolean; children: ReactNode }) {
  const path = usePathname();
  const [assignment, setAssignment] = useState<{ path: string; variant: ReminderVariant } | null>(null);
  const exposed = useRef("");
  useEffect(() => {
    if (!eligible || !process.env.NEXT_PUBLIC_POSTHOG_KEY) return;
    let alive = true;
    const update = () => {
      const variant = eligibleBrowser() ? reminderVariant(posthog.getFeatureFlag(REMINDER_EXPERIMENT, { send_event: false })) : null;
      if (alive) setAssignment(variant ? { path, variant } : null);
    };
    const unsubscribe = posthog.onFeatureFlags(update);
    update();
    window.addEventListener("resize", update);
    // The native bridge can mark app mode after hydration. Never leave B visible there.
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-courts-korea-app"] });
    return () => { alive = false; unsubscribe(); observer.disconnect(); window.removeEventListener("resize", update); };
  }, [eligible, path]);
  const variant = eligible && assignment?.path === path ? assignment.variant : null;
  useEffect(() => {
    if (!variant || !eligibleBrowser()) return;
    const key = `${path}:${variant}`;
    if (exposed.current === key) return;
    exposed.current = key;
    // Emit the SDK's exposure only after this version has committed to the detail page.
    posthog.getFeatureFlag(REMINDER_EXPERIMENT);
  }, [path, variant]);
  return <Context.Provider value={variant}>{children}</Context.Provider>;
}

export function ReminderExperimentLink({ className, children, placement }: { className: string; children: ReactNode; placement: string }) {
  const path = usePathname();
  const variant = useReminderExperiment();
  return <a className={className} href={getFacilityPlayUrl(path)} onClick={(event) => {
    if (!variant || !eligibleBrowser()) return;
    const android = /Android/i.test(navigator.userAgent);
    void trackAppPromotion("app_promo_clicked", "detail_card", {
      action: android ? "app_open_attempt" : "store_open", placement, experiment: REMINDER_EXPERIMENT, variant,
    });
    event.preventDefault();
    const fallback = new URL("/app-download", location.origin);
    fallback.search = new URLSearchParams({ source: "detail_reminder", path, variant }).toString();
    // Android retains app-open-first behavior. Other phones go straight to the tracked store handoff.
    location.href = android ? getAndroidAppIntent(path, fallback.toString()) : fallback.toString();
  }}>{children}</a>;
}

/** Wrap existing booking links without changing their markup in control/app mode. */
export function ReminderBookingActions({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const variant = useReminderExperiment();
  if (!enabled || variant !== "test") return children;
  return <div data-reminder-experiment-actions="test" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", alignItems: "end", gap: 8 }}>
    <ReminderExperimentLink placement="bottom_button" className="flex flex-1 items-center justify-center rounded-lg border border-[#4ADE80] px-2 py-3 text-center text-xs font-semibold text-[#4ADE80]">예약 알림 신청</ReminderExperimentLink>
    <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
  </div>;
}
