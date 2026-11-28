import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/redirect";

/**
 * เริ่ม Google OAuth ฝั่ง server (ลิงก์ธรรมดา ไม่ต้องรอ JavaScript โหลดบนมือถือ)
 * cookie code-verifier ของ PKCE ถูกตั้งด้วย Set-Cookie จากหน้าเว็บเราเอง (first-party)
 * เชื่อถือได้กว่า document.cookie บน iOS Safari / PWA / เบราว์เซอร์ในแอป
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"));
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${url.origin}/auth/callback?next=${encodeURIComponent(next)}`, skipBrowserRedirect: true },
  });
  if (error || !data.url) {
    console.error("[auth] google start failed:", error?.code ?? error?.message);
    return NextResponse.redirect(new URL("/login?error=err_login_failed&reason=oauth_start", url.origin));
  }
  const res = NextResponse.redirect(data.url, { status: 303 });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
