// สร้างข้อมูลเดโม: ผู้ใช้ทุกบทบาท (รหัสผ่านจาก DEMO_PASSWORD) + ประกาศ 25 รายการพร้อมรูป + รายการโปรด + บัญชีรับเงินตัวอย่าง
// ใช้: source env.sh แล้ว  node scripts/demo/seed.mjs   (รันซ้ำได้ — ข้ามของที่มีแล้ว)   ลบ: node scripts/demo/purge.mjs
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMAIN, emailOf, LISTINGS, PASSWORD, USERS } from "./data.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("ต้อง source env.sh ก่อน");
if (!PASSWORD) throw new Error("ตั้ง DEMO_PASSWORD ก่อน");
const sb = createClient(url, key, { auth: { persistSession: false } });
const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

// ───────── 1) ผู้ใช้ ─────────
const ids = {};
const { data: existing } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
for (const u of USERS) {
  const email = emailOf(u.key);
  let user = existing.users.find((x) => x.email === email);
  if (!user) {
    const c = await sb.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: u.name, demo: true } });
    user = c.data.user; if (!user) throw new Error(`create ${email}: ${c.error?.message}`);
  } else await sb.auth.admin.updateUserById(user.id, { password: PASSWORD });
  ids[u.key] = user.id;
  const roles = u.roles;
  must(await sb.from("profiles").update({ display_name: u.name, roles, active_role: roles[0], lang: "th", ...(u.identity ? { identity_verified_at: new Date().toISOString() } : {}), ...(u.agent ? { agent_verified_at: new Date().toISOString() } : {}) }).eq("id", user.id).select("id"), `profile ${u.key}`);
  if (u.admin) await sb.from("admins").upsert({ user_id: user.id });
}
console.log("users:", Object.keys(ids).length);

// ───────── 2) รูปจริงเสมือน (ตัด/ปรับโทนจากรูปต้นฉบับที่สร้างไว้) ─────────
const SRC = { house: "house.webp", condo: "condo.webp", villa: "villa.webp", hero: "hero.webp" };
const buf = Object.fromEntries(Object.entries(SRC).map(([k, f]) => [k, readFileSync(join(here, "assets", f))]));
// [แหล่ง, left, top, width, height (สัดส่วน), flip, brightness, saturation]
const VARIANTS = {
  house: [["house", 0, 0, 1, 1], ["house", 0, 0.05, 0.62, 0.85], ["house", 0.35, 0.05, 0.62, 0.85, true], ["house", 0.15, 0.2, 0.7, 0.7, false, 1.06, 1.1]],
  condo: [["condo", 0, 0, 1, 1], ["condo", 0.1, 0, 0.7, 0.85], ["condo", 0.3, 0.1, 0.7, 0.85, true], ["condo", 0.2, 0.3, 0.6, 0.6, false, 1.05, 1.08]],
  villa: [["hero", 0, 0, 1, 0.68], ["hero", 0.27, 0.38, 0.38, 0.26], ["hero", 0.18, 0.58, 0.8, 0.42], ["villa", 0, 0, 1, 1]],
};
async function render(v, thumb) {
  const [src, l, t, w, h, flip, br = 1, sat = 1] = v;
  const m = await sharp(buf[src]).metadata();
  let img = sharp(buf[src]).extract({ left: Math.round(l * m.width), top: Math.round(t * m.height), width: Math.round(w * m.width), height: Math.round(h * m.height) });
  if (flip) img = img.flop();
  img = img.resize(thumb ? 480 : 1600, thumb ? 320 : 1067, { fit: "cover", kernel: "lanczos3" }).modulate({ brightness: br, saturation: sat }).sharpen({ sigma: 0.6 });
  return img.webp({ quality: thumb ? 72 : 84 }).toBuffer();
}

// ───────── 3) ประกาศ ─────────
const daysAgo = (d) => new Date(Date.now() - d * 86_400_000).toISOString();
const plus = (d) => new Date(Date.now() + 7 * 3600_000 + d * 86_400_000).toISOString().slice(0, 10);
const FSKEY = { house: "house", condo: "condo", villa: "villa" };
let made = 0;
for (const L of LISTINGS) {
  const slug = `demo-${L.k}`;
  const { data: have } = await sb.from("listings").select("id").eq("slug", slug).maybeSingle();
  if (have) continue;
  const status = L.status ?? "published";
  const owner = ids[L.owner];
  const row = {
    slug, owner_id: owner, created_by: owner, property_type: L.type, source_type: L.src ?? "resale", status,
    title_th: L.th, title_en: L.en, description_th: `${L.th} — ทำเลดี เดินทางสะดวก สภาพพร้อมใช้ เอกสารสิทธิ์ครบ นัดชมได้ผ่านระบบ NSpace (ข้อมูลเดโม)`,
    description_en: `${L.en}. Good location, easy access, title documents complete. Book a viewing through NSpace (demo data).`,
    province: L.prov, district: L.dist, lat: L.lat ?? null, lng: L.lng ?? null, location_precision: "approx",
    usable_area_sqm: L.sqm ?? null, land_area_sqw: L.sqw ?? null, bedrooms: L.beds ?? null, bathrooms: L.baths ?? null, floors: L.floors ?? null, floor_number: L.floorNo ?? null, parking: L.parking ?? null,
    facing_deg: L.facing ?? null, facing_source: L.facing != null ? "door" : null, year_built: L.year ?? null, furnished: L.fur ?? null, tenure: L.tenure ?? null, foreign_quota: L.foreign ?? null,
    flood_risk: L.flood ?? null, noise_level: L.noise ?? null, building_condition: L.cond ?? null, monthly_fee_thb: L.fee ?? null, land_shape: L.shape ?? null, fs_flags: L.fs ?? [],
    amenities: L.type === "condo" ? ["pool", "gym", "security_24h", "cctv", "parking", "elevator"] : L.type === "pool_villa" ? ["pool", "garden", "parking", "security_24h", "sea_view"] : L.type === "house" ? ["garden", "parking", "cctv"] : [],
    published_at: ["draft", "pending_review"].includes(status) ? null : daysAgo(L.days), last_confirmed_at: daysAgo(Math.min(L.days, 20)),
    submitted_at: status === "pending_review" ? new Date().toISOString() : null,
    boost_until: L.boost ? new Date(Date.now() + L.boost * 86_400_000).toISOString() : null,
  };
  const id = must(await sb.from("listings").insert(row).select("id"), `listing ${L.k}`)[0].id;
  for (const o of L.offers) {
    const unit = o.unit ?? ({ sale: "total", leasehold: "total", rent_to_own: "month", down_transfer: "total", rent: "month", rent_short: "week", coliving: "month", space_hourly: "hour", parking: "month", land_lease: "year", sale_leaseback: "total", best_offer: "total", investor_wanted: "total" }[o.t]);
    const details = { ...(o.d ?? {}) };
    if (details.closes_on === "+30") details.closes_on = plus(30);
    must(await sb.from("listing_offers").insert({
      listing_id: id, offer_type: o.t, price_thb: o.p, price_unit: unit, negotiable: Boolean(o.neg), details,
      deposit_months: o.dep ?? null, advance_months: o.adv ?? null, min_term_months: o.minTermMonths ?? null, min_term_days: o.minDays ?? null, lease_years: o.leaseYears ?? null,
      ...(o.lic ? { license_kind: o.lic.kind, license_no: o.lic.no, license_status: "pending" } : {}), // รอเจ้าหน้าที่ตรวจจริง
    }).select("id"), `offer ${L.k}/${o.t}`);
  }
  if (L.img) {
    const vs = VARIANTS[L.img].slice(0, L.imgs ?? 4);
    for (let i = 0; i < vs.length; i++) {
      const p = `${id}/${i}.webp`, tp = `${id}/${i}-t.webp`;
      const [full, th] = await Promise.all([render(vs[i], false), render(vs[i], true)]);
      must(await sb.storage.from("listing-media").upload(p, full, { contentType: "image/webp", upsert: true }), "upload"); 
      must(await sb.storage.from("listing-media").upload(tp, th, { contentType: "image/webp", upsert: true }), "upload thumb");
      must(await sb.from("listing_media").insert({ listing_id: id, kind: "image", storage_path: p, thumb_path: tp, sort_order: i, is_cover: i === 0 }).select("id"), "media");
    }
  }
  made++;
}
console.log("listings created:", made);

// ───────── 4) รายการโปรด + ตั้งค่าเดโม ─────────
const { data: pubs } = await sb.from("listings").select("id, slug").like("slug", "demo-%").eq("status", "published");
const favs = [];
const buyers = ["buyer1", "buyer2", "buyer3", "buyer4", "tenant1", "tenant2", "investor1"];
(pubs ?? []).forEach((l, i) => { for (const b of buyers.slice(0, 2 + (i % 3))) favs.push({ user_id: ids[b], listing_id: l.id }); });
if (favs.length) must(await sb.from("favorites").upsert(favs, { onConflict: "user_id,listing_id", ignoreDuplicates: true }).select("listing_id"), "favorites");
console.log("favorites rows ~", favs.length);
// บัญชีรับเงินตัวอย่างสำหรับ QR (ไม่ใช่เลขจริง) + เปิดขายรายงานฮวงจุ้ย/แพ็กเกจเพื่อสาธิต
must(await sb.from("platform_settings").update({ payment: { promptpay_id: "0800000000", account_name: "NSpace DEMO (บัญชีตัวอย่าง)" } }).eq("id", 1).select("id"), "payment target");
must(await sb.from("price_list").update({ active: true }).in("code", ["fs_report", "fs_pack5"]).select("code"), "prices");
console.log("done. domain:", DOMAIN);
