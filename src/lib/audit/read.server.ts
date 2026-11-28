import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { AUDIT_KINDS } from "./audit";
import { bangkokRange, type AuditFilter } from "./query";

export type AuditRow = { id: number; at: string; source: string; actor_id: string | null; actor_role: string | null; action: string; entity: string; entity_id: string | null; detail: Record<string, unknown> };
const COLS = "id, at, source, actor_id, actor_role, action, entity, entity_id, detail";

function apply<T extends { gte: (c: string, v: string) => T; lt: (c: string, v: string) => T; eq: (c: string, v: string | number) => T; like: (c: string, v: string) => T }>(q: T, f: AuditFilter): T {
  const r = bangkokRange(f.from, f.to);
  if (r.gte) q = q.gte("at", r.gte);
  if (r.lt) q = q.lt("at", r.lt);
  if (f.actor) q = q.eq("actor_id", f.actor);
  if (f.role) q = q.eq("actor_role", f.role);
  if (f.entity) q = q.eq("entity", f.entity);
  if (f.action) q = q.eq("action", f.action);
  else if (f.group) q = f.group === "db" ? q.eq("source", "db") : q.like("action", `${f.group}.%`);
  return q;
}

/** cursor ด้วย id (ตารางโตเร็ว ไม่ใช้ offset) */
export async function readAudit(f: AuditFilter, limit = 50): Promise<{ rows: AuditRow[]; next: number | null }> {
  let q = supabaseAdmin().from("audit_log").select(COLS).order("id", { ascending: false }).limit(limit + 1);
  q = apply(q, f);
  if (f.before) q = q.lt("id", f.before);
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as AuditRow[];
  const more = rows.length > limit;
  const page = more ? rows.slice(0, limit) : rows;
  return { rows: page, next: more ? page[page.length - 1].id : null };
}

export async function readAuditForCsv(f: AuditFilter, max = 5000): Promise<AuditRow[]> {
  let q = supabaseAdmin().from("audit_log").select(COLS).order("id", { ascending: false }).limit(max);
  q = apply(q, { ...f, before: undefined });
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as AuditRow[];
}

/** กลุ่ม = AUDIT_KINDS + กลุ่มที่ "เคยเห็น" ในบันทึกล่าสุด → กลุ่มใหม่โผล่ให้ปิดได้เอง */
export async function loadKinds(): Promise<string[]> {
  const set = new Set<string>(AUDIT_KINDS);
  const { data } = await supabaseAdmin().from("audit_log").select("action, source").order("id", { ascending: false }).limit(3000);
  for (const r of (data ?? []) as { action: string; source: string }[]) set.add(r.source === "db" ? "db" : r.action.split(".")[0]);
  return [...set].filter((k) => /^[a-z][a-z0-9_]*$/.test(k)).sort((a, b) => (a === "audit" ? 1 : b === "audit" ? -1 : a.localeCompare(b)));
}

export async function loadActorNames(ids: string[]): Promise<Record<string, string>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return {};
  const { data } = await supabaseAdmin().from("profiles").select("id, display_name").in("id", uniq);
  return Object.fromEntries(((data ?? []) as { id: string; display_name: string | null }[]).map((p) => [p.id, p.display_name ?? p.id.slice(0, 8)]));
}
