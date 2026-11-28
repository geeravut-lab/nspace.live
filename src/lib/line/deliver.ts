// ตัวส่งคิว LINE — dependency injection ทั้งหมด (เทสทุกแถวของตาราง error ได้โดยไม่แตะ LINE จริง)
export type QueueRow = { id: string; user_id: string; urgent: boolean; attempts: number };
export type PushResult = { status: number; error?: string };
export type DeliverDeps = {
  now: () => number;
  settings: () => Promise<{ cap: number; reserve: number; haltedUntil: number | null }>;
  hasToken: () => boolean;
  sentThisMonth: () => Promise<number>;
  fetchDue: (limit: number) => Promise<QueueRow[]>;
  lineUserId: (userId: string) => Promise<string | null>;
  push: (row: QueueRow, to: string) => Promise<PushResult>;
  update: (id: string, patch: { status: "sent" | "skipped" | "blocked" | "failed" | "queued"; attempts?: number; last_error?: string | null; sent_at?: string }) => Promise<void>;
  halt: (untilMs: number, reason: string) => Promise<void>;
  log: (event: string, userId: string | null, detail: string) => Promise<void>;
};
export type DeliverSummary = { sent: number; failed: number; blocked: number; skipped: number; retrying: number; stopped: null | "no_token" | "halted" | "quota" | "auth" | "monthly_quota" };
export const MAX_ATTEMPTS = 3;
export const HALT_MS = 6 * 3600_000;

export async function deliverQueued(d: DeliverDeps, batch = 20): Promise<DeliverSummary> {
  const out: DeliverSummary = { sent: 0, failed: 0, blocked: 0, skipped: 0, retrying: 0, stopped: null };
  if (!d.hasToken()) return { ...out, stopped: "no_token" };
  const s = await d.settings();
  if (s.haltedUntil != null && s.haltedUntil > d.now()) return { ...out, stopped: "halted" };
  let used = await d.sentThisMonth();
  const rows = await d.fetchDue(batch); // urgent ก่อน แล้วเก่าก่อน
  for (const row of rows) {
    const limit = row.urgent ? s.cap : s.cap - s.reserve;
    if (used >= limit) return { ...out, stopped: "quota" };
    const to = await d.lineUserId(row.user_id);
    if (!to) { await d.update(row.id, { status: "skipped", last_error: "not_linked" }); out.skipped++; continue; }
    const r = await d.push(row, to);
    if (r.status === 200 || r.status === 409) { await d.update(row.id, { status: "sent", sent_at: new Date(d.now()).toISOString(), last_error: null }); out.sent++; used++; continue; }
    if (r.status === 401 || r.status === 403) {
      await d.halt(d.now() + HALT_MS, `auth_${r.status}`);
      await d.log("halt", null, `auth ${r.status}`);
      return { ...out, stopped: "auth" };
    }
    if (r.status === 400) { await d.update(row.id, { status: "blocked", last_error: "blocked_or_not_friend" }); out.blocked++; continue; }
    if (r.status === 429 && /monthly/i.test(r.error ?? "")) {
      await d.update(row.id, { status: "skipped", last_error: "monthly_quota" });
      await d.log("monthly_quota", null, "line monthly limit reached");
      out.skipped++;
      return { ...out, stopped: "monthly_quota" };
    }
    const attempts = row.attempts + 1; // 5xx / 429 อื่น / เครือข่าย (status 0)
    if (attempts >= MAX_ATTEMPTS) { await d.update(row.id, { status: "failed", attempts, last_error: clipErr(r) }); out.failed++; }
    else { await d.update(row.id, { status: "queued", attempts, last_error: clipErr(r) }); out.retrying++; }
  }
  return out;
}
const clipErr = (r: PushResult) => `${r.status}${r.error ? " " + r.error : ""}`.slice(0, 190);
