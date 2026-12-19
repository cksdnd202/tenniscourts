"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import posthog from "posthog-js";
import { promotionAnalyticsAllowed, trackAppPromotion } from "@/lib/appPromotionAnalytics";
import { isAppWebView } from "@/lib/posthogClient";
import { getAndroidAppIntent, getFacilityPlayUrl } from "@/lib/appLaunch";
import { isLocalReminderPreview, isReminderPhoneBrowser, reminderVariant, REMINDER_EXPERIMENT, type ReminderVariant } from "@/lib/reminderExperiment";

import { ReminderDownloadDialog } from "./ReminderDownloadDialog";

const Context = createContext<ReminderVariant | null>(null);
export const useReminderExperiment = () => useContext(Context);

function appMode() {
  return isAppWebView() || document.documentElement.dataset.courtsKoreaApp === "true"
    || new URLSearchParams(location.search).get("app") === "1";
}

function localPreview() {
  return isLocalReminderPreview(process.env.NODE_ENV, location.hostname, appMode());
}

function eligibleBrowser() {
  return promotionAnalyticsAllowed() && isReminderPhoneBrowser(navigator.userAgent, window.innerWidth, appMode());
}

export function ReminderExperiment({ eligible, children }: { eligible: boolean; children: ReactNode }) {
  const path = usePathname();
  const [assignment, setAssignment] = useState<{ path: string; variant: ReminderVariant | null; preview: boolean; search: string } | null>(null);
  const exposed = useRef("");
  useEffect(() => {
    if (!eligible) return;
    let alive = true;
    const update = () => {
      const preview = localPreview();
      const variant = preview
        ? (window.innerWidth < 1032 ? reminderVariant(new URLSearchParams(location.search).get("reminderPreview")) : null)
        : process.env.NEXT_PUBLIC_POSTHOG_KEY && eligibleBrowser()
          ? reminderVariant(posthog.getFeatureFlag(REMINDER_EXPERIMENT, { send_event: false })) : null;
      if (alive) setAssignment({ path, variant, preview, search: location.search });
    };
    const unsubscribe = !localPreview() && process.env.NEXT_PUBLIC_POSTHOG_KEY
      ? posthog.onFeatureFlags(update) : () => undefined;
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
  const showPreview = eligible && assignment?.path === path && assignment.preview;
  const previewHref = (value: string) => {
    const params = new URLSearchParams(assignment?.search ?? "");
    if (value) params.set("reminderPreview", value);
    else params.delete("reminderPreview");
    return `${path}${params.size ? `?${params}` : ""}`;
  };
  return <Context.Provider value={variant}>
    {showPreview ? <nav aria-label="상세페이지 A/B 미리보기" style={{ position: "fixed", inset: "0 0 auto", zIndex: 9999, minHeight: 73, padding: "8px 12px", background: "#191919", color: "white", borderBottom: "1px solid #555", fontSize: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <strong style={{ marginRight: "auto" }}>로컬 A/B 미리보기</strong>
        {([["control", "A · 기존 배너"], ["test", "B · 하단 버튼"], ["", "해제"]] as const).map(([value, label]) =>
          <a key={value} href={previewHref(value)} aria-current={variant === value ? "page" : undefined}
            style={{ padding: "6px 8px", borderRadius: 6, color: "white", background: variant === value ? "#237746" : "#333" }}>{label}</a>)}
      </div>
      <p style={{ margin: "5px 0 0", color: "#ccc" }}>{variant ? "로컬 미리보기 · 측정 없음 · 앱 다운로드는 Play로 이동합니다." : "A/B를 선택하고 창 너비를 1032px 미만으로 맞춰 주세요."}</p>
    </nav> : null}
    {children}
  </Context.Provider>;
}

export function ReminderExperimentLink({ className, children, placement }: { className: string; children: ReactNode; placement: string }) {
  const path = usePathname();
  const variant = useReminderExperiment();
  return <a className={className} href={getFacilityPlayUrl(path)} onClick={(event) => {
    if (localPreview()) { event.preventDefault(); return; }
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

function ReminderPopupButton() {
  const path = usePathname();
  const [popup, setPopup] = useState<{ preview: boolean } | null>(null);
  return <>
    <button type="button" data-reminder-popup-trigger="true"
      className="flex w-full items-center justify-center rounded-lg bg-white px-2 py-3 text-center text-xs font-semibold text-black"
      style={{ border: 0, backgroundColor: "#fff", color: "#000" }}
      onClick={() => {
        const preview = localPreview();
        if (!preview && !eligibleBrowser()) return;
        if (!preview) void trackAppPromotion("app_promo_clicked", "detail_card", {
          action: /Android/i.test(navigator.userAgent) ? "app_open_attempt" : "reminder_popup_open", placement: "bottom_button", experiment: REMINDER_EXPERIMENT, variant: "test",
        });
        if (!preview && /Android/i.test(navigator.userAgent)) {
          const fallback = new URL("/app-download", location.origin);
          fallback.search = new URLSearchParams({ source: "detail_reminder_popup", path }).toString();
          window.location.href = getAndroidAppIntent(path, fallback.toString());
          return;
        }
        setPopup({ preview });
      }}>예약 알림 신청</button>
    {popup ? <ReminderDownloadDialog path={path} preview={popup.preview} onDismiss={() => setPopup(null)} /> : null}
  </>;
}

/** Wrap existing booking links without changing their markup in control/app mode. */
export function ReminderBookingActions({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const variant = useReminderExperiment();
  if (!enabled || variant !== "test") return children;
  return <div data-reminder-experiment-actions="test" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", alignItems: "end", gap: 8 }}>
    <ReminderPopupButton />
    <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
  </div>;
}
