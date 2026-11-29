import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { collectHealth } from "@/lib/ops/health.server";
import { overall } from "@/lib/ops/health";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminStatus };
}

export default async function StatusPage() {
  await requireAdminPage();
  const { t } = await getT();
  const { metrics } = await collectHealth();
  const o = overall(metrics);
  const tone = (l: string) => (l === "crit" ? "bg-danger/15 text-danger" : l === "warn" ? "bg-warning/20 text-ink" : "bg-primary-soft text-primary");
  return (
    <>
      <BackLink pathname="/admin/status" t={t} />
      <PageHeader title={t.navAdminStatus} desc={t.sth_desc} />
      <p className={`mb-4 inline-block rounded-full px-4 py-1.5 text-sm font-semibold ${tone(o)}`} data-testid="status-overall" data-level={o}>{(t as Record<string, string>)[`st_lv_${o}`]}</p>
      <ul className="grid gap-3 sm:grid-cols-2" data-testid="status-list">
        {metrics.map((m) => (
          <li key={m.code} className="card flex items-center justify-between gap-3 p-4" data-code={m.code} data-level={m.level}>
            <span className="text-sm">{(t as Record<string, string>)[`st_${m.code}`] ?? m.code}</span>
            <span className={`rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${tone(m.level)}`}>{m.value}{m.note ? ` ${m.note}` : ""}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">{t.st_note}</p>
    </>
  );
}
