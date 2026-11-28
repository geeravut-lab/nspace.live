import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";
import { ReviewRow } from "./ReviewRow";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminPayments };
}

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdminPage();
  const [{ t, lang }, sp] = await Promise.all([getT(), searchParams]);
  const status = ["awaiting_review", "approved", "rejected", "awaiting_payment"].includes(sp.status ?? "") ? sp.status! : "awaiting_review";
  const { data } = await supabaseAdmin().from("payments").select("id, user_id, kind, amount_thb, status, ref_code, slip_path, created_at, review_note").eq("status", status).order("created_at", { ascending: true }).limit(60);
  const ids = [...new Set((data ?? []).map((p) => p.user_id))];
  const { data: profs } = ids.length ? await supabaseAdmin().from("profiles").select("id, display_name").in("id", ids) : { data: [] };
  const names = Object.fromEntries((profs ?? []).map((p) => [p.id, p.display_name ?? p.id.slice(0, 8)]));
  const tabs = ["awaiting_review", "approved", "rejected", "awaiting_payment"];
  return (
    <>
      <BackLink pathname="/admin/payments" t={t} />
      <PageHeader title={t.navAdminPayments} desc={t.pay_adm_desc} />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label={t.usr_status}>
        {tabs.map((s) => <a key={s} href={`/admin/payments?status=${s}`} aria-current={s === status ? "page" : undefined} className={`btn min-h-10 text-sm ${s === status ? "btn-primary" : "btn-outline"}`} data-testid={`pay-tab-${s}`}>{(t as Record<string, string>)[`pay_st_${s}`]}</a>)}
      </nav>
      <ul className="space-y-3" data-testid="pay-queue">
        {(data ?? []).length === 0 && <li className="card p-4 text-muted">{t.aud_empty}</li>}
        {(data ?? []).map((p) => (
          <li key={p.id} className="card p-4" data-testid="pay-item" data-ref={p.ref_code} data-kind={p.kind}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{(t as Record<string, string>)[`pay_kind_${p.kind}`] ?? p.kind}</p>
              <span className="text-xs text-muted">{p.ref_code} · {names[p.user_id]}</span>
              <span className="ml-auto tabular-nums">{formatThb(Number(p.amount_thb), lang)}</span>
            </div>
            {p.review_note && <p className="mt-1 text-xs text-muted">{p.review_note}</p>}
            {p.slip_path && <p className="mt-2"><a className="text-sm text-primary underline" href={`/api/payments/${p.id}/slip`} target="_blank" rel="noopener noreferrer" data-testid="pay-slip-link">{t.pay_view_slip}</a></p>}
            {p.status === "awaiting_review" && <ReviewRow t={t} id={p.id} />}
          </li>
        ))}
      </ul>
    </>
  );
}
