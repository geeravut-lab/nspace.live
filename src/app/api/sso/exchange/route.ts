import { NextResponse } from "next/server";
import { audit } from "@/lib/audit/server";
import { exchangeTicket, signInAivora, SsoError } from "@/lib/sso/server";
import { validTicket } from "@/lib/sso/aivora";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const H = { "Cache-Control": "no-store" };

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: H });

/**
 * POST { ticket } → { access_token, refresh_token, needs_role }
 * - แลกตั๋วที่ server เท่านั้น (ห้ามแลกจากเบราว์เซอร์), ใช้ service role ที่นี่ที่เดียว, ไม่คืน secret ให้ client
 * - 401 = ตั๋วไม่ถูกต้อง · 403 = slug ไม่ตรง/ข้ามเว็บ · 502 = hub ติดต่อไม่ได้จริง (ไม่ map ทุก error เป็น 502)
 */
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "forbidden_origin" }, 403);

    const body = (await req.json().catch(() => null)) as { ticket?: unknown } | null;
    if (!validTicket(body?.ticket)) return json({ error: "invalid_ticket" }, 400);

    const user = await exchangeTicket(body!.ticket as string);
    const s = await signInAivora(user);

    const { data: profile } = await supabaseAdmin().from("profiles").select("roles").eq("id", s.userId).maybeSingle();
    await audit({
      by: s.userId,
      action: s.created ? "auth.sign_up" : "auth.sign_in",
      entity: "auth",
      entityId: s.userId,
      detail: { provider: "aivora" },
    });
    return json({ access_token: s.accessToken, refresh_token: s.refreshToken, needs_role: !profile?.roles?.length });
  } catch (e) {
    if (e instanceof SsoError) return json({ error: e.failure.code }, e.failure.status);
    console.error("[sso] exchange failed:", (e as { code?: string })?.code, (e as Error)?.message);
    return json({ error: "internal" }, 500);
  }
}
