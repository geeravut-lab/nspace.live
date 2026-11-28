import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { ensureOwnerAdmin } from "@/lib/auth/server";
import { audit } from "@/lib/audit/server";

/** OAuth (Google) code exchange → session cookie → กลับหน้าที่ตั้งใจไป (path ภายในเท่านั้น) */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const nextRaw = url.searchParams.get("next") ?? "/";
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";
  if (code) {
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await ensureOwnerAdmin(data.user);
      await audit({ by: data.user.id, action: "auth.sign_in", entity: "auth", entityId: data.user.id, detail: { provider: "google" } });
      return NextResponse.redirect(new URL(next, url.origin));
    }
    console.error("[auth] code exchange failed:", error?.code ?? error?.message);
  }
  return NextResponse.redirect(new URL("/login?error=err_login_failed", url.origin));
}
