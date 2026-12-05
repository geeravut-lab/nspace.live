import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
    const { data: prov } = await sb.from("service_providers").select("id").eq("owner_user", u.id);
    const { data: o1 } = await sb.from("service_orders").select("id").eq("customer_id", u.id);
    const { data: o2 } = prov?.length ? await sb.from("service_orders").select("id").in("provider_id", prov.map((p) => p.id)) : { data: [] };
    for (const o of [...(o1 ?? []), ...(o2 ?? [])]) {
      const { data: files } = await sb.storage.from("service-media").list(o.id, { limit: 1000 });
      if (files?.length) await sb.storage.from("service-media").remove(files.map((f) => `${o.id}/${f.name}`));
      await sb.from("service_orders").delete().eq("id", o.id);
    }
    for (const p of prov ?? []) {
      const { data: files } = await sb.storage.from("provider-docs").list(p.id, { limit: 100 });
      if (files?.length) await sb.storage.from("provider-docs").remove(files.map((f) => `${p.id}/${f.name}`));
      await sb.from("service_providers").delete().eq("id", p.id);
    }
  }
  for (const u of qa) {
    const { data: dls } = await sb.from("deals").select("id, payment_id").or(`owner_id.eq.${u.id},buyer_id.eq.${u.id}`);
    for (const d of dls ?? []) {
      const { data: files } = await sb.storage.from("deal-evidence").list(d.id, { limit: 100 });
      if (files?.length) await sb.storage.from("deal-evidence").remove(files.map((f) => `${d.id}/${f.name}`));
      await sb.from("deals").delete().eq("id", d.id);
      if (d.payment_id) await sb.from("payments").delete().eq("id", d.payment_id);
    }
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
  await sb.from("listing_embeddings").delete().eq("model", "test-fake");   // เวกเตอร์จำลองของเทสต์ (ถ้ารอบก่อนล้มกลางคัน)
  await syncConfigSnapshot(sb);
}

/** การตั้งค่าจริงของแอดมิน (แพลตฟอร์ม/AI/LINE/แผนที่/TAKRA/ฮวงจุ้ย) ต้องไม่ถูกเทสต์รีเซ็ต:
 *  รอบแรก (setup) เก็บสำเนา → รอบสอง (teardown) คืนค่าเดิม · ถ้ารอบก่อนล้มกลางคัน (สำเนาค้างอยู่) รอบถัดไปจะคืนค่าเดิมก่อนเก็บสำเนาใหม่ */
const SNAP = join(tmpdir(), "nspace-e2e-config-snapshot.json");
const CONFIG_TABLES = ["platform_settings", "feng_shui_provider", "ai_settings", "line_settings", "places_settings", "takra_settings"];
async function syncConfigSnapshot(sb: ReturnType<typeof createClient>) {
  if (existsSync(SNAP)) {
    const saved = JSON.parse(readFileSync(SNAP, "utf8")) as Record<string, Record<string, unknown> | null>;
    for (const t of CONFIG_TABLES) {
      const row = saved[t];
      if (!row) continue;
      const { id, ...rest } = row;
      void id;
      const r = await sb.from(t).update(rest).eq("id", 1).select("id");
      if (r.error) console.error(`[e2e] restore ${t} failed:`, r.error.message);
    }
    unlinkSync(SNAP);
    return;
  }
  const snap: Record<string, unknown> = {};
  for (const t of CONFIG_TABLES) snap[t] = (await sb.from(t).select("*").eq("id", 1).maybeSingle()).data ?? null;
  writeFileSync(SNAP, JSON.stringify(snap));
}
