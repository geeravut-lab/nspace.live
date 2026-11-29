import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { embeddingHash, listingEmbeddingText, pickSemantic, type EmbedListing } from "./embed-text";
import { loadAiState } from "./server";

export const EMBED_MODEL = "gemini-embedding-001";
export const EMBED_DIM = 768;
// ตัวจำลองของเทสต์ใช้ชื่อโมเดลต่างหาก → ไม่มีวันปนกับเวกเตอร์จริง และลบทิ้งได้เฉพาะของเทสต์
const modelName = () => (process.env.AI_TEST_MODE === "1" ? "test-fake" : EMBED_MODEL);
const base = () => (process.env.AI_TEST_MODE === "1" && process.env.AI_TEST_BASE ? process.env.AI_TEST_BASE : "https://generativelanguage.googleapis.com");

/** เวกเตอร์ของข้อความ (Gemini embedding, 768 มิติ, ปรับเป็นหน่วย) — ไม่มีกุญแจ Google/ผู้ให้บริการล่ม = null (ผู้เรียกต้องทำงานต่อได้โดยไม่มีมัน) */
export async function embedText(text: string, task: "doc" | "query"): Promise<number[] | null> {
  const key = (await loadAiState()).keys.google;
  const clean = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim().slice(0, 6000);
  if (!key || !clean) return null;
  try {
    const res = await fetch(`${base()}/v1beta/models/${EMBED_MODEL}:embedContent`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000),
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ content: { parts: [{ text: clean }] }, taskType: task === "doc" ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY", outputDimensionality: EMBED_DIM }),
    });
    if (!res.ok) { console.error("[embed] provider error:", res.status); return null; }
    const v = ((await res.json()) as { embedding?: { values?: number[] } }).embedding?.values;
    if (!Array.isArray(v) || v.length !== EMBED_DIM || v.some((x) => typeof x !== "number" || !Number.isFinite(x))) return null;
    const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    return v.map((x) => x / n);
  } catch (e) { console.error("[embed] failed:", (e as Error)?.message); return null; }
}
const lit = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(",")}]`;

/** ฝังเวกเตอร์ให้ประกาศที่ยังไม่มี/ล้าสมัย (เรียกใน tick): ถ้าข้อความไม่เปลี่ยนจริงไม่เรียกโมเดล แค่ต่ออายุแถว */
export async function runEmbedSync(limit = 8): Promise<number> {
  const admin = supabaseAdmin();
  if (!(await loadAiState()).keys.google) return 0;
  const { data: need, error } = await admin.rpc("listings_needing_embedding", { p_limit: limit });
  if (error || !need?.length) return 0;
  let n = 0;
  for (const row of need as { id: string }[]) {
    const { data: l } = await admin.from("listings").select("title_th, title_en, title_zh, description_th, description_en, description_zh, property_type, province, district, bedrooms, usable_area_sqm, amenities, listing_offers(offer_type, price_thb, active)").eq("id", row.id).maybeSingle();
    if (!l) continue;
    const text = listingEmbeddingText({ ...(l as unknown as EmbedListing), offers: ((l.listing_offers ?? []) as { offer_type: string; price_thb: number; active: boolean }[]).filter((o) => o.active) });
    const hash = embeddingHash(text);
    const { data: cur } = await admin.from("listing_embeddings").select("content_hash, model").eq("listing_id", row.id).maybeSingle();
    if (cur?.content_hash === hash && cur.model === modelName()) { await admin.from("listing_embeddings").update({ updated_at: new Date().toISOString() }).eq("listing_id", row.id); continue; }
    const v = await embedText(text, "doc");
    if (!v) continue;
    const up = await admin.from("listing_embeddings").upsert({ listing_id: row.id, model: modelName(), embedding: lit(v), content_hash: hash, updated_at: new Date().toISOString() }, { onConflict: "listing_id" }).select("listing_id");
    if (up.error || up.data?.length !== 1) { console.error("[embed] save failed:", up.error?.code); continue; }
    n++;
  }
  return n;
}

/** ค้นตามความหมาย: คืน id ที่ใกล้เคียงจริงเรียงตามคะแนน (ผู้เรียกต้องดึงการ์ดผ่าน RLS ของผู้ใช้ต่ออีกชั้น) */
export async function semanticMatches(query: string, limit = 5): Promise<{ id: string; score: number }[]> {
  const v = await embedText(query, "query");
  if (!v) return [];
  const { data, error } = await supabaseAdmin().rpc("match_listings", { p_query: lit(v), p_limit: 20 });
  if (error) { console.error("[embed] match failed:", error.code); return []; }
  return pickSemantic((data ?? []) as { id: string; score: number }[], { max: limit, min: process.env.AI_TEST_MODE === "1" ? 0.05 : 0.5 });
}
