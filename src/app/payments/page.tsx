import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navPayments, robots: { index: false } };
}

export default async function PaymentsPage() {
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/payments");
  const sb = await supabaseServer();
  const { data } = await sb.from("payments").select("id, kind, amount_thb, status, ref_code, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
  return (
    <>
      <BackLink pathname="/payments" t={t} />
      <PageHeader title={t.navPayments} desc={t.pay_list_desc} />
      <ul className="space-y-3" data-testid="payments">
        {(data ?? []).length === 0 && <li className="card p-4 text-muted">{t.pay_empty}</li>}
        {(data ?? []).map((p) => (
          <li key={p.id} className="card flex flex-wrap items-center gap-3 p-4" data-testid="payment-row" data-status={p.status} data-kind={p.kind}>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{(t as Record<string, string>)[`pay_kind_${p.kind}`] ?? p.kind}</p>
              <p className="text-xs text-muted">{p.ref_code} · {new Date(p.created_at).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok" })}</p>
            </div>
            <p className="tabular-nums">{formatThb(Number(p.amount_thb), lang)}</p>
            <span className="rounded-full bg-surface-2 px-3 py-1 text-xs">{(t as Record<string, string>)[`pay_st_${p.status}`] ?? p.status}</span>
            <Link href={`/pay/${p.id}`} className="btn btn-outline min-h-10 text-sm" data-testid="payment-open">{t.pay_open}</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
