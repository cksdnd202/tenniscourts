import { NextRequest, NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/lib/adminAuth";
import { isLocalBlogEnabled } from "./local-store";
export async function authorizeBlogAdmin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (req.method !== "GET" && origin) {
    try {
      if (new URL(origin).host !== host) return NextResponse.json({ error: "허용되지 않은 요청입니다." }, { status: 403 });
    } catch { return NextResponse.json({ error: "허용되지 않은 요청입니다." }, { status: 403 }); }
  }
  const hostname = host ? new URL(`http://${host}`).hostname : "";
  const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname);
  // Only the opt-in development file store can bypass authentication.
  // Production always validates the admin's bearer token, even on loopback.
  return denyUnlessAdmin(req, { allowLocalhost: local && isLocalBlogEnabled() });
}
