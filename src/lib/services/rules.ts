// กติกาของ NSpace Services — ฟังก์ชันบริสุทธิ์ (ตัวเลขเงิน/เปอร์เซ็นต์มาจากแม่แบบบริการในฐานข้อมูล ไม่ hard-code)
// ตารางเปลี่ยนสถานะต้องตรงกับ public.service_order_transition_ok ใน migration 20261214000100 (มีเทสต์เทียบ)

export const ORDER_STATUSES = ["requested", "matched", "survey", "quoted", "awaiting_deposit", "scheduled", "in_progress", "paused", "ready_for_inspection", "rework", "accepted", "awaiting_retention", "warranty", "closed", "cancelled", "disputed"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const isOrderStatus = (v: unknown): v is OrderStatus => typeof v === "string" && (ORDER_STATUSES as readonly string[]).includes(v);

export const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  requested: ["matched", "cancelled"],
  matched: ["survey", "requested", "cancelled", "awaiting_deposit"],
  survey: ["quoted", "cancelled"],
  quoted: ["survey", "awaiting_deposit", "cancelled"],
  awaiting_deposit: ["scheduled", "cancelled"],
  scheduled: ["in_progress", "cancelled"],
  in_progress: ["ready_for_inspection", "paused", "disputed", "cancelled"],
  paused: ["in_progress", "cancelled"],
  ready_for_inspection: ["rework", "accepted", "disputed"],
  rework: ["ready_for_inspection", "disputed"],
  accepted: ["awaiting_retention", "warranty", "closed"],
  awaiting_retention: ["warranty"],
  warranty: ["closed", "disputed"],
  closed: [],
  cancelled: [],
  disputed: ["in_progress", "ready_for_inspection", "rework", "warranty", "cancelled", "closed"],
};
export const canTransition = (from: string, to: string) => from === to || (isOrderStatus(from) && (TRANSITIONS[from] as readonly string[]).includes(to));

/** ขั้นตอนบนแถบสถานะ (สถานะข้างทางแมปเข้าขั้นที่ใกล้ที่สุด) */
export const STEPPER = ["requested", "survey", "quoted", "scheduled", "in_progress", "ready_for_inspection", "accepted", "warranty"] as const;
export function stepIndex(status: string): number {
  const map: Record<string, number> = {
    requested: 0, matched: 0, survey: 1, quoted: 2, awaiting_deposit: 2, scheduled: 3, in_progress: 4, paused: 4, ready_for_inspection: 5, rework: 5,
    accepted: 6, awaiting_retention: 6, warranty: 7, closed: 7, disputed: 4, cancelled: 0,
  };
  return map[status] ?? 0;
}
export const isFinal = (s: string) => s === "closed" || s === "cancelled";
/** ใบงานที่ผู้ให้บริการลงรายงานรายวันได้ */
export const canLog = (s: string) => s === "in_progress" || s === "rework";

// ───────────────────────── ใบเสนอราคา + งวดเงิน ─────────────────────────
export type QuoteItem = { desc: string; qty: number; unit: string; unitPrice: number };
export const MAX_DEPOSIT_PCT = 50;
export const PROGRESS_DUE_AT = 50; // ความคืบหน้า (%) ที่งวด "ระหว่างทาง" ถึงกำหนดชำระ

const money = (n: number) => Math.round(n * 100) / 100;
export const roundMoney = money;

export function parseQuoteItems(raw: unknown): { items: QuoteItem[]; subtotal: number } | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 60) return null;
  const items: QuoteItem[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") return null;
    const o = r as Record<string, unknown>;
    const desc = typeof o.desc === "string" ? o.desc.replace(/[\u0000-\u001f]/g, " ").trim() : "";
    const unit = typeof o.unit === "string" ? o.unit.trim().slice(0, 20) : "";
    const qty = Number(o.qty), unitPrice = Number(o.unitPrice);
    if (desc.length < 2 || desc.length > 200 || /[<>]/.test(desc) || /[<>]/.test(unit)) return null;
    if (!Number.isFinite(qty) || qty <= 0 || qty > 1_000_000 || !Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 100_000_000) return null;
    items.push({ desc, qty: money(qty), unit, unitPrice: money(unitPrice) });
  }
  const subtotal = money(items.reduce((s, i) => s + i.qty * i.unitPrice, 0));
  if (!(subtotal > 0) || subtotal > 100_000_000) return null;
  return { items, subtotal };
}

export type Split = { deposit: number; progress: number; handover: number; retention: number };
/** ผู้ให้บริการปรับงวดได้ในกรอบ: รวม 100 · มัดจำไม่เกิน 50% · เงินประกันผลงานไม่ต่ำกว่าค่าของแม่แบบ */
export function validateSplit(s: Split, base: { retention: number }): boolean {
  const v = [s.deposit, s.progress, s.handover, s.retention];
  if (!v.every((x) => Number.isFinite(x) && x >= 0 && x <= 100)) return false;
  if (Math.abs(v.reduce((a, b) => a + b, 0) - 100) > 1e-6) return false;
  return s.deposit <= MAX_DEPOSIT_PCT && s.retention + 1e-9 >= base.retention;
}

export type PlannedMilestone = { seq: number; kind: "deposit" | "progress" | "handover" | "retention"; pct: number; amount: number };
/** แบ่งยอดตามเปอร์เซ็นต์ (ปัดสตางค์; งวดสุดท้ายที่ไม่เป็นศูนย์รับเศษ ให้รวมเท่ากับยอดเสมอ) — งวดที่ 0% ไม่สร้าง */
export function milestonePlan(total: number, s: Split): PlannedMilestone[] {
  const parts: { kind: PlannedMilestone["kind"]; pct: number }[] = [
    { kind: "deposit", pct: s.deposit }, { kind: "progress", pct: s.progress }, { kind: "handover", pct: s.handover }, { kind: "retention", pct: s.retention },
  ];
  const used = parts.filter((p) => p.pct > 0);
  let acc = 0;
  return used.map((p, i) => {
    const amount = i === used.length - 1 ? money(total - acc) : money((total * p.pct) / 100);
    acc = money(acc + amount);
    return { seq: parts.findIndex((x) => x.kind === p.kind) + 1, kind: p.kind, pct: p.pct, amount };
  });
}

export const platformFee = (total: number, feePct: number) => money((total * Math.max(0, Math.min(60, feePct))) / 100);

// ───────────────────────── แผนงาน (phase) + ความคืบหน้า ─────────────────────────
export type PhaseInput = { title: string; weight: number; days: number };
export function parsePhases(raw: unknown): PhaseInput[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 20) return null;
  const out: PhaseInput[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") return null;
    const o = r as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.replace(/[\u0000-\u001f]/g, " ").trim() : "";
    const weight = Number(o.weight), days = Number(o.days);
    if (title.length < 1 || title.length > 120 || /[<>]/.test(title)) return null;
    if (!Number.isInteger(weight) || weight < 1 || weight > 100 || !Number.isInteger(days) || days < 1 || days > 365) return null;
    out.push({ title, weight, days });
  }
  if (out.reduce((s, p) => s + p.weight, 0) !== 100) return null;
  return out;
}

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const ms = (d: string) => new Date(d + "T00:00:00Z").getTime();
/** กำหนดวันเริ่ม-จบของแต่ละ phase ต่อเนื่องกัน (นับวันปฏิทิน; phase ละอย่างน้อย 1 วัน) */
export function schedulePhases(start: string, phases: PhaseInput[]): { title: string; weight: number; planned_start: string; planned_end: string }[] {
  let cur = ms(start);
  return phases.map((p) => {
    const s = cur, e = cur + (p.days - 1) * DAY;
    cur = e + DAY;
    return { title: p.title, weight: p.weight, planned_start: iso(s), planned_end: iso(e) };
  });
}
export const endDateOf = (start: string, phases: PhaseInput[]): string => {
  const sch = schedulePhases(start, phases);
  return sch[sch.length - 1].planned_end;
};

/** % ตามแผน ณ วันที่ตรวจ (ค่อยๆ เพิ่มตามวันของแต่ละ phase) */
export function plannedProgress(phases: { weight: number; planned_start: string | null; planned_end: string | null }[], today: string): number {
  const t = ms(today);
  let sum = 0;
  for (const p of phases) {
    if (!p.planned_start || !p.planned_end) continue;
    const s = ms(p.planned_start), e = ms(p.planned_end);
    if (t < s) continue;
    if (t >= e + DAY) { sum += p.weight; continue; }
    const span = (e - s) / DAY + 1;
    sum += (p.weight * ((t - s) / DAY + 1)) / span;
  }
  return Math.min(100, Math.round(sum));
}

/** จุดบนกราฟ แผน vs จริง: ตั้งแต่วันเริ่มถึงวันจบแผน (หรือวันนี้ถ้าเกินแผน) */
export function progressSeries(opts: { phases: { weight: number; planned_start: string | null; planned_end: string | null }[]; logs: { log_date: string; progress_pct: number }[]; start: string; end: string; today: string }): { date: string; planned: number; actual: number | null }[] {
  const last = ms(opts.today) > ms(opts.end) ? opts.today : opts.end;
  const out: { date: string; planned: number; actual: number | null }[] = [];
  const sorted = [...opts.logs].sort((a, b) => (a.log_date < b.log_date ? -1 : 1));
  let day = ms(opts.start) - DAY;
  const lastMs = ms(last);
  let cur = 0;
  let li = 0;
  while (day <= lastMs && out.length < 400) {
    const d = iso(day);
    while (li < sorted.length && sorted[li].log_date <= d) { cur = sorted[li].progress_pct; li++; }
    out.push({ date: d, planned: day < ms(opts.start) ? 0 : plannedProgress(opts.phases, d), actual: d <= opts.today ? (day < ms(opts.start) ? 0 : cur) : null });
    day += DAY;
  }
  return out;
}

/** วันที่ควรมีรายงานแต่ไม่มี: ตั้งแต่วันเริ่มถึง "เมื่อวาน" (และวันนี้ถ้าเลยเวลาเตือนแล้ว) */
export function missingLogDates(o: { start: string | null; today: string; hourNow: number; reminderHour: number; logDates: readonly string[]; lastDay?: string | null }): string[] {
  if (!o.start || o.start > o.today) return [];
  const have = new Set(o.logDates);
  const lastCheck = o.hourNow >= o.reminderHour ? ms(o.today) : ms(o.today) - DAY;
  const out: string[] = [];
  for (let d = ms(o.start); d <= lastCheck && out.length < 120; d += DAY) {
    const s = iso(d);
    if (o.lastDay && s > o.lastDay) break;
    if (!have.has(s)) out.push(s);
  }
  return out;
}

// ───────────────────────── งานเพิ่ม-ลด ─────────────────────────
export type MsLite = { id: string; seq: number; kind: string; amount_thb: number; status: string };
/** ผลของงานลด (delta < 0): หักจากงวดที่ยังไม่ชำระ เรียงจากงวดท้ายสุดที่ไม่ใช่เงินประกันผลงาน→งวดหน้า; ไม่พอ = null */
export function applyCredit(ms_: MsLite[], credit: number): { id: string; amount: number }[] | null {
  let left = money(Math.abs(credit));
  const open = ms_.filter((m) => m.status === "planned" && m.kind !== "retention").sort((a, b) => b.seq - a.seq);
  const out: { id: string; amount: number }[] = [];
  for (const m of open) {
    if (left <= 0) break;
    const cut = Math.min(m.amount_thb, left);
    out.push({ id: m.id, amount: money(m.amount_thb - cut) });
    left = money(left - cut);
  }
  return left > 0 ? null : out;
}

// ───────────────────────── ซ่อนช่องทางติดต่อก่อนเซ็นสัญญา ─────────────────────────
const CONTACT_RES: RegExp[] = [
  /(?:\+?66|\b0)[\s.-]?\d(?:[\s.-]?\d){7,9}/g,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g,
  /(?:https?:\/\/|www\.)\S+/gi,
  /(?:line|ไลน์|ไลน)\s*(?:id|ไอดี)\s*[:：]?\s*\S+/gi,
  /@[A-Za-z0-9_.]{4,}/g,
  /(?:facebook|fb|instagram|ig|whatsapp|wechat|telegram|เฟสบุ๊ก|วีแชท)\s*[:：]?\s*\S+/gi,
];
export function maskContacts(text: string): { text: string; masked: boolean } {
  let out = text, masked = false;
  for (const re of CONTACT_RES) out = out.replace(re, () => { masked = true; return "••••"; });
  return { text: out, masked };
}
/** ก่อนเซ็นสัญญาซ่อนช่องทางภายนอกในข้อความ (ตามนโยบายที่เจ้าของอนุมัติ) */
export const contactsHidden = (status: string) => ["requested", "matched", "survey", "quoted"].includes(status);

// ───────────────────────── ตรวจรับ: ลูกค้าเงียบหลังแจ้งงานเสร็จ ─────────────────────────
export type SilentStage = "none" | "remind1" | "remind2" | "escalate";
export function silentStage(readyAtMs: number, now: number, silentDays = 7): SilentStage {
  const days = (now - readyAtMs) / DAY;
  const s = Math.max(2, silentDays);
  if (days >= s) return "escalate";
  if (days >= Math.ceil((s * 5) / 7)) return "remind2";
  if (days >= Math.ceil((s * 3) / 7)) return "remind1";
  return "none";
}

// ───────────────────────── ตรวจรับ + รีวิว ─────────────────────────
export const RATING_KEYS = ["punctual", "quality", "communication", "clean", "price"] as const;
export function parseRatings(raw: unknown): { ratings: Record<(typeof RATING_KEYS)[number], number>; avg: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const out = {} as Record<(typeof RATING_KEYS)[number], number>;
  for (const k of RATING_KEYS) {
    const v = Number(o[k]);
    if (!Number.isInteger(v) || v < 1 || v > 5) return null;
    out[k] = v;
  }
  const avg = RATING_KEYS.reduce((s, k) => s + out[k], 0) / RATING_KEYS.length;
  return { ratings: out, avg: Math.round(avg * 100) / 100 };
}

export type ChecklistRow = { th: string; en: string };
export function parseChecklist(raw: unknown): ChecklistRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => (r && typeof r === "object" && typeof (r as ChecklistRow).th === "string" && typeof (r as ChecklistRow).en === "string" ? [{ th: (r as ChecklistRow).th, en: (r as ChecklistRow).en }] : [])).slice(0, 60);
}

/** ผลรวมของรอบตรวจ: ผ่านครบ/ยอมรับโดยมีหมายเหตุ → "ปิดรอบได้", มีข้อที่ไม่ผ่านเหลือ → ต้องส่งแก้ */
export function inspectionOutcome(items: { status: string }[]): "incomplete" | "has_fail" | "passed" {
  if (items.length === 0 || items.some((i) => i.status === "pending")) return "incomplete";
  return items.some((i) => i.status === "fail") ? "has_fail" : "passed";
}

export const MAX_REWORK_ROUNDS = 2;
export const BANGKOK_OFFSET_MS = 7 * 3600_000;
export const bangkokToday = (now = Date.now()) => new Date(now + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
export const bangkokHourOf = (now = Date.now()) => new Date(now + BANGKOK_OFFSET_MS).getUTCHours();

// ───────────────────────── 12-D: โฟลว์ "นัดเข้าทำ" (รายงานตรวจ / ครั้งเดียว / ต่อเนื่อง) ─────────────────────────
/** ราคาตายตัว จ่ายเต็มก่อน แล้วผู้ให้บริการเข้าทำตามนัด — ไม่มีสำรวจ/ใบเสนอราคา/ตรวจรับเป็นข้อ */
export const VISIT_FLOWS = ["report", "once", "recurring"] as const;
export const isVisitFlow = (flow: string) => (VISIT_FLOWS as readonly string[]).includes(flow);
export type ReportMode = "findings" | "files" | "both";
/** ชนิดที่ผู้ตรวจต้องลงข้อพบ (findings + คะแนน): โหมด findings/both และเป็นโฟลว์ report หรือนัดเข้าทำที่มีหัวข้อตรวจในแม่แบบ */
export const hasReport = (t: { flow: string; checklist: unknown; report_mode?: string }) => (t.report_mode ?? "findings") !== "files" && (t.flow === "report" || (isVisitFlow(t.flow) && Array.isArray(t.checklist) && t.checklist.length > 0));
/** ชนิดที่ส่งมอบเป็นไฟล์/ลิงก์ (โหมด files/both เฉพาะบริการนัดเข้าทำ) */
export const usesFiles = (t: { flow: string; report_mode?: string }) => isVisitFlow(t.flow) && (t.report_mode === "files" || t.report_mode === "both");
/** ต้องมีสรุปส่งมอบ (รายงาน หรือไฟล์ส่งมอบ) */
export const needsSummary = (t: { flow: string; checklist: unknown; report_mode?: string }) => hasReport(t) || usesFiles(t);

export type PriceOption = { code: string; th: string; en: string; price: number };
/** ตัวเลือกเสริมของบริการ (แอดมินตั้ง) — รหัส a-z0-9_ ไม่ซ้ำ, ราคา > 0 */
export function parseOptions(raw: unknown): PriceOption[] {
  if (!Array.isArray(raw)) return [];
  const out: PriceOption[] = [];
  for (const r of raw.slice(0, 12)) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const code = typeof o.code === "string" ? o.code : "", th = typeof o.th === "string" ? o.th.trim() : "", en = typeof o.en === "string" ? o.en.trim() : "";
    const price = Number(o.price);
    if (!/^[a-z][a-z0-9_]{1,30}$/.test(code) || !th || th.length > 80 || en.length > 80 || !(price > 0) || price > 10_000_000 || out.some((x) => x.code === code)) continue;
    out.push({ code, th, en: en || th, price: money(price) });
  }
  return out;
}

/** ราคาของใบงานนัดเข้าทำ: fixed = ราคาตั้ง · per_sqm = ราคา×พื้นที่ · per_unit = ราคา×จำนวนหน่วย · บวกตัวเลือกเสริมที่เลือก · ไม่มีราคา/ไม่ทราบพื้นที่ = null (ขอไม่ได้) */
export function visitPrice(t: { price_mode: string; base_price: number | null; options?: unknown }, areaSqm: number | null, extra: { units?: number | null; optionCodes?: string[] } = {}): number | null {
  const base = t.base_price;
  if (base == null || !(base > 0)) return null;
  let v: number | null = null;
  if (t.price_mode === "fixed") v = base;
  else if (t.price_mode === "per_sqm") v = areaSqm != null && areaSqm > 0 ? base * areaSqm : null;
  else if (t.price_mode === "per_unit") v = extra.units != null && extra.units > 0 ? base * extra.units : null;
  if (v == null || !Number.isFinite(v)) return null;
  const opts = parseOptions(t.options);
  for (const c of new Set(extra.optionCodes ?? [])) {
    const o = opts.find((x) => x.code === c);
    if (!o) return null; // ตัวเลือกที่ไม่มีอยู่จริง = คำขอผิด
    v += o.price;
  }
  v = money(v);
  return v > 0 && v <= 100_000_000 ? v : null;
}

/** แผนงานของใบงานนัดเข้าทำ (รวม 100%) — บริการต่อเนื่อง = หนึ่งรอบเข้าทำต่อหนึ่ง phase ห่างกัน every วัน */
export function visitPlan(flow: string, o: { visits: number; every: number }, labels: { once: string; survey: string; report: string; visit: (n: number) => string }): PhaseInput[] {
  if (flow === "report") return [{ title: labels.survey, weight: 70, days: 1 }, { title: labels.report, weight: 30, days: 2 }];
  if (flow === "recurring" && o.visits > 1) {
    const n = Math.max(1, Math.min(52, Math.round(o.visits)));
    const every = Math.max(1, Math.min(90, Math.round(o.every)));
    const base = Math.floor(100 / n);
    return Array.from({ length: n }, (_, i) => ({ title: labels.visit(i + 1), weight: i === n - 1 ? 100 - base * (n - 1) : base, days: every }));
  }
  return [{ title: labels.once, weight: 100, days: 1 }];
}

export const VISIT_STEPPER = ["requested", "awaiting_deposit", "scheduled", "in_progress", "ready_for_inspection", "accepted"] as const;
export function visitStepIndex(status: string): number {
  const map: Record<string, number> = { requested: 0, matched: 0, cancelled: 0, awaiting_deposit: 1, scheduled: 2, in_progress: 3, paused: 3, rework: 3, disputed: 3, ready_for_inspection: 4, accepted: 5, awaiting_retention: 5, warranty: 5, closed: 5 };
  return map[status] ?? 0;
}

// ───────────────────────── รายงานตรวจ ─────────────────────────
export const SEVERITIES = ["ok", "minor", "major", "critical"] as const;
export type Severity = (typeof SEVERITIES)[number];
export const isSeverity = (v: unknown): v is Severity => typeof v === "string" && (SEVERITIES as readonly string[]).includes(v);
/** คะแนนสภาพทรัพย์เชิงประมาณ (ไม่ใช่การรับรอง): 100 หักตามความรุนแรงของข้อพบ */
export const SEVERITY_PENALTY: Record<Severity, number> = { ok: 0, minor: 2, major: 7, critical: 15 };
export const reportScore = (fs: { severity: string }[]): number => Math.max(0, 100 - fs.reduce((s, f) => s + (isSeverity(f.severity) ? SEVERITY_PENALTY[f.severity] : 0), 0));
export function severityCounts(fs: { severity: string }[]): Record<Severity, number> {
  const c: Record<Severity, number> = { ok: 0, minor: 0, major: 0, critical: 0 };
  for (const f of fs) if (isSeverity(f.severity)) c[f.severity]++;
  return c;
}
/** หัวข้อที่ยังไม่มีผลตรวจ (ต้องลงผลทุกหัวข้อ — "ปกติ" ก็นับ) */
export const reportCoverage = (sections: readonly string[], fs: { section: string }[]): string[] => {
  const have = new Set(fs.map((f) => f.section));
  return sections.filter((s) => !have.has(s));
};
/** ช่วงค่าซ่อมรวม (เฉพาะข้อที่ไม่ใช่ปกติ): ข้อที่ระบุแค่ค่าเดียวนับเป็นช่วงเดียวกัน */
export function repairRange(fs: { severity: string; cost_min: number | null; cost_max: number | null }[]): { min: number; max: number } {
  let lo = 0, hi = 0;
  for (const f of fs) {
    if (f.severity === "ok") continue;
    const a = f.cost_min ?? f.cost_max, b = f.cost_max ?? f.cost_min;
    if (a == null || b == null) continue;
    lo += Math.min(a, b); hi += Math.max(a, b);
  }
  return { min: money(lo), max: money(hi) };
}
const RANK: Record<Severity, number> = { ok: 0, minor: 1, major: 2, critical: 3 };
/** สรุปรายหัวข้อ: ความรุนแรงสูงสุดของหัวข้อนั้น + จำนวนข้อพบ */
export function sectionStats(fs: { section: string; severity: string }[]): { section: string; worst: Severity; count: number }[] {
  const m = new Map<string, { section: string; worst: Severity; count: number }>();
  for (const f of fs) {
    if (!isSeverity(f.severity)) continue;
    const cur = m.get(f.section) ?? { section: f.section, worst: "ok" as Severity, count: 0 };
    if (RANK[f.severity] > RANK[cur.worst]) cur.worst = f.severity;
    if (f.severity !== "ok") cur.count++;
    m.set(f.section, cur);
  }
  return [...m.values()];
}
/** ข้อความรายการซ่อมจากรายงาน (ใช้เติมคำขอใบเสนอราคาซ่อม) */
export function repairBrief(fs: { section: string; severity: string; title: string }[]): string {
  return fs.filter((f) => f.severity === "major" || f.severity === "critical").slice(0, 20).map((f) => `• [${f.section}] ${f.title}`).join("\n");
}

// ───────────────────────── จ่ายผู้ให้บริการ (12-E) ─────────────────────────
/** ยอดจ่าย = ยอดรวมใบงาน − ค่าธรรมเนียมแพลตฟอร์ม (ปัดสตางค์) */
export function payoutOf(total: number, feePct: number): { gross: number; fee: number; net: number } {
  const gross = money(total), fee = platformFee(gross, feePct);
  return { gross, fee, net: money(gross - fee) };
}
/** จ่ายออกได้เมื่อเก็บเงินจากลูกค้าครบยอดสุทธิที่ต้องจ่ายแล้ว (ไม่จ่ายเกินที่เก็บได้) */
export const payoutReady = (collected: number, net: number) => money(collected) + 1e-9 >= money(net);

/** ขอใช้ได้จริงหรือไม่: เปิดใช้งาน + (โปรเจกต์ หรือ นัดเข้าทำที่ตั้งราคาแล้ว) — flow referral ยังไม่เปิด */
export const isRequestable = (t: { active: boolean; flow: string; base_price: number | null }) => t.active && (t.flow === "project" || t.flow === "referral" || (isVisitFlow(t.flow) && t.base_price != null && t.base_price > 0));

/** ความคืบหน้าการแก้ตามรายงาน (ตรวจซ้ำ): นับเฉพาะข้อที่ไม่ใช่ "ปกติ" */
export function recheckProgress(fs: { severity: string; fix_status?: string | null }[]): { fixed: number; notFixed: number; pending: number; total: number } {
  const open = fs.filter((f) => f.severity !== "ok");
  const fixed = open.filter((f) => f.fix_status === "fixed").length, notFixed = open.filter((f) => f.fix_status === "not_fixed").length;
  return { fixed, notFixed, pending: open.length - fixed - notFixed, total: open.length };
}
