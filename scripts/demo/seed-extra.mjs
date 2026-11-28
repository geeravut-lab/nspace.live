// เติมข้อมูลเดโมให้ครบทุกชนิดอย่างน้อยราว 20 รายการ (ประวัติการใช้งานย้อนหลัง) — ใส่ผ่านฐานข้อมูลด้วย service role
// ต่างจาก tests/demo (ที่กดผ่านหน้าจอจริง) — ข้อมูลทั้งหมดผูกกับผู้ใช้ @demo.nspace.live และลบได้ด้วย purge.mjs
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { DOMAIN } from "./data.mjs";

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const { data: au } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
const U = Object.fromEntries(au.users.filter((u) => (u.email ?? "").endsWith(`@${DOMAIN}`)).map((u) => [u.email.replace("demo.", "").split("@")[0], u.id]));
const { data: lrows } = await sb.from("listings").select("id, slug, owner_id, status").like("slug", "demo-%");
const L = Object.fromEntries(lrows.map((l) => [l.slug.replace("demo-", ""), l]));
const { data: offs } = await sb.from("listing_offers").select("listing_id, offer_type, price_thb");
const priceOf = (lid, t) => Number(offs.find((o) => o.listing_id === lid && o.offer_type === t)?.price_thb ?? 0);
const stats = {};
const ins = async (table, rows, opts = {}) => {
  const arr = Array.isArray(rows) ? rows : [rows];
  let ok = 0;
  for (const r of arr) {
    const q = opts.upsert ? sb.from(table).upsert(r, { onConflict: opts.upsert, ignoreDuplicates: true }) : sb.from(table).insert(r);
    const { data, error } = await q.select();
    if (error) { stats[`${table}!`] = (stats[`${table}!`] ?? 0) + 1; if (!stats[`${table}!msg`]) stats[`${table}!msg`] = error.message; } else ok += data?.length ?? 0;
  }
  stats[table] = (stats[table] ?? 0) + ok;
  return ok;
};
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const fut = (h) => new Date(Date.now() + h * 3600_000).toISOString();
const png = await sharp({ create: { width: 320, height: 200, channels: 3, background: "#e8e0cf" } }).png().toBuffer();
const slip = await sharp({ create: { width: 360, height: 640, channels: 3, background: "#eaf3ff" } }).webp().toBuffer();
const pub = Object.values(L).filter((l) => l.status === "published");
const buyers = ["buyer1", "buyer2", "buyer3", "buyer4", "tenant1", "tenant2", "investor1"];

// ───── แชต + ข้อความ + ลีด (20 ห้องสนทนา) ─────
const MSGS = [["สนใจทรัพย์นี้ค่ะ ขอทราบรายละเอียดเพิ่มเติมได้ไหม", "ยินดีครับ ทรัพย์พร้อมชมได้ทุกวัน มีคำถามเพิ่มเติมแจ้งได้เลย"], ["ราคานี้ต่อรองได้ไหมครับ", "ต่อรองได้เล็กน้อยครับ ถ้าสนใจจริงนัดชมได้"], ["ค่าส่วนกลาง/ค่าใช้จ่ายรายเดือนประมาณเท่าไหร่คะ", "ประมาณตามที่ระบุในหน้าประกาศครับ"]];
const STAGES = ["new", "contacted", "viewing", "offer", "won", "lost"];
const convs = [];
for (let i = 0; i < 24 && convs.length < 20; i++) {
  const l = pub[i % pub.length], b = buyers[(i + Math.floor(i / pub.length)) % buyers.length];
  if (l.owner_id === U[b]) continue;
  const { data: have } = await sb.from("conversations").select("id").eq("listing_id", l.id).eq("buyer_id", U[b]).maybeSingle();
  let id = have?.id;
  if (!id) {
    const { data } = await sb.from("conversations").insert({ listing_id: l.id, buyer_id: U[b], owner_id: l.owner_id, last_message_at: ago(i + 1) }).select("id");
    id = data?.[0]?.id; stats.conversations = (stats.conversations ?? 0) + (id ? 1 : 0);
    if (id) { const m = MSGS[i % MSGS.length]; await ins("messages", [{ conversation_id: id, sender_id: U[b], body: m[0], created_at: ago(i + 3) }, { conversation_id: id, sender_id: l.owner_id, body: m[1], created_at: ago(i + 2) }, { conversation_id: id, sender_id: U[b], body: "ขอบคุณค่ะ/ครับ จะติดต่อนัดชมอีกครั้ง", created_at: ago(i + 1) }]); }
  }
  if (id) { convs.push({ id, l, b }); await ins("leads", { listing_id: l.id, owner_id: l.owner_id, buyer_id: U[b], source: "chat", stage: STAGES[i % STAGES.length] }, { upsert: "listing_id,buyer_id" }); }
}

// ───── นัดชม 20 + รีวิว ─────
const VSTAT = ["completed", "completed", "completed", "completed", "completed", "completed", "completed", "completed", "confirmed", "confirmed", "confirmed", "confirmed", "confirmed", "requested", "requested", "requested", "requested", "declined", "cancelled", "no_show"];
const vids = [];
for (let i = 0; i < 20 && i < convs.length; i++) {
  const { l, b } = convs[i]; const st = VSTAT[i];
  const video = i % 4 === 0;
  const { data } = await sb.from("viewings").insert({ listing_id: l.id, requester_id: U[b], owner_id: l.owner_id, kind: video ? "video" : "onsite", starts_at: ["completed", "no_show"].includes(st) ? ago(24 * (i + 2)) : fut(24 * (i + 1)), status: st, video_url: video && st === "confirmed" ? "https://meet.example.com/nspace-demo" : null, note: "ขอชมช่วงบ่ายค่ะ" }).select("id");
  if (data?.[0]) { stats.viewings = (stats.viewings ?? 0) + 1; vids.push({ id: data[0].id, st, l, b }); } else stats["viewings!"] = (stats["viewings!"] ?? 0) + 1;
}
const COMMENTS = ["ทรัพย์ตรงตามภาพ เจ้าของสุภาพ", "ทำเลดี เดินทางสะดวก สภาพดีมาก", "เจ้าของตอบไวและให้ข้อมูลครบ", "ห้องสะอาด วิวสวย คุ้มราคา", "ดีตามที่ลง นัดง่าย", "พื้นที่กว้างกว่าที่คิด ประทับใจ", "เจรจาง่าย เอกสารพร้อม", "โดยรวมดี มีบางจุดต้องซ่อมเล็กน้อย"];
let r = 0; for (const v of vids.filter((x) => x.st === "completed")) { await ins("listing_reviews", { listing_id: v.l.id, reviewer_id: U[v.b], viewing_id: v.id, rating: [5, 4, 5, 4, 5, 3, 4, 5][r % 8], comment: COMMENTS[r % 8], status: "published" }, { upsert: "viewing_id" }); r++; }

// ───── ข้อเสนอราคา 12 ─────
const OFFS = [["l03", "buyer2", "submitted", 0.95], ["l06", "buyer3", "countered", 0.93, 0.97], ["l11", "buyer4", "rejected", 0.8], ["l12", "buyer1", "accepted", 0.97], ["l02", "tenant1", "withdrawn", 0.9], ["l14", "investor1", "submitted", 0.92], ["l18", "investor1", "countered", 0.88, 0.95], ["l23", "investor1", "submitted", 0.9], ["l07", "buyer2", "accepted", 0.96], ["l16", "buyer4", "rejected", 0.75], ["l05", "buyer3", "submitted", 0.98], ["l13", "buyer1", "submitted", 0.95]];
for (const [k, b, st, f, c] of OFFS) { const l = L[k]; if (!l) continue; const base = priceOf(l.id, "sale") || priceOf(l.id, "sale_leaseback") || priceOf(l.id, "best_offer"); if (!base || l.owner_id === U[b]) continue; await ins("price_offers", { listing_id: l.id, buyer_id: U[b], owner_id: l.owner_id, offer_type: "sale", amount_thb: Math.round(base * f / 1000) * 1000, status: st, counter_thb: st === "countered" ? Math.round(base * c / 1000) * 1000 : null, decided_at: st === "submitted" ? null : ago(5), message: "ขอเสนอราคานี้ครับ พร้อมโอนเร็ว" }); }

// ───── รายงานประกาศ 6 ─────
const RP = [["l18", "buyer3", "wrong_info", "open"], ["l21", "buyer4", "duplicate", "open"], ["l09", "tenant2", "already_sold", "open"], ["l15", "buyer2", "fraud", "dismissed"], ["l20", "buyer1", "inappropriate", "dismissed"], ["l10", "tenant1", "wrong_info", "actioned"]];
for (const [k, b, reason, st] of RP) await ins("listing_reports", { listing_id: L[k].id, reporter_id: U[b], reason, detail: "แจ้งเพื่อให้ทีมงานตรวจสอบ (ข้อมูลเดโม)", status: st, ...(st !== "open" ? { reviewed_by: U.admin, reviewed_at: ago(10), resolution_note: "ตรวจแล้ว" } : {}) });

// ───── ยืนยันตัวตน/โฉนด 8 ─────
const VF = [["owner3", "identity", "verified"], ["agent2", "identity", "verified"], ["buyer1", "identity", "verified"], ["owner1", "title_deed", "verified", "l01"], ["owner2", "title_deed", "verified", "l06"], ["owner1", "title_deed", "pending", "l03"], ["buyer2", "identity", "pending"], ["tenant2", "identity", "rejected"]];
for (const [u, subject, st, lk] of VF) {
  const { data: have } = await sb.from("verifications").select("id").eq("user_id", U[u]).eq("subject", subject).eq("status", st).maybeSingle();
  if (have) continue;
  const { data } = await sb.from("verifications").insert({ user_id: U[u], subject, listing_id: lk ? L[lk].id : null, status: "draft" }).select("id");
  const id = data?.[0]?.id; if (!id) continue;
  const path = `${U[u]}/${id}/seed.png`; await sb.storage.from("private-docs").upload(path, png, { contentType: "image/png", upsert: true });
  const up = await sb.from("verifications").update({ doc_paths: [path], status: st === "draft" ? "draft" : "pending", submitted_at: ago(30) }).eq("id", id).select("id");
  if (!up.error && st !== "pending") await sb.from("verifications").update({ status: st, reviewed_by: U.admin, reviewed_at: ago(20), ...(st === "rejected" ? { review_note: "ภาพเอกสารไม่ชัดเจน กรุณาส่งใหม่" } : {}) }).eq("id", id);
  stats.verifications = (stats.verifications ?? 0) + 1;
  if (st === "verified") { if (subject === "identity") await sb.from("profiles").update({ identity_verified_at: ago(20) }).eq("id", U[u]); if (subject === "title_deed" && lk) await sb.from("listings").update({ title_verified_at: ago(20) }).eq("id", L[lk].id); }
}

// ───── ไลฟ์ 5 ─────
for (const [k, title, h] of [["l11", "พาชมพูลวิลล่าภูเก็ต วิวทะเล", 30], ["l03", "ทัวร์บ้านหรูลาดพร้าว", 52], ["l06", "ชมคอนโดริมแม่น้ำชั้น 28", 76], ["l13", "ชมสถานที่ถ่ายทำ/อีเวนต์", 100], ["l12", "พาชมพูลวิลล่าหัวหิน", 124]]) await ins("live_sessions", { listing_id: L[k].id, host_id: L[k].owner_id, title, starts_at: fut(h), platform: "tiktok", url: "https://www.tiktok.com/@nspace.demo/live", status: "scheduled" });

// ───── ซินแส 2 + นัดปรึกษา ─────
await ins("experts", { user_id: U.expert2, headline: "ซินแสด้านการเลือกฤกษ์และปรับฮวงจุ้ยบ้านเก่า", bio: "ประสบการณ์ 15 ปี วิเคราะห์ทิศหน้าบ้าน ดาวเหิน และแนะนำการปรับบ้านมือสอง", specialties: ["residential", "renovation", "date_selection"], fee_thb: 1200, mode: "both", status: "approved", reviewed_by: U.admin, reviewed_at: ago(40) }, { upsert: "user_id" });
const exs = [U.expert1, U.expert2];
const CST = ["completed", "completed", "completed", "confirmed", "confirmed", "requested", "cancelled"];
for (let i = 0; i < 7; i++) { const ex = exs[i % 2], cl = U[buyers[i % 4]]; const fee = ex === U.expert1 ? 1500 : 1200; await ins("consultations", { expert_id: ex, client_id: cl, mode: i % 2 ? "onsite" : "online", starts_at: CST[i] === "completed" ? ago(48 + i * 24) : fut(24 * (i + 1)), status: CST[i], fee_thb: fee, platform_fee_thb: fee * 0.2, ...(CST[i] === "completed" ? { rating: [5, 4, 5][i % 3], comment: "ให้คำแนะนำละเอียด เข้าใจง่าย" } : {}) }); }

// ───── การชำระเงิน (อนุมัติแล้ว 14 + รอตรวจ 4) พร้อมผลที่ตามมา ─────
async function pay(userKey, kind, amount, meta, refId, status, effect) {
  const { data } = await sb.from("payments").insert({ user_id: U[userKey], kind, amount_thb: amount, meta: meta ?? {}, ref_type: refId ? "ref" : null, ref_id: refId ?? null, status: "awaiting_payment" }).select("id");
  const id = data?.[0]?.id; if (!id) { stats["payments!"] = (stats["payments!"] ?? 0) + 1; return null; }
  const path = `${U[userKey]}/${id}/seed.webp`; await sb.storage.from("payment-slips").upload(path, slip, { contentType: "image/webp", upsert: true });
  await sb.from("payments").update({ status: "awaiting_review", slip_path: path, slip_uploaded_at: ago(8) }).eq("id", id);
  if (status === "approved") { await sb.from("payments").update({ status: "approved", reviewed_by: U.admin, reviewed_at: ago(6) }).eq("id", id); if (effect) await effect(id); }
  stats.payments = (stats.payments ?? 0) + 1; return id;
}
for (const [k, u, d] of [["l07", "owner2", 7], ["l09", "owner2", 30], ["l15", "owner3", 7], ["l14", "owner3", 7], ["l19", "agent2", 7], ["l23", "agent1", 30]]) {
  await pay(u, "boost", d === 7 ? 299 : 990, { code: d === 7 ? "boost_7d" : "boost_30d" }, L[k].id, "approved", async (pid) => { const end = new Date(Date.now() + (d - 2) * 86_400_000).toISOString(); await sb.from("boosts").insert({ listing_id: L[k].id, owner_id: U[u], payment_id: pid, days: d, starts_at: ago(48), ends_at: end }); await sb.from("listings").update({ boost_until: end }).eq("id", L[k].id); });
}
await pay("agent2", "plan", 990, { plan: "agent_basic" }, null, "approved", async (pid) => { await sb.from("subscriptions").insert({ user_id: U.agent2, plan: "agent_basic", status: "active", boost_credits: 2, off_market_allowed: false, payment_id: pid, starts_at: ago(72), ends_at: fut(24 * 27) }); });
for (const [b, k] of [["buyer1", "l11"], ["buyer3", "l06"], ["buyer4", "l03"], ["tenant1", "l12"]]) await pay(b, "fs_report", 149, null, L[k].id, "approved", async (pid) => { await sb.from("report_unlocks").upsert({ user_id: U[b], listing_id: L[k].id, kind: "report", via: "payment", payment_id: pid }, { onConflict: "user_id,listing_id,kind", ignoreDuplicates: true }); });
await pay("buyer3", "fs_pack", 299, null, null, "approved", async () => { await sb.from("report_credits").upsert({ user_id: U.buyer3, credits: 4, updated_at: new Date().toISOString() }, { onConflict: "user_id" }); });
const { data: cs } = await sb.from("consultations").select("id, client_id, fee_thb").in("status", ["confirmed", "completed"]).is("payment_id", null);
for (const c of (cs ?? []).slice(0, 3)) { const uk = Object.keys(U).find((x) => U[x] === c.client_id); if (uk) await pay(uk, "expert", Number(c.fee_thb), null, c.id, "approved", async (pid) => { await sb.from("consultations").update({ payment_id: pid }).eq("id", c.id); }); }
await pay("owner2", "boost", 299, { code: "boost_7d" }, L.l08.id, "pending"); await pay("buyer2", "fs_report", 149, null, L.l12.id, "pending"); await pay("agent1", "boost", 990, { code: "boost_30d" }, L.l23.id, "pending"); await pay("buyer4", "fs_pack", 299, null, null, "pending");

// ───── สัญญาเช่า 2 + ใบแจ้งหนี้ + แจ้งซ่อม ─────
const hash = (c) => createHash("sha256").update(JSON.stringify([c.template, c.listingId, c.ownerId, c.tenantId, Number(c.rent).toFixed(2), Number(c.deposit).toFixed(2), c.start, c.end, c.dueDay])).digest("hex");
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
for (const [lk, tenant, rent] of [["l08", "tenant2", 18000], ["l19", "investor1", 85000]]) {
  const l = L[lk]; const t = { template: "lease-th-2026-12", listingId: l.id, ownerId: l.owner_id, tenantId: U[tenant], rent, deposit: rent * 2, start: day(-60), end: day(300), dueDay: 5 };
  const { data: have } = await sb.from("contracts").select("id").eq("listing_id", l.id).eq("tenant_id", U[tenant]).maybeSingle(); if (have) continue;
  await ins("leads", { listing_id: l.id, owner_id: l.owner_id, buyer_id: U[tenant], source: "chat", stage: "won" }, { upsert: "listing_id,buyer_id" });
  const { data } = await sb.from("contracts").insert({ listing_id: l.id, owner_id: l.owner_id, tenant_id: U[tenant], rent_thb: rent, deposit_thb: rent * 2, start_date: t.start, end_date: t.end, due_day: 5, terms_hash: hash(t), status: "signed", owner_signed_at: ago(24 * 61), owner_signed_name: "เจ้าของ ทรัพย์เดโม", tenant_signed_at: ago(24 * 60), tenant_signed_name: "ผู้เช่า ทรัพย์เดโม" }).select("id");
  const cid = data?.[0]?.id; if (!cid) continue; stats.contracts = (stats.contracts ?? 0) + 1;
  for (let m = 0; m < 6; m++) { const d = new Date(Date.now() + (m - 2) * 30 * 86_400_000); const period = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`; const paid = m < 2; await ins("rent_invoices", { contract_id: cid, period, due_date: period.slice(0, 8) + "05", amount_thb: rent, status: paid ? "paid" : "issued", paid_at: paid ? ago(24 * (50 - m * 30)) : null }); }
  await ins("maintenance_requests", [{ contract_id: cid, listing_id: l.id, tenant_id: U[tenant], owner_id: l.owner_id, title: "แอร์ไม่เย็น", detail: "ขอให้ช่างล้างแอร์/เติมน้ำยา", status: "resolved", cost_thb: 1200, resolved_at: ago(100) }, { contract_id: cid, listing_id: l.id, tenant_id: U[tenant], owner_id: l.owner_id, title: "หลอดไฟทางเดินเสีย", status: "in_progress" }]);
}
// รายการโปรดเพิ่มเติมทำใน seed.mjs แล้ว
console.log(JSON.stringify(stats, null, 1));
