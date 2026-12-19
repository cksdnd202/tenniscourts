import type { Metadata } from "next";
import { getAppDestination } from "@/lib/appLaunch";
import { ReminderStoreRedirect } from "./ReminderStoreRedirect";
import { reminderVariant } from "@/lib/reminderExperiment";
import { ReminderAppFallback } from "./ReminderAppFallback";
import { QrStoreRedirect } from "./QrStoreRedirect";
export const metadata: Metadata = { title: "앱 다운로드 | Courts Korea", robots: { index: false, follow: false } };
export default async function Page({searchParams}: { searchParams: Promise<{source?: string; path?: string; variant?: string}> }) {
 const params = await searchParams;
 const variant = reminderVariant(params.variant);
 const path = getAppDestination(typeof params.path === "string" ? params.path : "/");
 if (params.source === "detail_reminder_popup" && path.startsWith("/courts/")) {
  return <ReminderAppFallback path={path} />;
 }
 if (params.source === "detail_reminder" && variant && path.startsWith("/courts/")) {
  return <ReminderStoreRedirect path={path} variant={variant} />;
 }
 const source = params.source === "launch_popup" || params.source === "header_qr" ? params.source : "unknown";
 return <QrStoreRedirect source={source} path={getAppDestination(typeof params.path === "string" ? params.path : "/")} />;
}
