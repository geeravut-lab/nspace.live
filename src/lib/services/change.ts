import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { applyCredit, platformFee, roundMoney } from "./rules";
import { dueMilestone, type OrderRow } from "./server";

const DAY = 86_400_000;
const shift = (d: string, n: number) => new Date(new Date(d + "T00:00:00Z").getTime() + n * DAY).toISOString().slice(0, 10);

/** ผลของงานเพิ่ม-ลดที่ลูกค้าอนุมัติแล้ว: ยอดรวม/ค่าบริการ/งวดเงิน/วันจบ — ล้มกลางทางให้ผู้เรียกย้อนสถานะ "proposed" */
export async function applyChange(order: OrderRow, ch: { id: string; amount: number; days: number; title: string }): Promise<void> {
  const admin = supabaseAdmin();
  const total = Number(order.total_thb ?? 0);
  if (ch.amount < 0) {
    const { data: ms } = await admin.from("service_milestones").select("id, seq, kind, amount_thb, status").eq("order_id", order.id);
    const cuts = applyCredit((ms ?? []).map((m) => ({ id: m.id as string, seq: m.seq as number, kind: m.kind as string, amount_thb: Number(m.amount_thb), status: m.status as string })), ch.amount);
    if (!cuts) throw new Error("err_svc_change_credit");
    for (const c of cuts) {
      const up = await admin.from("service_milestones").update({ amount_thb: c.amount }).eq("id", c.id).eq("status", "planned").select("id");
      if (up.error || up.data?.length !== 1) throw up.error ?? new Error("err_svc_state");
    }
  }
  const newTotal = roundMoney(total + ch.amount);
  const upd: Record<string, unknown> = { total_thb: newTotal, fee_thb: platformFee(newTotal, Number(order.fee_pct ?? 0)) };
  if (ch.days !== 0 && order.end_date) {
    upd.end_date = shift(order.end_date, ch.days);
    const { data: last } = await admin.from("service_phases").select("id, planned_start, planned_end").eq("order_id", order.id).order("seq", { ascending: false }).limit(1);
    const lp = last?.[0];
    if (lp?.planned_end) {
      const next = shift(lp.planned_end as string, ch.days);
      await admin.from("service_phases").update({ planned_end: next < (lp.planned_start as string) ? lp.planned_start : next }).eq("id", lp.id).select("id");
    }
  }
  const up = await admin.from("service_orders").update(upd).eq("id", order.id).select("id");
  if (up.error || up.data?.length !== 1) throw up.error ?? new Error("change_apply_failed");
  if (ch.amount > 0) {
    const { data: lastM } = await admin.from("service_milestones").select("seq").eq("order_id", order.id).order("seq", { ascending: false }).limit(1);
    const seq = (lastM?.[0]?.seq ?? 0) + 1;
    const ins = await admin.from("service_milestones").insert({ order_id: order.id, seq, kind: "extra", label: "extra", amount_thb: ch.amount }).select("id");
    if (ins.error || ins.data?.length !== 1) throw ins.error ?? new Error("extra_failed");
    await dueMilestone(order.id, seq);
  }
}
