import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { featureEnabled } from "@/lib/flags/server";
import { getListingBySlug } from "@/lib/listings/detail";
import { searchListings, parseSearchParams } from "@/lib/listings/search";
import { matchReport } from "@/lib/fengshui/match";
import { badgesForListing } from "@/lib/trust/server";
import { livingScore } from "@/lib/living/score";
import { scamFlag } from "@/lib/chat/scam";
import { getCardsByIds, mediaUrl } from "@/lib/listings/server";
import { semanticMatches } from "./embed";
import { AiError, type TaskKind } from "./types";
import { asData, cleanUserText, guardrailViolationIndex, violatesRealEstateGuardrails } from "./guard";
import { SCHEMAS } from "./prompts";
import { cachedAi, consumeAiQuota, hashKey, runAi, systemFor } from "./server";
import { codeFindings } from "./code-findings";
import { filtersToQuery, mergeFilters, ruleFilters, ruleHasAny, floorplanSuggestions, mapSuggestions, validateFilters, validateFloorplan, validatePlan, validateScreening, type Filters, type Plan, type Screening } from "./validate";

type Lang = "th" | "en";
const schema = (k: keyof typeof SCHEMAS) => SCHEMAS[k] as unknown as Record<string, unknown>;

/** ด่านเดียวก่อนเรียก AI ทุกครั้ง: สวิตช์ฟีเจอร์ + โควตาต่อผู้ใช้ต่อวัน */
export async function aiGate(userId: string): Promise<void> {
  if (!(await featureEnabled("ai_chat"))) throw new Error("err_feature_off");
  if (!(await consumeAiQuota(userId))) throw new Error("err_ai_quota");
}
/** แปลงข้อผิดพลาดของ AI เป็นรหัสที่ผู้ใช้เข้าใจ */
export function aiErrorCode(e: unknown): string {
  if (e instanceof AiError) return e.code === "not_configured" ? "err_ai_unavailable" : e.code === "unsafe" ? "err_ai_unsafe" : "err_ai_failed";
  const m = (e as Error)?.message;
  return m?.startsWith("err_") ? m : "err_ai_failed";
}

// ───────────────────────── ข้อเท็จจริงของทรัพย์ (ที่ส่งให้โมเดล) ─────────────────────────
export type Facts = Record<string, unknown>;
export async function listingFacts(slug: string, lang: Lang, viewerId: string | null): Promise<{ facts: Facts; title: string; slug: string; analysisOn: boolean } | null> {
  const d = await getListingBySlug(slug);
  if (!d || !["published", "reserved"].includes(d.listing.status) || d.listing.deleted_at) return null;
  const l = d.listing;
  const [badges, report] = await Promise.all([badgesForListing(l), matchReport(l.id, viewerId)]);
  const title = ((lang === "th" ? l.title_th || l.title_en : l.title_en || l.title_th) ?? l.slug).slice(0, 140);
  const living = livingScore({ surroundings: null, floodRisk: l.flood_risk as never, noise: l.noise_level as never, condition: l.building_condition as never });
  return {
    title, slug: l.slug, analysisOn: l.show_ai_analysis !== false,
    facts: {
      title, province: l.province, district: l.district, type: l.property_type, source: l.source_type, status: l.status,
      offers: d.offers.map((o) => ({ type: o.offer_type, price_thb: o.price_thb, unit: o.price_unit })),
      usable_sqm: l.usable_area_sqm, land_sqw: l.land_area_sqw, bedrooms: l.bedrooms, bathrooms: l.bathrooms, year_built: l.year_built, facing_deg: l.facing_deg,
      verification: { identity: badges.identity, agent: badges.agent, title_deed_checked: Boolean(badges.title), listing_confirmed_90d: badges.fresh },
      practical_living: living.known ? { score: living.score, factors: living.factors } : null,
      feng_shui: report?.hasData ? { score: report.result.score, grade: report.result.grade, aspects: report.result.aspects, personal: report.personal, confidence: report.result.confidence, warnings: report.result.warnings.slice(0, 3).map((w) => w.en) } : null,
    },
  };
}

// ───────────────────────── ผู้ช่วย ─────────────────────────
export type AssistantResult = { text: string; refs: { slug: string; title: string }[]; tool: string };
export async function assistantReply(i: { userId: string; lang: Lang; message: string; history: { role: "user" | "assistant"; text: string }[] }): Promise<AssistantResult> {
  const msg = cleanUserText(i.message, 600);
  if (!msg) throw new Error("err_message_invalid");
  const hist = i.history.slice(-6).map((h) => ({ role: h.role, text: cleanUserText(h.text, 500) })).filter((h) => h.text);
  // AI ใช้ไม่ได้ (เครดิตหมด/ล่ม/ไม่มี key) แต่ข้อความมีเงื่อนไขค้นหาที่กฎจับได้ → ยังค้นจากฐานข้อมูลและตอบเป็นรายการ ไม่ปล่อยให้ผู้ใช้เจอข้อผิดพลาดเปล่า ๆ
  let aiDown = false;
  let plan: Plan;
  try {
    const planRes = await runAi("assistant_plan", { system: await systemFor("assistant_plan", i.lang), history: hist, prompt: asData("user_message", msg), jsonSchema: schema("assistant_plan"), maxTokens: 300 });
    plan = validatePlan(planRes.json);
  } catch (e) {
    const r = ruleFilters(msg);
    if (!ruleHasAny(r)) throw e;
    console.error("[ai] assistant plan fell back to rules:", (e as { code?: string })?.code ?? (e as Error)?.message);
    aiDown = true;
    plan = { tool: "search", filters: mergeFilters(null, r, msg) };
  }
  let tool: unknown = { note: "no tool used" };
  const refs: { slug: string; title: string }[] = [];
  let fallbackList: string | null = null;
  if (plan.tool === "search" && plan.filters) {
    const merged = mergeFilters(plan.filters, ruleFilters(msg), msg);   // โมเดลใส่ 0/เดาซื้อเช่าบ่อย → กฎจากข้อความผู้ใช้ชนะ
    const structured = Boolean(merged.type || merged.province || merged.mode || merged.min || merged.max || merged.beds || merged.q);
    let items: Awaited<ReturnType<typeof searchListings>>["items"] = [];
    let relaxed: string[] = [];
    let semantic = 0;
    // ค้นตามความหมาย (embedding): คำถามเชิงบรรยาย ("เงียบ ติดคลอง เหมาะปลูกผัก") ไม่มีเงื่อนไขโครงสร้าง → ใช้ความหมายก่อน; ถ้าค้นแบบตัวกรองได้น้อย (<3) → เติมรายการใกล้เคียงตามความหมาย (ผ่าน RLS ของผู้ใช้)
    if (!structured) { items = await semanticItems(msg, i.lang, merged, new Set()); semantic = items.length; }
    if (structured || items.length === 0) { const found = await searchWithRelax(merged, i.lang, i.userId); items = found.items; relaxed = found.relaxed; }
    if (structured && items.length < 3) { const extra = await semanticItems(msg, i.lang, merged, new Set(items.map((x) => x.id))); semantic = extra.length; items = [...items, ...extra]; }
    tool = { search: items.slice(0, 5).map((c) => ({ slug: c.slug, title: c.title, province: c.province, type: c.property_type, bedrooms: c.bedrooms, usable_sqm: c.usable_area_sqm, offers: c.offers.map((o) => ({ type: o.offer_type, price_thb: o.price_thb })), match: c.match?.score ?? null })), exact_match: relaxed.length === 0, relaxed_conditions: relaxed, semantic_matches_added: semantic };
    for (const c of items.slice(0, 5)) refs.push({ slug: c.slug, title: c.title });
    if (items.length) fallbackList = (i.lang === "th" ? (relaxed.length ? "ไม่พบทรัพย์ที่ตรงทุกเงื่อนไข แต่พบรายการใกล้เคียง:\n" : "พบทรัพย์ที่ตรงกับคำขอ:\n") : (relaxed.length ? "No exact match, but these are close:\n" : "Matching properties:\n")) + items.slice(0, 5).map((c) => `• ${c.title}`).join("\n");
  } else if ((plan.tool === "details" || plan.tool === "explain_match") && plan.slug) {
    const f = await listingFacts(plan.slug, i.lang, i.userId);
    tool = f ? { [plan.tool]: f.facts } : { error: "listing not found" };
    if (f) refs.push({ slug: f.slug, title: f.title });
  } else if (plan.tool === "compare" && plan.slugs) {
    const all = (await Promise.all(plan.slugs.map((s) => listingFacts(s, i.lang, i.userId)))).filter(Boolean) as NonNullable<Awaited<ReturnType<typeof listingFacts>>>[];
    tool = { compare: all.map((a) => a.facts) };
    for (const a of all) refs.push({ slug: a.slug, title: a.title });
  }
  let text = "";
  let answerMeta = "";
  if (!aiDown) {
    try {
      const ans = await runAi("assistant_answer", { system: await systemFor("assistant_answer", i.lang), history: hist, prompt: `${asData("user_message", msg)}\n${asData("tool_result", JSON.stringify(tool).slice(0, 6000))}`, maxTokens: 600 });
      text = ans.text.trim();
      answerMeta = `${ans.provider}/${ans.model} chars=${text.length} out=${ans.usage?.outputTokens ?? "?"}`;
    } catch (e) {
      if (!fallbackList) throw e;      // มีผลค้นหาจริงอยู่แล้ว → แสดงรายการแทนข้อผิดพลาด
      console.error("[ai] assistant answer fell back to list:", (e as { code?: string })?.code ?? (e as Error)?.message);
      aiDown = true;
    }
  }
  if (!text || violatesRealEstateGuardrails(text)) {
    if (!aiDown) {
      console.error("[ai] assistant answer unusable:", text ? "guardrail" : "empty");
      // เก็บเหตุผลให้แอดมินดูได้ที่ ai_events (ไม่เก็บเนื้อหาคำตอบ/คำถาม — เฉพาะผู้ให้บริการ โมเดล และความยาว)
      await supabaseAdmin().from("ai_events").insert({ provider: answerMeta.split("/")[0] || "unknown", task: "assistant_answer", status: "error", error_code: text ? "answer_guardrail" : "answer_empty", message: `${answerMeta}${text ? ` rule=${guardrailViolationIndex(text)}` : ""}`.slice(0, 280) });
    }
    // คำตอบของโมเดลใช้ไม่ได้ → ถ้ามีผลค้นหาจริง แสดงรายการตรง ๆ (ข้อเท็จจริงจากฐานข้อมูล) แทนข้อความ "ตอบไม่ได้"
    if (fallbackList) return { text: fallbackList + "\n\n" + (i.lang === "th" ? (aiDown ? "(ตอนนี้ผู้ช่วย AI สรุปเพิ่มเติมไม่ได้ จึงแสดงผลค้นหาจากข้อมูลในระบบ — โปรดตรวจเอกสารและข้อมูลด้วยตนเอง หรือสอบถามกรมที่ดิน 02-141-5555)" : "(ผมสรุปเพิ่มเติมไม่ได้ในตอนนี้ — โปรดตรวจเอกสารและข้อมูลด้วยตนเอง หรือสอบถามกรมที่ดิน 02-141-5555)") : "(I can't add more right now — please verify documents yourself or contact the Land Department 02-141-5555)"), refs, tool: plan.tool };
  }
  if (!text || violatesRealEstateGuardrails(text)) return { text: i.lang === "th" ? "ขออภัย ตอบเรื่องนี้ไม่ได้ — โปรดตรวจเอกสารและข้อมูลด้วยตนเอง หรือสอบถามกรมที่ดิน 02-141-5555" : "Sorry, I cannot answer that — please verify the documents yourself or ask the Department of Lands (02-141-5555).", refs: [], tool: plan.tool };
  return { text: text.slice(0, 2000), refs, tool: plan.tool };
}

// ───────────────────────── AI Analysis (ข้อเท็จจริงคำนวณในโค้ด, โมเดลเรียบเรียง) ─────────────────────────
export async function analysisFor(slug: string, lang: Lang, viewerId: string | null): Promise<{ text: string; cached: boolean }> {
  const f = await listingFacts(slug, lang, viewerId);
  if (!f) throw new Error("err_listing_notfound");
  if (!f.analysisOn) throw new Error("err_section_off"); // ผู้ลงประกาศปิดบทวิเคราะห์ AI ของทรัพย์นี้ — ตรวจที่ server ไม่ใช่แค่ซ่อนปุ่ม
  const key = "an:" + hashKey(JSON.stringify(f.facts), lang);
  let cached = true;
  const v = await cachedAi<{ text: string }>("analysis", key, 7 * 86_400_000, async () => {
    cached = false;
    const r = await runAi("analysis", { system: await systemFor("analysis", lang), prompt: asData("facts", JSON.stringify(f.facts)), maxTokens: 500 });
    const text = r.text.trim();
    if (!text || violatesRealEstateGuardrails(text)) throw new AiError("unsafe");
    return { text: text.slice(0, 1500) };
  });
  return { text: v.text, cached };
}

// ───────────────────────── เขียน/แปลคำบรรยาย ─────────────────────────
export async function writeDescription(listingId: string, ownerId: string, lang: Lang): Promise<string> {
  const { data: l } = await supabaseAdmin().from("listings").select("title_th, title_en, property_type, province, district, usable_area_sqm, land_area_sqw, bedrooms, bathrooms, year_built, furnished, amenities, tenure, owner_id").eq("id", listingId).maybeSingle();
  if (!l || l.owner_id !== ownerId) throw new Error("err_listing_notfound");
  const facts = { title: lang === "th" ? l.title_th : l.title_en, type: l.property_type, province: l.province, district: l.district, usable_sqm: l.usable_area_sqm, land_sqw: l.land_area_sqw, bedrooms: l.bedrooms, bathrooms: l.bathrooms, year_built: l.year_built, furnished: l.furnished, tenure: l.tenure, amenities: l.amenities };
  const r = await runAi("write_desc", { system: await systemFor("write_desc", lang), prompt: asData("facts", JSON.stringify(facts)), maxTokens: 700 });
  const text = r.text.trim();
  if (!text || violatesRealEstateGuardrails(text) || scamFlag(text)) throw new AiError("unsafe");
  return text.slice(0, 5000);
}
export async function translateText(text: string, to: Lang | "zh"): Promise<string> {
  const clean = cleanUserText(text, 6000);
  if (!clean) throw new Error("err_message_invalid");
  const r = await runAi("translate", { system: (await systemFor("translate", to === "zh" ? "en" : to)) + `\nTarget language: ${to === "th" ? "Thai" : to === "zh" ? "Simplified Chinese" : "English"}.`, prompt: asData("text", clean), maxTokens: 1800 });
  const out = r.text.trim();
  if (!out || violatesRealEstateGuardrails(out) || scamFlag(out)) throw new AiError("unsafe");
  return out.slice(0, 6000);
}

// ───────────────────────── ค้นหาภาษาธรรมชาติ ─────────────────────────
export async function naturalSearch(text: string, lang: Lang): Promise<{ filters: Filters; query: string }> {
  const clean = cleanUserText(text, 300);
  if (!clean) throw new Error("err_message_invalid");
  const rules = ruleFilters(clean);
  let model: Filters | null = null;
  try {
    const r = await runAi("nl_search", { system: await systemFor("nl_search", lang), prompt: asData("request", clean), jsonSchema: schema("nl_search"), maxTokens: 400 });
    model = validateFilters(r.json);
  } catch (e) {
    // AI ใช้ไม่ได้ (ไม่มี key/ล่ม/ผลเสีย) → ค้นต่อด้วยกฎจากข้อความ; จับเงื่อนไขไม่ได้เลยก็ค้นด้วยคำค้นตรง ๆ (ไม่ทำให้ผู้ใช้ติดขัด)
    console.error("[ai] nl_search fell back to rules:", (e as { code?: string })?.code ?? (e as Error)?.message);
  }
  const filters = mergeFilters(model, rules, clean);
  return { filters, query: filtersToQuery(filters) };
}

/** ทรัพย์ที่ใกล้เคียงตามความหมายกับข้อความผู้ใช้ — ดึงการ์ดผ่าน RLS ของผู้ใช้ (เห็นเฉพาะที่เผยแพร่แล้ว) และกรองประเภท/จังหวัด/ห้องนอนเมื่อผู้ใช้ระบุ */
async function semanticItems(text: string, lang: Lang, f: Filters, skip: Set<string>): Promise<Awaited<ReturnType<typeof searchListings>>["items"]> {
  try {
    const hits = (await semanticMatches(text, 6)).filter((h) => !skip.has(h.id));
    if (!hits.length) return [];
    const cards = await getCardsByIds(hits.map((h) => h.id), lang);
    return cards.filter((c) => (!f.type || c.property_type === f.type) && (!f.province || c.province === f.province) && (f.beds == null || (c.bedrooms ?? 0) >= f.beds)).slice(0, 5);
  } catch (e) { console.error("[ai] semantic search failed:", (e as Error)?.message); return []; }
}

/** ผ่อนเงื่อนไขทีละอย่างจนพบทรัพย์ (ตัดงบ/ห้องนอน → ซื้อเช่า → จังหวัด) — คืนรายการที่ตัดออกเพื่อบอกผู้ใช้ตรง ๆ */
export async function searchWithRelax(f: Filters, lang: Lang, userId: string | null): Promise<{ items: Awaited<ReturnType<typeof searchListings>>["items"]; relaxed: string[] }> {
  const steps: [string, (x: Filters) => Filters][] = [
    ["", (x) => x],
    ["budget/bedrooms", (x) => ({ ...x, min: null, max: null, beds: null })],
    ["mode", (x) => ({ ...x, min: null, max: null, beds: null, mode: null })],
    ["province", (x) => ({ ...x, min: null, max: null, beds: null, mode: null, province: null })],
  ];
  let cur = f;
  const relaxed: string[] = [];
  for (const [name, fn] of steps) {
    const next = fn(f);
    if (name && JSON.stringify(next) === JSON.stringify(cur)) continue;
    cur = next;
    if (name) relaxed.push(name);
    const sp = parseSearchParams(Object.fromEntries(new URLSearchParams(filtersToQuery(cur))));
    const { items } = await searchListings({ ...sp, page: 1 }, lang, userId);
    if (items.length) return { items, relaxed };
  }
  return { items: [], relaxed };
}

// ───────────────────────── คัดกรองประกาศ (ข้อความ + รูป) ─────────────────────────
const TEXT_CODES = ["contact_info", "offplatform_payment", "guaranteed_return", "duplicate_like", "absurd_price", "missing_essentials", "other"] as const;
const VISION_CODES = ["other_site_watermark", "contact_visible", "faces", "screenshot", "rendered_as_real", "other"] as const;
async function imageB64(path: string): Promise<{ mediaType: string; data: string } | null> {
  const url = mediaUrl(path);
  if (!url) return null;
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 3_000_000) return null;
    return { mediaType: res.headers.get("content-type")?.split(";")[0] ?? "image/webp", data: buf.toString("base64") };
  } catch { return null; }
}

export type ScreenOutcome = { text: Screening | null; vision: Screening | null; code: { code: string; note: string }[]; at: string };
/** คัดกรองประกาศ: กฎในโค้ด + AI ข้อความ + AI รูป (สูงสุด 3 รูป) → เก็บให้ทีมงานดู (ไม่ตัดสินแทนคน — ทีมงานอนุมัติ/ปฏิเสธเอง) */
export async function screenListing(listingId: string): Promise<ScreenOutcome> {
  const admin = supabaseAdmin();
  const { data: l } = await admin.from("listings").select("title_th, title_en, description_th, description_en, province, property_type, usable_area_sqm").eq("id", listingId).maybeSingle();
  if (!l) throw new Error("err_listing_notfound");
  const [{ data: offers }, { data: media }] = await Promise.all([
    admin.from("listing_offers").select("offer_type, price_thb").eq("listing_id", listingId).eq("active", true),
    admin.from("listing_media").select("storage_path, kind, is_cover, sort_order").eq("listing_id", listingId).eq("kind", "image").order("is_cover", { ascending: false }).order("sort_order").limit(3),
  ]);
  const text = [l.title_th, l.title_en, l.description_th, l.description_en].filter(Boolean).join("\n");
  const code = codeFindings(text);
  let t: Screening | null = null;
  let v: Screening | null = null;
  try {
    const r = await runAi("screening", { system: await systemFor("screening", "en"), prompt: asData("listing", JSON.stringify({ title: l.title_th || l.title_en, description: (l.description_th || l.description_en || "").slice(0, 2500), province: l.province, type: l.property_type, usable_sqm: l.usable_area_sqm, offers })), jsonSchema: schema("screening"), maxTokens: 400 });
    t = validateScreening(r.json, TEXT_CODES);
  } catch { t = null; }
  const imgs = (await Promise.all((media ?? []).map((m) => (m.storage_path ? imageB64(m.storage_path) : null)))).filter(Boolean) as { mediaType: string; data: string }[];
  if (imgs.length) {
    try {
      const r = await runAi("vision_screen", { system: await systemFor("vision_screen", "en"), prompt: "Check these listing photos.", images: imgs, jsonSchema: schema("vision_screen"), maxTokens: 400 });
      v = validateScreening(r.json, VISION_CODES);
    } catch { v = null; }
  }
  const out: ScreenOutcome = { text: t, vision: v, code, at: new Date().toISOString() };
  await admin.from("listing_ai").upsert({ listing_id: listingId, screening: out as unknown as object, screened_at: out.at }, { onConflict: "listing_id" });
  return out;
}

// ───────────────────────── ผังห้อง + แผนที่ → ข้อเสนอแนะ flag (รอยืนยัน) ─────────────────────────
export async function analyzeFloorplan(listingId: string, ownerId: string): Promise<{ rooms: number; suggestions: number; readable: boolean }> {
  const admin = supabaseAdmin();
  const { data: l } = await admin.from("listings").select("owner_id").eq("id", listingId).maybeSingle();
  if (!l || l.owner_id !== ownerId) throw new Error("err_listing_notfound");
  const { data: fp } = await admin.from("listing_media").select("storage_path").eq("listing_id", listingId).eq("kind", "floorplan").order("sort_order").limit(1);
  const img = fp?.[0]?.storage_path ? await imageB64(fp[0].storage_path) : null;
  if (!img) throw new Error("err_floorplan_missing");
  const r = await runAi("floorplan", { system: await systemFor("floorplan", "en"), prompt: "Read this floor plan.", images: [img], jsonSchema: schema("floorplan"), maxTokens: 800 });
  const plan = validateFloorplan(r.json);
  await admin.from("listing_ai").upsert({ listing_id: listingId, floorplan: plan as unknown as object, floorplan_at: new Date().toISOString() }, { onConflict: "listing_id" });
  const sugg = plan.readable ? floorplanSuggestions(plan.rooms) : [];
  for (const s of sugg) await admin.from("fs_suggestions").upsert({ listing_id: listingId, flag_id: s.flag, source: "floorplan", evidence: s.evidence.slice(0, 190), status: "pending", decided_at: null }, { onConflict: "listing_id,flag_id,source", ignoreDuplicates: true });
  return { rooms: plan.rooms.length, suggestions: sugg.length, readable: plan.readable };
}
export async function suggestFromMap(listingId: string, ownerId: string): Promise<number> {
  const admin = supabaseAdmin();
  const { data: l } = await admin.from("listings").select("owner_id").eq("id", listingId).maybeSingle();
  if (!l || l.owner_id !== ownerId) throw new Error("err_listing_notfound");
  const { data: s } = await admin.from("listing_surroundings").select("data").eq("listing_id", listingId).maybeSingle();
  if (!s) throw new Error("err_map_data_missing");
  const sug = mapSuggestions(s.data as { hospital_m: number | null; park_m: number | null; transit_m: number | null });
  for (const x of sug) await admin.from("fs_suggestions").upsert({ listing_id: listingId, flag_id: x.flag, source: "map", evidence: x.evidence, status: "pending", decided_at: null }, { onConflict: "listing_id,flag_id,source", ignoreDuplicates: true });
  return sug.length;
}
export async function viewerClient() { return supabaseServer(); }
export type { TaskKind };
