import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { ensureOwnerAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";
import { oauthReason, safeNext } from "@/lib/auth/redirect";

/** OAuth (Google) code exchange → session cookie → กลับหน้าที่ตั้งใจไป (path ภายในเท่านั้น) */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  const providerError = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (providerError) {
    console.error("[auth] provider returned error:", providerError);
    return NextResponse.redirect(new URL(`/login?error=err_login_failed&reason=${encodeURIComponent(oauthReason({ code: providerError }))}`, url.origin));
  }
  if (code) {
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await ensureOwnerAdmin(data.user);
      await audit({ by: data.user.id, action: "auth.sign_in", entity: "auth", entityId: data.user.id, detail: { provider: "google" } });
      return NextResponse.redirect(new URL(next, url.origin));
    }
    const reason = oauthReason(error);
    console.error("[auth] code exchange failed:", error?.code ?? error?.message, "->", reason);
    return NextResponse.redirect(new URL(`/login?error=${reason === "no_verifier" ? "err_login_browser" : "err_login_failed"}&reason=${reason}`, url.origin));
  }
  return NextResponse.redirect(new URL("/login?error=err_login_failed&reason=no_code", url.origin));
}
