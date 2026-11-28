import { createClient } from "@supabase/supabase-js";

/** ล้างข้อมูลทดสอบที่ค้างจากการรันที่ล้มกลางคัน (timeout ข้ามบล็อก finally): ผู้ใช้ qa+*@nspace.live, ประกาศ/ไฟล์ของพวกเขา, ประกาศชื่อ "QA…" */
export default async function cleanup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return;
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data: users } = await sb.auth.admin.listUsers({ page: 1, perPage: 500 });
  const qa = (users?.users ?? []).filter((u) => /^qa\+.*@nspace\.live$/.test(u.email ?? "") || /^probe\+/.test(u.email ?? ""));
  const { data: titled } = await sb.from("listings").select("id").like("title_th", "QA%");
  const ids = new Set<string>((titled ?? []).map((l) => l.id));
  for (const u of qa) {
    const { data } = await sb.from("listings").select("id").eq("owner_id", u.id);
    for (const l of data ?? []) ids.add(l.id);
  }
  for (const u of qa) {
    await sb.from("contracts").delete().or(`owner_id.eq.${u.id},tenant_id.eq.${u.id}`);
    await sb.from("consultations").delete().or(`expert_id.eq.${u.id},client_id.eq.${u.id}`);
  }
  if (ids.size) await sb.from("contracts").delete().in("listing_id", [...ids]);
  for (const id of ids) {
    const { data: files } = await sb.storage.from("listing-media").list(id);
    if (files?.length) await sb.storage.from("listing-media").remove(files.map((f) => `${id}/${f.name}`));
  }
  if (ids.size) await sb.from("listings").delete().in("id", [...ids]);
  for (const u of qa) {
    await sb.from("admins").delete().eq("user_id", u.id);
    await sb.auth.admin.deleteUser(u.id);
  }
  // ตั้งค่าที่ทดสอบอาจเปลี่ยนค้างไว้ → คืนค่าเริ่มต้น
  await sb.from("platform_settings").update({ flags: {}, legal: {}, brand: {} }).eq("id", 1);
  await sb.from("feng_shui_provider").update({ provider: "builtin", mode: "off", endpoint: null, key_enc: null, daily_quota_per_user: 20, cache_hours: 168 }).eq("id", 1);
}
