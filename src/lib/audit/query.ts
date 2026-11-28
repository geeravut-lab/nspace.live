// ตัวกรองบันทึก audit (ผ่าน URL) + CSV — ฟังก์ชันบริสุทธิ์ ใช้ร่วมกันระหว่างหน้าจอกับการส่งออก
export type AuditFilter = { from?: string; to?: string; actor?: string; role?: string; group?: string; action?: string; entity?: string; before?: number };

const ROLES = ["admin", "staff", "agent", "owner", "customer", "system"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WORD = /^[a-z][a-z0-9_]{0,39}$/;

export function readAuditFilter(sp: Record<string, string | string[] | undefined>): AuditFilter {
  const one = (k: string) => { const v = sp[k]; return (Array.isArray(v) ? v[0] : v)?.trim() || undefined; };
  const f: AuditFilter = {};
  const from = one("from"), to = one("to"), actor = one("actor"), role = one("role"), group = one("group"), action = one("action"), entity = one("entity"), before = one("before");
  if (from && DATE.test(from)) f.from = from;
  if (to && DATE.test(to)) f.to = to;
  if (actor && UUID.test(actor)) f.actor = actor.toLowerCase();
  if (role && ROLES.includes(role)) f.role = role;
  if (group && WORD.test(group)) f.group = group;
  if (action && /^[a-z0-9_.]{1,120}$/.test(action)) f.action = action;
  if (entity && /^[a-z0-9_]{1,80}$/.test(entity)) f.entity = entity;
  if (before && /^\d{1,15}$/.test(before)) f.before = Number(before);
  return f;
}

export function filterToParams(f: AuditFilter, skip: (keyof AuditFilter)[] = []): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && !skip.includes(k as keyof AuditFilter)) p.set(k, String(v));
  return p;
}

/** วันไทย → ช่วงเวลา UTC (วันเริ่ม 00:00 +07 ถึงก่อนวันถัดไป) */
export function bangkokRange(from?: string, to?: string): { gte?: string; lt?: string } {
  const start = (d: string) => new Date(`${d}T00:00:00+07:00`).toISOString();
  const next = (d: string) => new Date(new Date(`${d}T00:00:00+07:00`).getTime() + 86_400_000).toISOString();
  return { gte: from ? start(from) : undefined, lt: to ? next(to) : undefined };
}

const CSV_RISKY = /^[=+\-@\t\r]/;
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (CSV_RISKY.test(s)) s = `'${s}`; // กัน formula injection ใน Excel
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows: Record<string, unknown>[], cols: string[]): string {
  return "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
}
