import { USAGE_RETENTION_DAYS } from "@/lib/usage/keys";
import { collectHealth } from "@/lib/ops/health.server";
import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit/server";
import { notifyUser } from "@/lib/notify/server";
import { runLineDelivery } from "@/lib/line/server";
import { runTakraSync } from "@/lib/takra/server";
import { runEmbedSync } from "@/lib/ai/embed";
import { analyze } from "@/lib/fengshui/engine";
import { hasFengShuiData, listingToInput } from "@/lib/fengshui/match-input";
import { loadBuyerProfile } from "@/lib/fengshui/profile";
import { DEFAULT_PARAMS, RULE_ORDER, bangkokDate, dropPct, freshnessStage, leadStale, parseRules, ruleEnabled, ruleNumber, viewingReminderDue, wishMatches, type RuleSet, type Wish } from "./rules";

const BUDGET_MS = 25_000;
type Ctx = { now: number; rules: RuleSet; overBudget: () => boolean };

const num = (rules: RuleSet, key: string, p: string) => ruleNumber(rules, key, p, DEFAULT_PARAMS[key][p]);

async function listingFreshness(c: Ctx): Promise<number> {
  const admin = supabaseAdmin();
  const remind = num(c.rules, "listing_freshness", "remind_days");
  const expire = num(c.rules, "listing_freshness", "expire_days");
  const { data } = await admin.from("listings").select("id, owner_id, slug, status, last_confirmed_at, published_at, title_th, title_en").eq("status", "published").is("deleted_at", null).limit(500);
  let n = 0;
  for (const l of data ?? []) {
    const stage = freshnessStage({ now: c.now, lastConfirmedAt: l.last_confirmed_at, publishedAt: l.published_at, remindDays: remind, expireDays: expire });
    const title = l.title_th || l.title_en || l.slug;
    if (stage === "remind") {
      if (await notifyUser(l.owner_id, { kind: "listing_freshness", href: "/owner", data: { title }, dedupeKey: `fresh:${l.id}:${(l.last_confirmed_at ?? l.published_at ?? "").slice(0, 10)}` })) n++;
    } else if (stage === "expire") {
      const u = await admin.from("listings").update({ status: "expired" }).eq("id", l.id).eq("status", "published").select("id");
      if (u.data?.length === 1) {
        await notifyUser(l.owner_id, { kind: "listing_expired", href: "/owner", data: { title }, dedupeKey: `expired:${l.id}:${bangkokDate(c.now)}` });
        await audit({ by: null, role: "system", action: "listing.auto_expire", entity: "listings", entityId: l.id });
        n++;
      }
    }
  }
  return n;
}

async function viewingReminder(c: Ctx): Promise<number> {
  const hours = num(c.rules, "viewing_reminder", "hours_before");
  const until = new Date(c.now + hours * 3600_000).toISOString();
  const { data } = await supabaseAdmin().from("viewings").select("id, listing_id, requester_id, owner_id, starts_at").eq("status", "confirmed").gt("starts_at", new Date(c.now).toISOString()).lte("starts_at", until).limit(500);
  let n = 0;
  for (const v of data ?? []) {
    if (!viewingReminderDue(c.now, v.starts_at, hours)) continue;
    for (const uid of [v.requester_id, v.owner_id]) if (await notifyUser(uid, { kind: "viewing_reminder", href: "/viewings", dedupeKey: `vr:${v.id}:${uid.slice(0, 8)}` })) n++;
  }
  return n;
}

async function newListingMatch(c: Ctx): Promise<number> {
  const admin = supabaseAdmin();
  const maxPer = num(c.rules, "new_listing_match", "max_per_user");
  const since = new Date(c.now - num(c.rules, "new_listing_match", "lookback_hours") * 3600_000).toISOString();
  const { data: wishes } = await admin.from("buyer_wishes").select("user_id, mode, provinces, property_types, max_price_thb, min_bedrooms, min_match").eq("enabled", true).limit(1000);
  if (!wishes?.length) return 0;
  const { data: ls } = await admin.from("listings").select("id, owner_id, slug, province, property_type, bedrooms, title_th, title_en, facing_deg, facing_source, year_built, year_renovated, floor_number, land_shape, fs_flags, fs_flags_remedied, listing_offers(offer_type, price_thb, active)")
    .eq("status", "published").is("deleted_at", null).gte("published_at", since).limit(200);
  let n = 0;
  for (const w of wishes) {
    let sent = 0;
    let profile: Awaited<ReturnType<typeof loadBuyerProfile>> | undefined;
    for (const l of ls ?? []) {
      if (sent >= maxPer) break;
      if (l.owner_id === w.user_id) continue;
      const offers = ((l.listing_offers ?? []) as { offer_type: string; price_thb: number; active: boolean }[]).filter((o) => o.active).map((o) => ({ offer_type: o.offer_type, price_thb: Number(o.price_thb) }));
      const wish: Wish = { mode: w.mode, provinces: w.provinces ?? [], property_types: w.property_types ?? [], max_price_thb: w.max_price_thb == null ? null : Number(w.max_price_thb), min_bedrooms: w.min_bedrooms };
      if (!wishMatches(wish, { province: l.province, property_type: l.property_type, bedrooms: l.bedrooms, offers })) continue;
      if (w.min_match != null) {
        if (!hasFengShuiData(l)) continue;
        if (profile === undefined) profile = await loadBuyerProfile(w.user_id);
        if (analyze(listingToInput(l, null, profile ?? null, bangkokDate(c.now))).score < w.min_match) continue;
      }
      if (await notifyUser(w.user_id, { kind: "new_listing_match", href: `/p/${l.slug}`, data: { title: l.title_th || l.title_en || l.slug }, dedupeKey: `wish:${l.id}` })) { sent++; n++; }
    }
  }
  return n;
}

async function priceDrop(c: Ctx): Promise<number> {
  const admin = supabaseAdmin();
  const minPct = num(c.rules, "price_drop", "min_pct");
  const since = new Date(c.now - num(c.rules, "price_drop", "lookback_hours") * 3600_000).toISOString();
  const { data: recent } = await admin.from("listing_price_history").select("id, listing_id, offer_type, price_thb, at").gte("at", since).order("at", { ascending: false }).limit(300);
  let n = 0;
  for (const h of recent ?? []) {
    const { data: prev } = await admin.from("listing_price_history").select("price_thb").eq("listing_id", h.listing_id).eq("offer_type", h.offer_type).lt("at", h.at).order("at", { ascending: false }).limit(1);
    if (!prev?.length || dropPct(Number(prev[0].price_thb), Number(h.price_thb)) < minPct) continue;
    const { data: l } = await admin.from("listings").select("slug, status, title_th, title_en").eq("id", h.listing_id).maybeSingle();
    if (!l || !["published", "reserved"].includes(l.status)) continue;
    const { data: favs } = await admin.from("favorites").select("user_id").eq("listing_id", h.listing_id).limit(500);
    for (const f of favs ?? []) if (await notifyUser(f.user_id, { kind: "price_drop", href: `/p/${l.slug}`, data: { title: l.title_th || l.title_en || l.slug }, dedupeKey: `pd:${h.id}` })) n++;
  }
  return n;
}

async function leadStaleRule(c: Ctx): Promise<number> {
  const days = num(c.rules, "lead_stale", "days");
  const { data } = await supabaseAdmin().from("leads").select("id, owner_id, updated_at").in("stage", ["new", "contacted"]).lt("updated_at", new Date(c.now - days * 86_400_000).toISOString()).limit(500);
  let n = 0;
  for (const l of data ?? []) if (leadStale(c.now, l.updated_at, days) && (await notifyUser(l.owner_id, { kind: "lead_stale", href: "/owner/leads", dedupeKey: `ls:${l.id}:${l.updated_at.slice(0, 10)}` }))) n++;
  return n;
}

async function queueExpire(c: Ctx): Promise<number> {
  const cut = new Date(c.now - num(c.rules, "queue_expire", "hours") * 3600_000).toISOString();
  const { data } = await supabaseAdmin().from("notification_queue").update({ status: "expired", last_error: "too_old" }).eq("status", "queued").lt("created_at", cut).select("id");
  return data?.length ?? 0;
}

async function cleanupOld(c: Ctx): Promise<number> {
  const admin = supabaseAdmin();
  const cut = new Date(c.now - num(c.rules, "cleanup_old", "days") * 86_400_000).toISOString();
  const [a, b, d] = await Promise.all([
    admin.from("notifications").delete().not("read_at", "is", null).lt("created_at", cut).select("id"),
    admin.from("notification_queue").delete().in("status", ["sent", "skipped", "blocked", "failed", "expired"]).lt("created_at", cut).select("id"),
    admin.from("cron_ticks").delete().lt("started_at", new Date(c.now - 30 * 86_400_000).toISOString()).select("id"),
  ]);
  await admin.from("line_log").delete().lt("at", cut);
  // สถิติการใช้งาน (เฟส 11): เก็บ 13 เดือน (≈396 วัน) แล้วลบ — ไม่ขึ้นกับพารามิเตอร์ days ของกฎ
  await admin.from("usage_events").delete().lt("day", new Date(c.now - USAGE_RETENTION_DAYS * 86_400_000).toISOString().slice(0, 10));
  return (a.data?.length ?? 0) + (b.data?.length ?? 0) + (d.data?.length ?? 0);
}

async function takraSync(c: Ctx): Promise<number> {
  return runTakraSync(process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live", num(c.rules, "takra_sync", "limit") || 15);
}

/** Boost หมดอายุ → ล้าง boost_until (ไม่ให้ลอยขึ้นหน้าแรกต่อ) + แจ้งเจ้าของ */
async function boostExpire(c: Ctx): Promise<number> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("listings").update({ boost_until: null }).not("boost_until", "is", null).lt("boost_until", new Date(c.now).toISOString()).select("id, owner_id, slug");
  let n = 0;
  for (const l of data ?? []) { n++; await notifyUser(l.owner_id, { kind: "boost_ended", href: "/owner", dedupeKey: `be:${l.id}:${new Date(c.now).toISOString().slice(0, 10)}` }); }
  return n;
}

/** เตือนค่าเช่าใกล้ครบกำหนด/เกินกำหนด (ผู้เช่า) และแจ้งเจ้าของเมื่อเกินกำหนด — วันละครั้งต่อใบแจ้งหนี้ */
async function rentReminder(c: Ctx): Promise<number> {
  const admin = supabaseAdmin();
  const before = num(c.rules, "rent_reminder", "days_before") || 3;
  const today = new Date(c.now + 7 * 3600_000).toISOString().slice(0, 10);
  const horizon = new Date(c.now + 7 * 3600_000 + before * 86_400_000).toISOString().slice(0, 10);
  const { data } = await admin.from("rent_invoices").select("id, due_date, contract_id, contracts!inner(tenant_id, owner_id, status)").eq("status", "issued").lte("due_date", horizon).limit(300);
  let n = 0;
  for (const i of (data ?? []) as unknown as { id: string; due_date: string; contract_id: string; contracts: { tenant_id: string; owner_id: string; status: string } }[]) {
    if (i.contracts.status !== "signed") continue;
    const overdue = i.due_date < today;
    if (await notifyUser(i.contracts.tenant_id, { kind: overdue ? "invoice_overdue" : "invoice_due", href: `/contracts/${i.contract_id}`, dedupeKey: `rr:${i.id}:${today}`, category: "reminder" })) n++;
    if (overdue) await notifyUser(i.contracts.owner_id, { kind: "invoice_overdue_owner", href: `/contracts/${i.contract_id}`, dedupeKey: `ro:${i.id}:${today}` });
  }
  return n;
}

/** เฝ้าระวังระบบ: มีเรื่องผิดปกติ (warn/crit) → แจ้งแอดมินทุกคนวันละครั้งต่อประเด็น */
async function healthWatch(c: Ctx): Promise<number> {
  const th = { queueMax: num(c.rules, "health_watch", "queue_max") || 200, slipHours: num(c.rules, "health_watch", "slip_hours") || 48 };
  const { metrics } = await collectHealth(th);
  const issues = metrics.filter((m) => m.level !== "ok" && ["cron", "queue", "line_halted", "slips", "ai_errors", "incident_overdue", "incident_due_soon", "db_latency"].includes(m.code));
  if (!issues.length) return 0;
  const { data: admins } = await supabaseAdmin().from("admins").select("user_id");
  const day = new Date(c.now + 7 * 3600_000).toISOString().slice(0, 10);
  let n = 0;
  for (const a of admins ?? []) for (const i of issues) if (await notifyUser(a.user_id, { kind: "health_alert", href: "/admin/status", dedupeKey: `hw:${i.code}:${i.level}:${day}`, data: { code: i.code, level: i.level, value: i.value }, urgent: i.level === "crit" })) n++;
  return n;
}

async function serviceFollowup(c: Ctx): Promise<number> {
  const { runServiceFollowup } = await import("@/lib/services/followup");
  return runServiceFollowup({ now: c.now, reminderHour: num(c.rules, "service_followup", "reminder_hour"), silentDays: num(c.rules, "service_followup", "silent_days") });
}

const STEPS: Record<(typeof RULE_ORDER)[number], (c: Ctx) => Promise<number>> = {
  listing_freshness: listingFreshness, viewing_reminder: viewingReminder, new_listing_match: newListingMatch, price_drop: priceDrop,
  lead_stale: leadStaleRule, takra_sync: takraSync, boost_expire: boostExpire, rent_reminder: rentReminder, service_followup: serviceFollowup, health_watch: healthWatch, queue_expire: queueExpire, cleanup_old: cleanupOld,
};

export type TickSummary = { rules: Record<string, number>; line?: Awaited<ReturnType<typeof runLineDelivery>>; embedded?: number; stoppedEarlyAt?: string };

/** รันกฎตามลำดับ: แต่ละกฎล้มได้โดยไม่ลากกฎอื่น · งบเวลา 25 วินาที · -1 = ปิดอยู่ · only = โหมดเทส (เฉพาะกฎที่ระบุ ไม่ส่ง LINE) */
export async function runTick(now = Date.now(), opts: { only?: string[] } = {}): Promise<TickSummary> {
  const admin = supabaseAdmin();
  const started = Date.now();
  let rules: RuleSet;
  try { rules = parseRules((await admin.from("automation_rules").select("key, enabled, params")).data); } catch { rules = parseRules([]); }
  const ctx: Ctx = { now, rules, overBudget: () => Date.now() - started > BUDGET_MS };
  const summary: TickSummary = { rules: {} };
  for (const key of RULE_ORDER) {
    if (opts.only && !opts.only.includes(key)) continue;
    if (ctx.overBudget()) { summary.stoppedEarlyAt = key; break; }
    if (!ruleEnabled(rules, key)) { summary.rules[key] = -1; continue; }
    try { summary.rules[key] = await STEPS[key](ctx); }
    catch (e) { console.error(`[tick] ${key} failed:`, (e as Error)?.message); summary.rules[key] = 0; continue; }
    await admin.from("automation_rules").update({ last_run_at: new Date().toISOString(), last_count: summary.rules[key] }).eq("key", key);
  }
  if (!opts.only) { try { summary.line = await runLineDelivery(); } catch (e) { console.error("[tick] line failed:", (e as Error)?.message); } }
  if (!opts.only) { try { summary.embedded = await runEmbedSync(8); } catch (e) { console.error("[tick] embed failed:", (e as Error)?.message); } }
  await admin.from("cron_ticks").insert({ started_at: new Date(started).toISOString(), finished_at: new Date().toISOString(), summary });
  return summary;
}
