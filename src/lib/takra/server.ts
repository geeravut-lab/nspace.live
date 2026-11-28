import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { decryptPii, encryptPii } from "@/lib/crypto/pii";
import { embedProblem, takraPayload, type SyncListing } from "./embed";

export type TakraConfig = { mode: "off" | "embed" | "api"; embedUrl: string | null; apiBase: string | null; hasKey: boolean; fallbackAssistant: boolean };
export async function loadTakra(): Promise<TakraConfig> {
  const { data } = await supabaseAdmin().from("takra_settings").select("mode, embed_url, api_base, api_key_enc, fallback_assistant").eq("id", 1).maybeSingle();
  const embedOk = data?.embed_url && !embedProblem(data.embed_url);
  return { mode: (data?.mode as TakraConfig["mode"]) ?? "off", embedUrl: embedOk ? data!.embed_url : null, apiBase: data?.api_base ?? null, hasKey: Boolean(data?.api_key_enc), fallbackAssistant: data?.fallback_assistant !== false };
}
export async function saveTakra(p: { mode: string; embedUrl: string | null; apiBase: string | null; apiKey?: string; clearKey?: boolean; fallbackAssistant: boolean }): Promise<void> {
  const patch: Record<string, unknown> = { mode: p.mode, embed_url: p.embedUrl, api_base: p.apiBase, fallback_assistant: p.fallbackAssistant };
  if (p.apiKey) patch.api_key_enc = encryptPii(p.apiKey, "takra_key"); else if (p.clearKey) patch.api_key_enc = null;
  const { data, error } = await supabaseAdmin().from("takra_settings").update(patch).eq("id", 1).select("id");
  if (error || data?.length !== 1) throw error ?? new Error("takra_save_failed");
}
async function loadKey(): Promise<string | null> {
  const { data } = await supabaseAdmin().from("takra_settings").select("api_key_enc").eq("id", 1).maybeSingle();
  try { return data?.api_key_enc ? decryptPii(data.api_key_enc, "takra_key") : null; } catch { return null; }
}

/** เข้าคิวซิงก์เมื่อประกาศเผยแพร่/แก้ไข/เปลี่ยนสถานะ (ไม่ throw) — ไม่ให้อวตารพูดราคาเก่า */
export async function enqueueTakraSync(listingId: string): Promise<void> {
  try {
    const cfg = await loadTakra();
    if (cfg.mode !== "api") return;
    await supabaseAdmin().from("takra_sync").upsert({ listing_id: listingId, status: "queued", attempts: 0, last_error: null }, { onConflict: "listing_id" });
  } catch (e) { console.error("[takra] enqueue failed:", (e as Error)?.message); }
}

/** ส่งคิวซิงก์ (เรียกใน tick): ลองใหม่สูงสุด 3 ครั้ง; ไม่มี key/ปลายทาง = ข้าม ⚠️ รูปแบบ payload รอยืนยันกับเอกสาร API ของ TAKRA */
export async function runTakraSync(siteUrl: string, limit = 15): Promise<number> {
  const cfg = await loadTakra();
  if (cfg.mode !== "api" || !cfg.apiBase) return 0;
  const key = await loadKey();
  if (!key || embedProblem(cfg.apiBase, [new URL(cfg.apiBase).hostname])) return 0;
  const admin = supabaseAdmin();
  const { data: due } = await admin.from("takra_sync").select("listing_id, attempts").eq("status", "queued").order("updated_at").limit(limit);
  let n = 0;
  for (const row of due ?? []) {
    const { data: l } = await admin.from("listings").select("id, slug, title_th, title_en, province, district, property_type, status, bedrooms, usable_area_sqm, listing_offers(offer_type, price_thb, price_unit, active)").eq("id", row.listing_id).maybeSingle();
    if (!l) { await admin.from("takra_sync").delete().eq("listing_id", row.listing_id); continue; }
    let status = 0, err = "";
    try {
      const res = await fetch(cfg.apiBase, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` }, body: JSON.stringify(takraPayload(l as unknown as SyncListing, siteUrl)) });
      status = res.status;
    } catch (e) { err = (e as Error)?.message?.slice(0, 80) ?? "network"; }
    if (status >= 200 && status < 300) { await admin.from("takra_sync").update({ status: "sent", last_error: null }).eq("listing_id", row.listing_id); n++; }
    else { const attempts = row.attempts + 1; await admin.from("takra_sync").update({ status: attempts >= 3 ? "failed" : "queued", attempts, last_error: (err || `http ${status}`).slice(0, 190) }).eq("listing_id", row.listing_id); }
  }
  return n;
}
