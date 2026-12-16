"use client";

import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { isAppWebView } from "@/lib/posthogClient";
import { webAnalyticsAllowed } from "@/lib/webAnalyticsEnvironment";

/** DB attribution is independent of PostHog/Firebase availability. */
export function SignupAttribution() {
  useEffect(() => {
    if (!webAnalyticsAllowed() || isAppWebView()) return;
    const attempted = new Set<string>();
    let disposed = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session || session.user.is_anonymous || attempted.has(session.user.id)) return;
      const userId = session.user.id;
      attempted.add(userId);
      // Never await a Supabase request inside its auth-state callback lock.
      setTimeout(() => {
        if (disposed || isAppWebView()) return;
        void supabase.rpc("record_signup_attribution", { p_source: "web", p_platform: "web" })
          .then(
            ({ error }) => { if (error) attempted.delete(userId); },
            () => { attempted.delete(userId); },
          );
      }, 0);
    });
    return () => { disposed = true; subscription.unsubscribe(); };
  }, []);
  return null;
}
