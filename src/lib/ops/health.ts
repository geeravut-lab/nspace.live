// สุขภาพระบบ: ฟังก์ชันบริสุทธิ์ตัดสินระดับ (ok/warn/crit) จากตัวเลข — เก็บตัวเลขที่ server/health.server.ts
export type Level = "ok" | "warn" | "crit";
export type Metric = { code: string; value: number; level: Level; note?: string };
export type Raw = {
  cronAgeMin: number | null; queueQueued: number; lineHalted: boolean; slipsWaiting: number; aiErrors24h: number;
  incidentsOverdue: number; incidentsDueSoon: number; verifPending: number; reportsOpen: number; dbMs: number;
};
export type Thresholds = { queueMax: number; slipHours: number };

export function levelOf(r: Raw, th: Thresholds = { queueMax: 200, slipHours: 48 }): Metric[] {
  const m: Metric[] = [];
  const cron: Level = r.cronAgeMin == null ? "crit" : r.cronAgeMin > 120 ? "crit" : r.cronAgeMin > 30 ? "warn" : "ok";
  m.push({ code: "cron", value: r.cronAgeMin ?? -1, level: cron });
  m.push({ code: "queue", value: r.queueQueued, level: r.queueQueued > th.queueMax * 3 ? "crit" : r.queueQueued > th.queueMax ? "warn" : "ok" });
  m.push({ code: "line_halted", value: r.lineHalted ? 1 : 0, level: r.lineHalted ? "warn" : "ok" });
  m.push({ code: "slips", value: r.slipsWaiting, level: r.slipsWaiting > 0 ? "warn" : "ok", note: `>${th.slipHours}h` });
  m.push({ code: "ai_errors", value: r.aiErrors24h, level: r.aiErrors24h > 100 ? "crit" : r.aiErrors24h > 20 ? "warn" : "ok" });
  m.push({ code: "incident_overdue", value: r.incidentsOverdue, level: r.incidentsOverdue > 0 ? "crit" : "ok" });
  m.push({ code: "incident_due_soon", value: r.incidentsDueSoon, level: r.incidentsDueSoon > 0 ? "warn" : "ok" });
  m.push({ code: "db_latency", value: r.dbMs, level: r.dbMs > 3000 ? "crit" : r.dbMs > 1000 ? "warn" : "ok" });
  m.push({ code: "verif_pending", value: r.verifPending, level: "ok" });
  m.push({ code: "reports_open", value: r.reportsOpen, level: "ok" });
  return m;
}
export const overall = (m: Metric[]): Level => (m.some((x) => x.level === "crit") ? "crit" : m.some((x) => x.level === "warn") ? "warn" : "ok");

/** เหตุละเมิดข้อมูล: กำหนดแจ้ง สคส. = ตรวจพบ + 72 ชม. (นับเป็นชั่วโมงที่เหลือ; ติดลบ = เกินกำหนด) */
export const PDPC_HOURS = 72;
export function hoursLeft(detectedAt: string, now = Date.now()): number {
  return Math.round(((new Date(detectedAt).getTime() + PDPC_HOURS * 3600_000 - now) / 3600_000) * 10) / 10;
}
export function incidentUrgency(i: { detected_at: string; pdpc_notified_at: string | null; status: string }, now = Date.now()): "done" | "overdue" | "soon" | "ok" {
  if (i.pdpc_notified_at || i.status === "closed") return "done";
  const h = hoursLeft(i.detected_at, now);
  return h <= 0 ? "overdue" : h <= 12 ? "soon" : "ok";
}
