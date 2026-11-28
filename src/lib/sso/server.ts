import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  AIVORA_DEFAULT_HUB,
  AIVORA_DEFAULT_SLUG,
  parseExchangePayload,
  syntheticEmail,
  type AivoraUser,
  type ExchangeFailure,
} from "./aivora";

export function aivoraConfig() {
  const hub = (process.env.AIVORA_HUB_BASE || AIVORA_DEFAULT_HUB).replace(/\/+$/, "");
  const slug = process.env.AIVORA_APP_SLUG || AIVORA_DEFAULT_SLUG;
  return { hub, slug };
}

export class SsoError extends Error {
  constructor(public failure: ExchangeFailure) {
    super(failure.code);
  }
}

/** ขั้นที่ 2.1–2.4: แลกตั๋วกับ hub (ฝั่ง server เท่านั้น) แล้วตรวจ payload + app_slug */
export async function exchangeTicket(ticket: string): Promise<AivoraUser> {
  const { hub, slug } = aivoraConfig();
  let res: Response;
  try {
    res = await fetch(`${hub}/api/public/sso/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ticket }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch (e) {
    console.error("[sso] hub unreachable:", (e as Error)?.name, (e as Error)?.message);
    throw new SsoError({ status: 502, code: "hub_unreachable" });
  }
  if (res.status >= 500) {
    console.error("[sso] hub error status:", res.status);
    throw new SsoError({ status: 502, code: "hub_error" });
  }
  if (!res.ok) {
    console.error("[sso] hub rejected ticket, status:", res.status);
    throw new SsoError({ status: 401, code: "invalid_ticket" });
  }
  const parsed = parseExchangePayload(await res.json().catch(() => null));
  if (!parsed) {
    console.error("[sso] hub payload shape rejected");
    throw new SsoError({ status: 502, code: "bad_payload" });
  }
  if (parsed.appSlug !== slug) {
    console.error("[sso] app_slug mismatch:", parsed.appSlug, "expected", slug);
    throw new SsoError({ status: 403, code: "app_mismatch" });
  }
  return parsed.user;
}

/**
 * ขั้นที่ 2.5–2.9 + ขั้นที่ 3: หา/สร้างผู้ใช้ด้วย aivora_user_id (ห้ามด้วยอีเมล) แล้วออก session
 * - ผู้ใช้ใหม่: สร้างด้วยอีเมลสังเคราะห์ + app_metadata.aivora_user_id + แถว aivora_links
 * - ผู้ใช้เดิม: เติมเฉพาะช่องโปรไฟล์ที่ว่าง ไม่เขียนทับสิ่งที่ผู้ใช้แก้เอง
 * - role ไม่ได้มาจาก hub — เริ่มว่างเสมอแล้วให้ผู้ใช้เลือกที่หน้า /welcome
 */
export async function signInAivora(user: AivoraUser): Promise<{ accessToken: string; refreshToken: string; userId: string; created: boolean }> {
  const admin = supabaseAdmin();
  let created = false;

  const findLink = async () => {
    const { data, error } = await admin.from("aivora_links").select("user_id").eq("aivora_user_id", user.id).maybeSingle();
    if (error) throw error;
    return data?.user_id as string | undefined;
  };

  let userId = await findLink();
  if (!userId) {
    const { data, error } = await admin.auth.admin.createUser({
      email: syntheticEmail(user.id),
      email_confirm: true,
      app_metadata: { aivora_user_id: user.id, sso_provider: "aivora" },
      user_metadata: { display_name: user.displayName, avatar_url: user.avatarUrl, hub_email: user.email },
    });
    if (error || !data.user) throw error ?? new Error("create_user_failed");
    const ins = await admin.from("aivora_links").insert({ aivora_user_id: user.id, user_id: data.user.id }).select("user_id");
    if (ins.error || ins.data?.length !== 1) {
      // แข่งกับคำขออีกตัวที่สร้างไปก่อน → ลบของเราทิ้ง แล้วใช้ของที่มีอยู่
      await admin.auth.admin.deleteUser(data.user.id);
      userId = await findLink();
      if (!userId) throw ins.error ?? new Error("link_failed");
    } else {
      userId = data.user.id;
      created = true;
    }
  } else if (user.displayName || user.avatarUrl) {
    const { data: p } = await admin.from("profiles").select("display_name, avatar_url").eq("id", userId).maybeSingle();
    const patch: Record<string, string> = {};
    if (p && !p.display_name && user.displayName) patch.display_name = user.displayName;
    if (p && !p.avatar_url && user.avatarUrl) patch.avatar_url = user.avatarUrl;
    if (Object.keys(patch).length) await admin.from("profiles").update(patch).eq("id", userId).select("id");
  }

  const { data: u, error: ue } = await admin.auth.admin.getUserById(userId);
  if (ue || !u.user?.email) throw ue ?? new Error("user_missing");

  // ออก session: magiclink (ไม่ส่งอีเมล) → แลก token_hash เป็น session
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
  const hashed = link.data?.properties?.hashed_token;
  if (link.error || !hashed) throw link.error ?? new Error("generate_link_failed");
  // สำคัญ: แลก token_hash ด้วย client "ใช้ครั้งเดียว" แยกต่างหาก — ห้ามใช้ supabaseAdmin() ที่เป็น singleton
  // เพราะ verifyOtp จะเก็บ session ของผู้ใช้ไว้ในหน่วยความจำของ client แล้วคำขอถัดไปทั้งหมดจะวิ่งเป็นบทบาท "authenticated"
  // แทน service_role (ทั้งแอปจะเขียน audit/settings ไม่ได้จนกว่าจะรีสตาร์ท server)
  const ephemeral = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const verified = await ephemeral.auth.verifyOtp({ type: "magiclink", token_hash: hashed });
  const s = verified.data?.session;
  if (verified.error || !s) throw verified.error ?? new Error("verify_otp_failed");
  return { accessToken: s.access_token, refreshToken: s.refresh_token, userId, created };
}
