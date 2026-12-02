import { bangkokToday } from "./rules";

export type ROrder = {
  id: string; service_code: string; provider_id: string | null; status: string; total_thb: number | null; fee_thb: number | null;
  created_at: string; matched_at: string | null; signed_at: string | null; started_at: string | null; ready_at: string | null; accepted_at: string | null;
  start_date: string | null; end_date: string | null;
};
export type RPayout = { status: string; gross_thb: number; fee_thb: number; net_thb: number; provider_id: string };

const DAY = 86_400_000;
const money = (n: number) => Math.round(n * 100) / 100;
const dayOf = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const diffDays = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / DAY;
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);

/** รายงานธุรกิจของบริการ — คำนวณจากข้อมูลจริง (ใบงานที่สร้างในช่วง) ไม่มีตัวเลขสมมติ */
export function buildBusinessReport(i: {
  orders: ROrder[]; paidMilestones: { amount_thb: number }[]; logs: { order_id: string; log_date: string }[]; flows: Record<string, string>;
  payouts: RPayout[]; disputes: number; providers: { id: string; name: string; rating_avg: number; rating_count: number }[]; today?: string;
}) {
  const today = i.today ?? bangkokToday();
  const o = i.orders;
  const funnel = {
    requested: o.length,
    matched: o.filter((x) => x.matched_at).length,
    signed: o.filter((x) => x.signed_at).length,
    started: o.filter((x) => x.started_at).length,
    accepted: o.filter((x) => x.accepted_at).length,
  };
  const contracted = o.filter((x) => x.signed_at && x.status !== "cancelled");
  const gmv = money(contracted.reduce((s, x) => s + Number(x.total_thb ?? 0), 0));
  const collected = money(i.paidMilestones.reduce((s, m) => s + Number(m.amount_thb), 0));
  const accepted = o.filter((x) => x.accepted_at);
  const fees = money(accepted.reduce((s, x) => s + Number(x.fee_thb ?? 0), 0));
  const daysToMatch = avg(o.filter((x) => x.matched_at).map((x) => diffDays(x.created_at, x.matched_at!)));
  const daysToAccept = avg(accepted.map((x) => diffDays(x.created_at, x.accepted_at!)));
  const withEnd = accepted.filter((x) => x.end_date && x.ready_at);
  const onTime = withEnd.filter((x) => dayOf(x.ready_at!) <= (x.end_date as string)).length;
  const onTimeRate = withEnd.length ? Math.round((onTime / withEnd.length) * 100) : null;

  // รายงานรายวัน (เฉพาะโปรเจกต์ที่เริ่มแล้ว): วันที่มีรายงาน ÷ วันที่ควรมี (นับจากวันเริ่มถึงวันส่งมอบ/วันนี้)
  const logDays = new Map<string, Set<string>>();
  for (const l of i.logs) logDays.set(l.order_id, (logDays.get(l.order_id) ?? new Set()).add(l.log_date));
  let have = 0, need = 0;
  for (const x of o) {
    if (!x.started_at || i.flows[x.service_code] !== "project") continue;
    const start = dayOf(x.started_at), end = x.ready_at ? dayOf(x.ready_at) : today;
    const n = Math.max(1, Math.round(diffDays(start, end)) + 1);
    need += n; have += Math.min(n, logDays.get(x.id)?.size ?? 0);
  }
  const logRate = need ? Math.round((have / need) * 100) : null;

  const byType = new Map<string, { code: string; orders: number; gmv: number; fees: number }>();
  for (const x of o) {
    const r = byType.get(x.service_code) ?? { code: x.service_code, orders: 0, gmv: 0, fees: 0 };
    r.orders++;
    if (x.signed_at && x.status !== "cancelled") r.gmv = money(r.gmv + Number(x.total_thb ?? 0));
    if (x.accepted_at) r.fees = money(r.fees + Number(x.fee_thb ?? 0));
    byType.set(x.service_code, r);
  }
  const byProvider = i.providers.map((p) => {
    const mine = o.filter((x) => x.provider_id === p.id);
    const done = mine.filter((x) => x.accepted_at);
    return { id: p.id, name: p.name, rating: p.rating_count ? p.rating_avg : null, reviews: p.rating_count, jobs: mine.length, accepted: done.length, gmv: money(done.reduce((s, x) => s + Number(x.total_thb ?? 0), 0)) };
  }).filter((p) => p.jobs > 0).sort((a, b) => b.gmv - a.gmv);
  const pend = i.payouts.filter((p) => p.status === "pending"), paid = i.payouts.filter((p) => p.status === "paid");
  return {
    funnel, gmv, collected, fees, daysToMatch, daysToAccept, onTimeRate, onTimeN: withEnd.length, logRate,
    disputeRate: funnel.signed ? Math.round((i.disputes / funnel.signed) * 100) : null, disputes: i.disputes,
    payouts: { pendingN: pend.length, pendingNet: money(pend.reduce((s, p) => s + Number(p.net_thb), 0)), paidN: paid.length, paidNet: money(paid.reduce((s, p) => s + Number(p.net_thb), 0)) },
    byType: [...byType.values()].sort((a, b) => b.gmv - a.gmv || b.orders - a.orders),
    byProvider,
  };
}
