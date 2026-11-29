import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { LISTER_ROLES, lacksRole, RoleRequired } from "@/lib/auth/role-gate";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";

const nowMs = () => Date.now();

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navOwnerIncome, robots: { index: false } };
}

/** รายงานรายได้เจ้าของ: ค่าเช่าที่รับ/ค้าง/เกินกำหนด + ค่าซ่อม + ค่าใช้จ่ายโปรโมต (ผ่าน RLS — เห็นเฉพาะของตัวเอง) */
export default async function IncomePage() {
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/owner/income");
  if (await lacksRole(user, LISTER_ROLES)) return <RoleRequired />;
  const sb = await supabaseServer();
  const today = new Date(nowMs() + 7 * 3600_000).toISOString().slice(0, 10);
  const [{ data: contracts }, { data: repairs }, { data: boosts }, { data: pays }] = await Promise.all([
    sb.from("contracts").select("id, status, rent_thb, listings(slug, title_th, title_en)").eq("owner_id", user.id),
    sb.from("maintenance_requests").select("cost_thb, status").eq("owner_id", user.id),
    sb.from("boosts").select("id, days").eq("owner_id", user.id),
    sb.from("payments").select("amount_thb, status, kind").eq("user_id", user.id).in("kind", ["boost", "plan", "fs_report", "fs_pack"]).eq("status", "approved"),
  ]);
  const ids = (contracts ?? []).map((c) => c.id);
  const { data: inv } = ids.length ? await sb.from("rent_invoices").select("contract_id, period, due_date, amount_thb, status").in("contract_id", ids) : { data: [] };
  const sum = (a: { amount_thb: number | string }[]) => a.reduce((s, x) => s + Number(x.amount_thb), 0);
  const paid = (inv ?? []).filter((i) => i.status === "paid");
  const open = (inv ?? []).filter((i) => i.status === "issued");
  const overdue = open.filter((i) => i.due_date < today);
  const byMonth = new Map<string, number>();
  for (const i of paid) byMonth.set(i.period.slice(0, 7), (byMonth.get(i.period.slice(0, 7)) ?? 0) + Number(i.amount_thb));
  const repairCost = (repairs ?? []).filter((r) => r.status === "resolved").reduce((s, r) => s + Number(r.cost_thb ?? 0), 0);
  const spend = sum(pays ?? []);
  const cards: [string, number, string][] = [
    [t.inc_received, sum(paid), "inc-received"], [t.inc_outstanding, sum(open), "inc-outstanding"], [t.inc_overdue, sum(overdue), "inc-overdue"],
    [t.inc_repairs, repairCost, "inc-repairs"], [t.inc_spend, spend, "inc-spend"], [t.inc_net, sum(paid) - repairCost - spend, "inc-net"],
  ];
  return (
    <>
      <BackLink pathname="/owner/income" t={t} />
      <PageHeader title={t.navOwnerIncome} desc={t.inc_desc} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3" data-testid="income-cards">
        {cards.map(([label, v, id]) => <div key={id} className="card p-4"><p className="text-xs text-muted">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums" data-testid={id}>{formatThb(v, lang)}</p></div>)}
      </div>
      <section className="card mt-4 p-5" aria-label={t.inc_by_month}>
        <h2 className="font-semibold">{t.inc_by_month}</h2>
        <ul className="mt-2 divide-y divide-line text-sm" data-testid="income-months">
          {byMonth.size === 0 && <li className="py-2 text-muted">{t.inc_none}</li>}
          {[...byMonth.entries()].sort().reverse().map(([m, v]) => <li key={m} className="flex justify-between py-2"><span>{m}</span><span className="tabular-nums">{formatThb(v, lang)}</span></li>)}
        </ul>
        <p className="mt-3 text-xs text-muted">{t.inc_note} <Link href="/contracts" className="text-primary underline">{t.navContracts}</Link> · {(boosts ?? []).length} Boost</p>
      </section>
    </>
  );
}
