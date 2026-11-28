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
