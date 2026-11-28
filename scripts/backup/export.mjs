// ส่งออกข้อมูลทุกตารางใน schema public เป็น JSON + manifest (จำนวนแถว, SHA-256) — ใช้เป็นสำรองภายนอก
// ใช้: source env.sh; node scripts/backup/export.mjs ./backup-2026-11-28
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? `./backup-${new Date().toISOString().slice(0, 10)}`;
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
mkdirSync(dir, { recursive: true });
const audit = await sb.rpc("security_audit");
if (audit.error) throw audit.error;
const manifest = { at: new Date().toISOString(), tables: {}, storage: {} };
for (const t of audit.data.table_names) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(t).select("*").range(from, from + 999);
    if (error) throw new Error(`${t}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const body = JSON.stringify(rows);
  writeFileSync(join(dir, `${t}.json`), body);
  manifest.tables[t] = { rows: rows.length, sha256: createHash("sha256").update(body).digest("hex") };
}
for (const b of ["listing-media", "private-docs", "payment-slips", "brand-assets"]) {
  const names = [];
  const walk = async (prefix) => {
    const { data } = await sb.storage.from(b).list(prefix, { limit: 1000 });
    for (const f of data ?? []) { if (f.id) names.push(prefix ? `${prefix}/${f.name}` : f.name); else await walk(prefix ? `${prefix}/${f.name}` : f.name); }
  };
  await walk("");
  manifest.storage[b] = names.length;
  writeFileSync(join(dir, `storage-${b}.txt`), names.join("\n"));
}
writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(`สำรอง ${Object.keys(manifest.tables).length} ตาราง, ${Object.values(manifest.tables).reduce((s, t) => s + t.rows, 0)} แถว → ${dir}`);
