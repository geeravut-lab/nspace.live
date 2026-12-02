// ลบข้อมูลเดโมทั้งหมดก่อน go-live: ผู้ใช้ @demo.nspace.live + ประกาศ/ไฟล์/สัญญา/นัดซินแส ของพวกเขา + คืนค่าราคา/บัญชีรับเงิน
// ใช้: source env.sh แล้ว  node scripts/demo/purge.mjs --yes
// หมายเหตุ: audit_log เป็น append-only (แก้/ลบไม่ได้) จึงคงอยู่ — ลบได้ด้วยสคริปต์ล้างก่อนเปิดตัวของเจ้าของเท่านั้น
import { createClient } from "@supabase/supabase-js";
import { DOMAIN } from "./data.mjs";
if (!process.argv.includes("--yes")) { console.log("ใส่ --yes เพื่อยืนยันการลบ"); process.exit(1); }
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const { data } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
const users = data.users.filter((u) => (u.email ?? "").endsWith(`@${DOMAIN}`));
const ids = users.map((u) => u.id);
if (ids.length) {
  // บริการ (12-F): ใบงาน/ผู้ให้บริการ/รายการจ่าย/ส่งต่อพันธมิตรของผู้ใช้เดโม
  const idl = ids.join(",");
  const { data: provs } = await sb.from("service_providers").select("id").in("owner_user", ids);
  const pids = (provs ?? []).map((p) => p.id);
  const { data: os } = await sb.from("service_orders").select("id").or(`customer_id.in.(${idl})${pids.length ? `,provider_id.in.(${pids.join(",")})` : ""}`);
  const oids = (os ?? []).map((o) => o.id);
  for (const id of oids) for (const b of ["service-media", "service-deliverables"]) { const { data: f } = await sb.storage.from(b).list(id); if (f?.length) await sb.storage.from(b).remove(f.map((x) => `${id}/${x.name}`)); }
  if (oids.length) { await sb.from("service_payouts").delete().in("order_id", oids); await sb.from("service_orders").delete().in("id", oids); }
  for (const p of pids) { const { data: f } = await sb.storage.from("provider-docs").list(p); if (f?.length) await sb.storage.from("provider-docs").remove(f.map((x) => `${p}/${x.name}`)); }
  if (pids.length) await sb.from("service_providers").delete().in("id", pids);
  await sb.from("service_referrals").delete().in("user_id", ids);
  await sb.from("referral_partners").delete().eq("is_demo", true);
  await sb.from("service_pilot_users").delete().in("user_id", ids);
  // คืนแค็ตตาล็อกที่ตั้งเป็นราคา/โหมดทดลองตัวอย่างทั้งหมด (เฉพาะแถวที่ยังเป็นข้อมูลเดโม is_demo — แถวที่แอดมินแก้ในหน้าแค็ตตาล็อกแล้วจะไม่ถูกแตะ)
  const KEEP_ACTIVE = ["renovation", "landscape", "land_fill"];
  const { data: pilots } = await sb.from("service_types").select("code").eq("is_demo", true);
  for (const { code } of pilots ?? []) {
    const reset = { is_demo: false, audience: "public", price_mode: "quote", base_price: null, options: [], unit_th: null, unit_en: null, warranty_days: ["renovation", "landscape"].includes(code) ? 365 : 90, visits: ["pool_care", "garden_care", "housekeeping", "vacant_watch"].includes(code) ? 4 : 1, visit_every_days: code === "rental_mgmt" ? 30 : ["aircon_care", "pest_control"].includes(code) ? 1 : 7 };
    await sb.from("service_types").update(KEEP_ACTIVE.includes(code) ? { audience: "public", is_demo: false } : { ...reset, active: false }).eq("code", code);
  }
  await sb.from("contracts").delete().or(`owner_id.in.(${ids.join(",")}),tenant_id.in.(${ids.join(",")})`);
  await sb.from("consultations").delete().or(`expert_id.in.(${ids.join(",")}),client_id.in.(${ids.join(",")})`);
  const { data: ls } = await sb.from("listings").select("id").in("owner_id", ids);
  for (const l of ls ?? []) {
    const { data: files } = await sb.storage.from("listing-media").list(l.id);
    if (files?.length) await sb.storage.from("listing-media").remove(files.map((f) => `${l.id}/${f.name}`));
  }
  if (ls?.length) await sb.from("listings").delete().in("id", ls.map((l) => l.id));
  for (const id of ids) {
    for (const b of ["payment-slips", "private-docs"]) {
      const { data: top } = await sb.storage.from(b).list(id);
      for (const f of top ?? []) { const { data: sub } = await sb.storage.from(b).list(`${id}/${f.name}`); if (sub?.length) await sb.storage.from(b).remove(sub.map((s) => `${id}/${f.name}/${s.name}`)); }
    }
    await sb.from("admins").delete().eq("user_id", id);
    await sb.auth.admin.deleteUser(id);
  }
}
await sb.from("platform_settings").update({ payment: {} }).eq("id", 1);
await sb.from("price_list").update({ active: false }).in("code", ["fs_report", "fs_pack5", "fs_family"]);
console.log("ลบผู้ใช้เดโม:", ids.length);
