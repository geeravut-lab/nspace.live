// ข้อมูลทดลองของบริการ (เฟส 12-F) — ผู้ให้บริการนำร่อง 3 ราย + เอกสารตัวอย่างที่ "ตรวจแล้วโดยเจ้าหน้าที่เดโม" + ราคา/ตัวเลือกเสริมตัวอย่าง + พันธมิตรตัวอย่าง + ใบงานตัวอย่าง
// ทุกอย่างอยู่ในโหมด "ทดลอง" (เฉพาะผู้ทดลอง) — ลูกค้าทั่วไปไม่เห็น · ราคา/ชื่อ/เอกสารเป็นตัวอย่างทั้งหมด ไม่ใช่ข้อมูลจริง
// ใช้: source env.sh แล้ว  node scripts/demo/seed-services.mjs   (รันซ้ำได้)   ลบ: node scripts/demo/purge.mjs --yes
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { emailOf, PASSWORD as ENV_PASSWORD, USERS } from "./data.mjs";
// รหัสผ่านของผู้ให้บริการเดโมใหม่: ใช้ DEMO_PASSWORD ถ้ามี ไม่งั้นสุ่มให้และพิมพ์ครั้งเดียวตอนท้าย (ไม่เก็บใน repo; ผู้ใช้เดโมเดิมไม่ถูกแตะ)
const PASSWORD = process.env.DEMO_PROVIDER_PASSWORD || ENV_PASSWORD;   // รหัสผ่านผู้ให้บริการเดโม: ตั้งผ่านตัวแปรสภาพแวดล้อมเท่านั้น (ไม่เก็บรหัสใน repo)
if (!PASSWORD) throw new Error("ตั้ง DEMO_PROVIDER_PASSWORD (หรือ DEMO_PASSWORD) ก่อน");

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
// ระดับการมองเห็นของบริการเดโม: ค่าเริ่มต้น public (เจ้าของสั่งให้ลูกค้าทั่วไปเห็นทั้งหมดระหว่างยังไม่เปิดตัว) — ตั้ง DEMO_AUDIENCE=pilot เพื่อจำกัดเฉพาะผู้ทดลอง
const AUD = process.env.DEMO_AUDIENCE === "pilot" ? "pilot" : "public";
const must = (r, w) => { if (r.error) throw new Error(`${w}: ${r.error.message}`); return r.data; };
const { data: all } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
const idOf = {};
for (const u of USERS) {
  const email = emailOf(u.key);
  let user = all.users.find((x) => x.email === email);
  if (!user && u.key.startsWith("provider")) {
    const c = await sb.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: u.name, demo: true } });
    user = c.data.user; if (!user) throw new Error(`create ${email}: ${c.error?.message}`);
    must(await sb.from("profiles").update({ display_name: u.name, roles: u.roles, active_role: u.roles[0], lang: "th" }).eq("id", user.id).select("id"), "profile");
  }
  if (user) idOf[u.key] = user.id;
}
for (const k of ["staff", "admin", "buyer1", "buyer2", "tenant1", ...Array.from({ length: 9 }, (_, i) => `provider${i + 1}`)]) if (!idOf[k]) throw new Error(`ไม่พบผู้ใช้เดโม ${k} — รัน scripts/demo/seed.mjs ก่อน`);

// ───────── 1) ผู้ให้บริการ + เอกสารตัวอย่าง (ตรวจโดย demo.staff ซึ่งไม่ใช่เจ้าของบัญชี) ─────────
const png = (label) => sharp({ create: { width: 640, height: 400, channels: 3, background: "#e8eef2" } }).composite([{ input: Buffer.from(`<svg width="640" height="400" xmlns="http://www.w3.org/2000/svg"><text x="320" y="190" font-size="40" text-anchor="middle" fill="#0b1f2f" font-family="sans-serif">DEMO</text><text x="320" y="240" font-size="22" text-anchor="middle" fill="#5b6670" font-family="sans-serif">${label}</text></svg>`) }]).png().toBuffer();
const today = new Date().toISOString().slice(0, 10), nextYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
const WIDE = ["bangkok", "nonthaburi", "pathum_thani", "samut_prakan", "samut_sakhon", "nakhon_pathom", "chon_buri", "rayong", "chiang_mai", "phuket", "khon_kaen", "prachuap_khiri_khan"];
const PROV = [
  { key: "provider1", name: "[DEMO] ทีมตรวจบ้าน NSpace", kind: "company", is_house: true, provinces: ["bangkok", "nonthaburi", "pathum_thani"], codes: ["inspect_property", "inspect_handover"], bio: "ทีมตรวจสภาพบ้าน/คอนโดของ NSpace (ข้อมูลตัวอย่างสำหรับทดลองระบบ)" },
  { key: "provider2", name: "[DEMO] วิศวกรอิสระ คุณสมชาย", kind: "individual", is_house: false, provinces: ["bangkok", "nonthaburi"], codes: ["inspect_property"], bio: "วิศวกรโยธาอิสระ รับตรวจโครงสร้างและรอยร้าว (ข้อมูลตัวอย่าง)" },
  { key: "provider3", name: "[DEMO] คลีนนิ่งเซอร์วิส", kind: "company", is_house: false, provinces: ["bangkok", "nonthaburi", "samut_prakan"], codes: ["move_in_clean"], bio: "ทีมทำความสะอาดหลังรีโนเวต/ก่อนเข้าอยู่ (ข้อมูลตัวอย่าง)" },
  { key: "provider4", name: "[DEMO] สำนักงานกฎหมายตัวอย่าง", kind: "company", is_house: false, provinces: WIDE, codes: ["legal_dd", "contract_review", "transfer_agent", "foreign_buyer_pack"], bio: "ทนายความและตัวแทนดำเนินการโอน (ข้อมูลตัวอย่าง)" },
  { key: "provider5", name: "[DEMO] ที่ปรึกษาภาษีและแปลเอกสาร", kind: "company", is_house: false, provinces: WIDE, codes: ["tax_advice", "translation"], bio: "นักบัญชี/ที่ปรึกษาภาษี และนักแปลรับรองเอกสาร (ข้อมูลตัวอย่าง)" },
  { key: "provider6", name: "[DEMO] ผู้ประเมิน รังวัด และสำรวจ", kind: "company", is_house: false, provinces: WIDE, codes: ["appraisal", "land_survey", "flood_risk", "repair_estimate", "proxy_visit", "tenant_screening"], bio: "ผู้ประเมินราคา ผู้รังวัด และทีมลงพื้นที่แทนผู้ซื้อ (ข้อมูลตัวอย่าง)" },
  { key: "provider7", name: "[DEMO] สถาปนิก-ผู้รับเหมา", kind: "company", is_house: false, provinces: WIDE, codes: ["renovation", "landscape", "land_fill", "interior_design", "extension_build", "roof_waterproof", "paint_floor", "mep_upgrade", "solar", "ev_charger", "cctv_smart", "pool_build", "fence_gate", "demolition", "presale_makeover", "furnish_to_rent", "fengshui_adjust"], bio: "สถาปนิก วิศวกร และผู้รับเหมาครบวงจร (ข้อมูลตัวอย่าง)" },
  { key: "provider8", name: "[DEMO] ดูแลบ้านครบวงจร", kind: "company", is_house: false, provinces: WIDE, codes: ["pool_care", "garden_care", "aircon_care", "pest_control", "housekeeping", "home_checkup", "vacant_watch", "handyman", "assembly", "moving", "move_in_concierge", "rental_mgmt"], bio: "ทีมดูแลบ้านรายครั้ง/รายเดือน ช่าง และย้ายบ้าน (ข้อมูลตัวอย่าง)" },
  { key: "provider9", name: "[DEMO] สตูดิโอภาพและจัดบ้าน", kind: "team", is_house: false, provinces: WIDE, codes: ["photo_drone", "staging", "housewarming"], bio: "ช่างภาพ/โดรน 360° และสไตลิสต์จัดบ้าน-พิธีขึ้นบ้านใหม่ (ข้อมูลตัวอย่าง)" },
];
const pid = {};
for (const P of PROV) {
  const owner = idOf[P.key];
  let { data: row } = await sb.from("service_providers").select("id").eq("owner_user", owner).maybeSingle();
  if (!row) row = must(await sb.from("service_providers").insert({ owner_user: owner, name: P.name, kind: P.kind, is_house: P.is_house, status: "approved", provinces: P.provinces, service_codes: P.codes, bio: P.bio, reviewed_by: idOf.staff, reviewed_at: new Date().toISOString() }).select("id"), "provider")[0];
  pid[P.key] = row.id;
  const have = (await sb.from("provider_credentials").select("kind").eq("provider_id", row.id)).data ?? [];
  const kinds = P.kind === "individual" ? ["id_card", "license", "insurance"] : ["company_reg", "license", "insurance"];
  for (const kind of kinds) {
    if (have.some((h) => h.kind === kind)) continue;
    const path = `${row.id}/demo-${kind}.png`;
    must({ error: (await sb.storage.from("provider-docs").upload(path, await png(`${kind} · ตัวอย่าง`), { contentType: "image/png", upsert: true })).error }, "upload");
    must(await sb.from("provider_credentials").insert({ provider_id: row.id, kind, label: `DEMO ${kind}`, storage_path: path, status: "verified", expires_on: nextYear, review_note: "เอกสารตัวอย่างสำหรับทดลองระบบ", reviewed_by: idOf.staff, reviewed_at: new Date().toISOString() }).select("id"), "cred");
  }
  const { data: prof } = await sb.from("profiles").select("roles").eq("id", owner).single();
  if (!prof.roles.includes("provider")) await sb.from("profiles").update({ roles: [...prof.roles, "provider"] }).eq("id", owner);
}

// ───────── 2) แค็ตตาล็อกตัวอย่าง (โหมดทดลอง) ─────────
const TYPES = {
  inspect_property: { price_mode: "fixed", base_price: 6500, fee_pct: 20, warranty_days: 0, options: [
    { code: "structural_eng", th: "วิศวกรโครงสร้างตรวจรอยร้าว", en: "Structural engineer crack check", price: 3500 }, { code: "termite", th: "ตรวจปลวก", en: "Termite inspection", price: 1500 },
    { code: "thermal_cam", th: "กล้องถ่ายภาพความร้อน", en: "Thermal camera", price: 2500 }, { code: "mep_deep", th: "ตรวจระบบไฟ-น้ำเชิงลึก", en: "In-depth electrical and plumbing check", price: 2000 }] },
  inspect_handover: { price_mode: "per_sqm", base_price: 45, fee_pct: 20, warranty_days: 60, options: [{ code: "extra_recheck", th: "ตรวจซ้ำเพิ่ม 1 ครั้ง", en: "One extra re-check", price: 1800 }] },
  move_in_clean: { price_mode: "per_sqm", base_price: 80, fee_pct: 20, warranty_days: 7, options: [
    { code: "aircon_2", th: "ล้างแอร์ 2 เครื่อง", en: "Clean 2 air-con units", price: 1600 }, { code: "floor_polish", th: "ขัดเคลือบพื้น", en: "Floor polishing", price: 2400 }, { code: "window_ext", th: "เช็ดกระจกภายนอก", en: "Exterior window cleaning", price: 1200 }] },
};
// บริการที่เหลือทั้งหมด: ราคาประเมินตัวอย่าง (ไม่ใช่ราคาตลาดที่ตรวจสอบแล้ว) — ชนิดโปรเจกต์ใช้ "ขอใบเสนอราคา" จึงไม่ต้องมีราคา
const opt = (code, th, en, price) => ({ code, th, en, price });
Object.assign(TYPES, {
  legal_dd: { price_mode: "fixed", base_price: 9500, options: [opt("juristic", "ตรวจนิติบุคคลอาคารชุด", "Condo juristic-person check", 2500)] },
  proxy_visit: { price_mode: "fixed", base_price: 3500, options: [opt("night", "ไปดูช่วงกลางคืนเพิ่ม", "Add a night visit", 1000), opt("video4k", "วิดีโอ 4K", "4K video", 1500)] },
  repair_estimate: { price_mode: "fixed", base_price: 4500, options: [opt("boq", "BOQ ละเอียด (ไฟล์)", "Detailed BOQ file", 2500)] },
  appraisal: { price_mode: "fixed", base_price: 12000, options: [] },
  land_survey: { price_mode: "fixed", base_price: 15000, options: [opt("soil", "ทดสอบดิน", "Soil test", 6000)] },
  flood_risk: { price_mode: "fixed", base_price: 5500, options: [] },
  contract_review: { price_mode: "fixed", base_price: 7500, options: [opt("draft", "ร่างสัญญาฉบับใหม่", "Draft a new contract", 5000)] },
  translation: { price_mode: "per_unit", base_price: 450, unit_th: "หน้า", unit_en: "page", options: [opt("cert", "หนังสือรับรองคำแปล", "Certificate of translation", 500)] },
  tax_advice: { price_mode: "fixed", base_price: 3500, options: [] },
  photo_drone: { price_mode: "fixed", base_price: 6900, options: [opt("drone", "ถ่ายโดรน", "Drone shots", 3500), opt("tour360", "ทัวร์ 360°", "360° tour", 4500), opt("video", "วิดีโอพาชม", "Walkthrough video", 5500)] },
  transfer_agent: { price_mode: "fixed", base_price: 12000, options: [] },
  assembly: { price_mode: "per_unit", base_price: 350, unit_th: "ชิ้น", unit_en: "item", options: [] },
  move_in_concierge: { price_mode: "fixed", base_price: 4900, options: [] },
  housewarming: { price_mode: "fixed", base_price: 15900, options: [opt("shrine", "ศาลพระภูมิ", "Spirit house", 8000)] },
  moving: { price_mode: "fixed", base_price: 8500, options: [opt("packing", "แพ็กของให้", "Packing service", 3500)] },
  handyman: { price_mode: "per_unit", base_price: 600, unit_th: "ชั่วโมง", unit_en: "hour", options: [] },
  staging: { price_mode: "fixed", base_price: 19000, options: [] },
  tenant_screening: { price_mode: "fixed", base_price: 1500, options: [] },
  pool_care: { price_mode: "fixed", base_price: 3200, visits: 4, visit_every_days: 7, options: [] },
  garden_care: { price_mode: "fixed", base_price: 2800, visits: 4, visit_every_days: 7, options: [] },
  aircon_care: { price_mode: "per_unit", base_price: 700, unit_th: "เครื่อง", unit_en: "unit", options: [] },
  pest_control: { price_mode: "fixed", base_price: 3900, visits: 4, visit_every_days: 90, options: [] },
  housekeeping: { price_mode: "fixed", base_price: 2400, visits: 4, visit_every_days: 7, options: [] },
  home_checkup: { price_mode: "fixed", base_price: 4500, options: [] },
  vacant_watch: { price_mode: "fixed", base_price: 2000, visits: 4, visit_every_days: 7, options: [] },
  rental_mgmt: { price_mode: "fixed", base_price: 3000, options: [opt("find_tenant", "หาผู้เช่าใหม่", "Find a new tenant", 8000), opt("check_in", "ตรวจเข้า (ส่งมอบห้อง)", "Check-in inspection", 1500), opt("check_out", "ตรวจออก (รับคืนห้อง)", "Check-out inspection", 1500)] },
});
for (const [code, v] of Object.entries(TYPES)) must(await sb.from("service_types").update({ ...v, audience: AUD, active: true, is_demo: true }).eq("code", code).select("code"), `type ${code}`);

// ประเภทที่เหลือ (โปรเจกต์ ฯลฯ) ที่ยังไม่ได้เปิด → เปิดเป็นโหมดทดลอง (ไม่แตะบริการสาธารณะ 3 อย่างเดิม)
const rest = must(await sb.from("service_types").select("code, flow, active, audience").not("flow", "eq", "referral").not("code", "in", "(renovation,landscape,land_fill)"), "types");
for (const r of rest) must(await sb.from("service_types").update({ audience: AUD, active: true, is_demo: true }).eq("code", r.code).select("code"), `activate ${r.code}`);

// ───────── 3) พันธมิตรตัวอย่าง + บริการส่งต่อ (โหมดทดลอง) ─────────
const PARTNERS = [
  { kind: "loan", name: "[DEMO] ธนาคารตัวอย่าง เอ", commission_pct: 0.5, terms_note: "ตัวอย่าง: ค่าตอบแทน 0.5% ของวงเงินที่อนุมัติ (ไม่ใช่ข้อตกลงจริง)" },
  { kind: "loan", name: "[DEMO] ธนาคารตัวอย่าง บี", commission_pct: 0.4, terms_note: "ตัวอย่าง: ค่าตอบแทน 0.4% ของวงเงินที่อนุมัติ (ไม่ใช่ข้อตกลงจริง)" },
  { kind: "insurance", name: "[DEMO] โบรกเกอร์ประกันตัวอย่าง", commission_pct: 10, terms_note: "ตัวอย่าง: ส่วนแบ่ง 10% ของเบี้ยปีแรก (ไม่ใช่ข้อตกลงจริง)" },
];
for (const P of PARTNERS) {
  const { data: have } = await sb.from("referral_partners").select("id").eq("name", P.name).maybeSingle();
  if (!have) must(await sb.from("referral_partners").insert({ ...P, active: true, is_demo: true }).select("id"), "partner");
}
for (const code of ["loan_referral", "insurance_referral"]) must(await sb.from("service_types").update({ audience: AUD, active: true, is_demo: true }).eq("code", code).select("code"), `type ${code}`);

// ───────── 4) ผู้ทดลอง ─────────
for (const k of ["buyer1", "buyer2", "tenant1", "owner1"]) if (idOf[k] || (all.users.find((x) => x.email === emailOf(k)))) {
  const id = idOf[k] ?? all.users.find((x) => x.email === emailOf(k)).id;
  must(await sb.from("service_pilot_users").upsert({ user_id: id, added_by: idOf.admin }, { onConflict: "user_id" }).select("user_id"), "pilot");
}

// ───────── 5) ใบงานตัวอย่าง: รายงานตรวจที่ส่งมอบแล้ว (ดูแดชบอร์ด) + คำขอทำความสะอาดที่รอจับคู่ ─────────
const TITLE = "[ตัวอย่าง] ตรวจสภาพก่อนซื้อ — บ้านเดี่ยว ปากเกร็ด";
const { data: exist } = await sb.from("service_orders").select("id").eq("customer_id", idOf.buyer1).eq("title", TITLE).maybeSingle();
if (!exist) {
  const body = "DEMO CONTRACT";
  const o = must(await sb.from("service_orders").insert({
    customer_id: idOf.buyer1, provider_id: pid.provider1, service_code: "inspect_property", title: TITLE, province: "nonthaburi", address: "ปากเกร็ด นนทบุรี (ตัวอย่าง)", status: "ready_for_inspection",
    total_thb: 6500, fee_pct: 20, fee_thb: 1300, deposit_pct: 100, progress_pct: 0, handover_pct: 0, retention_pct: 0, warranty_days: 0, min_photos: 3, progress: 100,
    contract_body: body, contract_sha256: createHash("sha256").update(body).digest("hex"), signed_name: "คุณกิตติ (เดโม)", signed_at: new Date().toISOString(),
    start_date: today, end_date: today, started_at: new Date().toISOString(), ready_at: new Date().toISOString(), matched_by: idOf.staff, matched_at: new Date().toISOString(),
  }).select("id"), "order")[0].id;
  await sb.from("service_milestones").insert({ order_id: o, seq: 1, kind: "deposit", label: "deposit", pct: 100, amount_thb: 6500, status: "paid", paid_at: new Date().toISOString() });
  await sb.from("service_phases").insert([{ order_id: o, seq: 1, title: "ตรวจหน้างาน", weight: 70, planned_start: today, planned_end: today, status: "done" }, { order_id: o, seq: 2, title: "จัดทำรายงาน", weight: 30, planned_start: today, planned_end: today, status: "done" }]);
  const { data: t } = await sb.from("service_types").select("checklist").eq("code", "inspect_property").single();
  const sev = ["ok", "minor", "ok", "major", "ok", "critical", "ok", "minor", "ok", "ok"];
  const titles = ["ผนังและเพดานเรียบร้อย", "พบรอยแตกร้าวเล็กที่พื้นห้องนอน", "หลังคาไม่พบรอยรั่ว", "พบรอยรั่วซึมใต้อ่างล้างหน้า", "ระบบไฟปกติ", "รอยร้าวแนวทแยงที่ผนังครัว (ควรให้วิศวกรประเมิน)", "ประตู-หน้าต่างปกติ", "ซีลยางหน้าต่างเสื่อมสภาพ", "ปลวก: ไม่พบร่องรอย", "รั้วและระบายน้ำปกติ"];
  const cost = [null, [800, 1500], null, [2500, 6000], null, [15000, 40000], null, [600, 1200], null, null];
  const fs = (t.checklist).map((c, i) => ({ order_id: o, seq: i + 1, section: c.th, severity: sev[i], title: titles[i], detail: sev[i] === "ok" ? null : "ข้อมูลตัวอย่างสำหรับทดลองระบบ", cost_min: cost[i]?.[0] ?? null, cost_max: cost[i]?.[1] ?? null }));
  const ins = must(await sb.from("service_findings").insert(fs).select("id, severity"), "findings");
  const pen = { ok: 0, minor: 2, major: 7, critical: 15 };
  const lo = cost.reduce((s, c) => s + (c ? c[0] : 0), 0), hi = cost.reduce((s, c) => s + (c ? c[1] : 0), 0);
  await sb.from("service_reports").insert({ order_id: o, summary: "โดยรวมสภาพพอใช้ มีรอยร้าวที่ผนังครัวและรอยรั่วซึมใต้อ่างล้างหน้าที่ควรแก้ก่อนโอน (รายงานตัวอย่างสำหรับทดลองระบบ)", score: 100 - ins.reduce((s, f) => s + pen[f.severity], 0), repair_min: lo, repair_max: hi, created_by: idOf.provider1 });
  const crit = ins.find((f) => f.severity === "critical");
  const path = `${o}/demo-crack.webp`;
  const img = await sharp({ create: { width: 800, height: 520, channels: 3, background: "#b9a58d" } }).composite([{ input: Buffer.from(`<svg width="800" height="520" xmlns="http://www.w3.org/2000/svg"><path d="M120 60 L380 260 L330 330 L640 470" stroke="#3a2f26" stroke-width="7" fill="none"/><text x="400" y="505" font-size="26" text-anchor="middle" fill="#3a2f26" font-family="sans-serif">DEMO crack photo</text></svg>`) }]).webp().toBuffer();
  await sb.storage.from("service-media").upload(path, img, { contentType: "image/webp", upsert: true });
  await sb.from("service_media").insert({ order_id: o, kind: "finding", ref_id: crit.id, storage_path: path, caption: "ตัวอย่างรูปหลักฐาน", uploaded_by: idOf.provider1 });
  await sb.from("service_logs").insert({ order_id: o, log_date: today, author_id: idOf.provider1, summary: "ตรวจครบทุกหัวข้อ ถ่ายรูปหลักฐานแล้ว (ตัวอย่าง)", progress_pct: 100, tasks: [] });
}
const T2 = "[ตัวอย่าง] ทำความสะอาดหลังรีโนเวต — คอนโด 45 ตร.ม.";
const { data: e2 } = await sb.from("service_orders").select("id").eq("customer_id", idOf.buyer2).eq("title", T2).maybeSingle();
if (!e2) must(await sb.from("service_orders").insert({ customer_id: idOf.buyer2, service_code: "move_in_clean", title: T2, province: "bangkok", area_sqm: 45, total_thb: 3600, status: "requested" }).select("id"), "order2");
console.log("ตั้งค่าบริการเดโมเพิ่ม:", rest.length, "บริการ");
console.log("ok: providers", Object.keys(pid).length, "· pilot services:", Object.keys(TYPES).join(", "), "+ loan_referral, insurance_referral");
