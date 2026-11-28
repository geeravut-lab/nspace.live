import Link from "next/link";
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { loadSettings } from "@/lib/settings/server";
import { requireAdminPage } from "@/lib/auth/server";
import { readAudit, loadKinds, loadActorNames } from "@/lib/audit/read.server";
import { readAuditFilter, filterToParams } from "@/lib/audit/query";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { AuditSwitches, PurgeBox } from "./AuditSwitches";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminAudit };
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const [{ t }, sp] = await Promise.all([getT(), searchParams]);
  const filter = readAuditFilter(sp);
  const [settings, kinds, { rows, next }] = await Promise.all([loadSettings({ fresh: true }), loadKinds(), readAudit(filter)]);
  const names = await loadActorNames(rows.map((r) => r.actor_id ?? ""));
  const off = settings.auditOffGroups;
  const enabled = settings.auditEnabled;
  const csvHref = `/admin/audit/csv?${filterToParams(filter, ["before"]).toString()}`;
  const nextHref = next ? `/admin/audit?${new URLSearchParams({ ...Object.fromEntries(filterToParams(filter, ["before"])), before: String(next) }).toString()}` : null;
  return (
    <>
      <BackLink pathname="/admin/audit" t={t} />
      <PageHeader title={t.aud_title} desc={t.aud_desc} />
      <AuditSwitches t={t} enabled={enabled} kinds={kinds} off={off} />
      <form method="get" className="card mt-6 grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4" data-testid="audit-filter">
        <label className="text-xs font-medium">{t.aud_from}<input type="date" name="from" defaultValue={filter.from} className="field mt-1" /></label>
        <label className="text-xs font-medium">{t.aud_to}<input type="date" name="to" defaultValue={filter.to} className="field mt-1" /></label>
        <label className="text-xs font-medium">{t.aud_group}
          <select name="group" defaultValue={filter.group ?? ""} className="field mt-1" data-testid="audit-f-group"><option value="">—</option>{kinds.map((k) => <option key={k} value={k}>{k}</option>)}</select>
        </label>
        <label className="text-xs font-medium">{t.aud_role}
          <select name="role" defaultValue={filter.role ?? ""} className="field mt-1"><option value="">—</option>{["admin", "staff", "agent", "owner", "customer", "system"].map((r) => <option key={r} value={r}>{r}</option>)}</select>
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
          <button type="submit" className="btn btn-outline min-h-11">{t.aud_apply}</button>
          <a href={csvHref} className="btn btn-outline min-h-11" data-testid="audit-csv">{t.aud_csv}</a>
        </div>
      </form>
      <section className="card mt-6 overflow-x-auto p-0" aria-label={t.aud_title} tabIndex={0} role="region">
        <table className="w-full min-w-[640px] text-left text-sm" data-testid="audit-table">
          <thead className="bg-surface-2 text-xs text-muted"><tr><th className="p-3">{t.aud_at}</th><th className="p-3">{t.aud_actor}</th><th className="p-3">{t.aud_action}</th><th className="p-3">{t.aud_entity}</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={4} className="p-4 text-muted">{t.aud_empty}</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line align-top" data-testid="audit-row" data-action={r.action}>
                <td className="whitespace-nowrap p-3 text-xs">{new Date(r.at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "medium" })}</td>
                <td className="p-3 text-xs">{r.actor_id ? names[r.actor_id] ?? r.actor_id.slice(0, 8) : "system"}{r.actor_role && <span className="ml-1 text-muted">({r.actor_role})</span>}</td>
                <td className="p-3 font-mono text-xs">{r.action}</td>
                <td className="p-3 text-xs">{r.entity}{r.entity_id && <span className="text-muted"> · {r.entity_id.slice(0, 12)}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {nextHref && <p className="mt-3"><Link href={nextHref} className="btn btn-outline min-h-11" data-testid="audit-next">{t.aud_older}</Link></p>}
      <div className="mt-6"><PurgeBox t={t} /></div>
    </>
  );
}
