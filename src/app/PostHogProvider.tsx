"use client";

import { webAnalyticsAllowed } from "@/lib/webAnalyticsEnvironment";
import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import posthog from "posthog-js";
import { PostHogProvider as PHProvider } from "posthog-js/react";
import { capturePostHogEvent, isAppWebView } from "@/lib/posthogClient";

import { SignupAttribution } from "./SignupAttribution";

import { supabase } from "@/lib/supabase";
import { createAnalyticsIdentitySync } from "@/lib/analyticsIdentity";
import { promotionAnalyticsAllowed, setGoogleAnalyticsUserId } from "@/lib/appPromotionAnalytics";

const syncAnalyticsIdentity = createAnalyticsIdentitySync({
  setGoogleUserId: setGoogleAnalyticsUserId,
  getPostHogUserId: () => process.env.NEXT_PUBLIC_POSTHOG_KEY ? posthog.get_property("$user_id") : null,
  identifyPostHog: (userId) => { if (process.env.NEXT_PUBLIC_POSTHOG_KEY) posthog.identify(userId); },
  resetPostHog: () => { if (process.env.NEXT_PUBLIC_POSTHOG_KEY) posthog.reset(); },
});

function AnalyticsIdentity() {
  useEffect(() => {
    if (!promotionAnalyticsAllowed()) return;
    initPostHog();
    // INITIAL_SESSION restores identity on reload. Auth events also cover other tabs.
    // Keep this callback synchronous: no Supabase API calls inside the auth lock.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!promotionAnalyticsAllowed()) return;
      const user = session?.user;
      syncAnalyticsIdentity(user && !user.is_anonymous ? user.id : null);
    });
    return () => subscription.unsubscribe();
  }, []);

  return null;
}

let posthogInitialized = false;

function initPostHog() {
  if (!webAnalyticsAllowed() || posthogInitialized || typeof window === "undefined" || isAppWebView()) return;

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;

  posthog.init(key, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    autocapture: true,
    capture_pageview: false,
    capture_pageleave: true,
    person_profiles: "identified_only",
  });

  posthogInitialized = true;
}

function PostHogPageView() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!webAnalyticsAllowed() || isAppWebView()) return;
    initPostHog();

    const search = searchParams.toString();
    const url = `${window.origin}${pathname}${search ? `?${search}` : ""}`;

    posthog.capture("$pageview", {
      $current_url: url,
    });
  }, [pathname, searchParams]);

  return null;
}

function getTrackedClickElement(target: EventTarget | null) {
  if (!(target instanceof Element)) return null;

  return target.closest(
    "[data-ph-event], [data-gtm='reserve_click'], [data-gtm^='calendar_register']"
  ) as HTMLElement | null;
}

function getDatasetProperties(element: HTMLElement) {
  const properties: Record<string, string> = {};

  Object.entries(element.dataset).forEach(([key, value]) => {
    if (!value || key === "phEvent") return;

    properties[key] = value;
  });

  if (element instanceof HTMLAnchorElement && element.href) {
    properties.href = element.href;
  }

  return properties;
}

function getPostHogEventName(element: HTMLElement) {
  if (element.dataset.phEvent) return element.dataset.phEvent;

  const gtmAction = element.dataset.gtm;
  if (gtmAction === "reserve_click") {
    return window.location.pathname.startsWith("/map")
      ? "map_booking_button_clicked"
      : "booking_button_clicked";
  }

  if (gtmAction?.startsWith("calendar_register")) {
    return "calendar_add_clicked";
  }

  return null;
}

export function PostHogProvider({ children }: { children: ReactNode }) {
  initPostHog();

  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    return <><SignupAttribution /><AnalyticsIdentity /><TrackedClicks />{children}</>;
  }

  return (
    <PHProvider client={posthog}>
      <SignupAttribution /><AnalyticsIdentity />
      <TrackedClicks />
      <Suspense fallback={null}>
        <PostHogPageView />
      </Suspense>
      {children}
    </PHProvider>
  );
}

function TrackedClicks() {
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      initPostHog();

      const element = getTrackedClickElement(event.target);
      if (!element) return;

      const eventName = getPostHogEventName(element);
      if (!eventName) return;

      capturePostHogEvent(eventName, getDatasetProperties(element));
    };

    document.addEventListener("click", handleClick, true);

    return () => {
      document.removeEventListener("click", handleClick, true);
    };
  }, []);

  return null;
}
