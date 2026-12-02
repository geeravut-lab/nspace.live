import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { isUuid } from "@/lib/engage/server";
import { orderAccess, typeName } from "@/lib/services/server";
import { loadBundle } from "@/lib/services/bundle";
import { parseChecklist, recheckProgress, severityCounts, SEVERITIES } from "@/lib/services/rules";
import { PrintButton } from "@/components/services/PrintButton";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_rep_print, robots: { index: false } };
}

/** หน้าสำหรับพิมพ์/บันทึกเป็น PDF: รายการข้อพบ (ส่งต่อโครงการ/ผู้รับเหมา) — เห็นได้เฉพาะคู่กรณีของใบงานและเฉพาะหลังส่งมอบ */
export default async function PrintReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, ui }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect(`/login?next=/my-services/${id}/print`);
  if (!isUuid(id)) notFound();
  const a = await orderAccess(user.id, id);
  if (!a) notFound();
  const b = await loadBundle(a.order, a.viewer, user.id);
  if (!b.report || b.findings.length === 0) notFound();
  const rows = b.type ? parseChecklist(b.type.checklist) : [];
  const label = (s: string) => { const r = rows.find((x) => x.th === s); return r ? (ui === "th" ? r.th : r.en) : s; };
  const counts = severityCounts(b.findings);
  const rc = recheckProgress(b.findings);
  const items = b.findings.filter((f) => f.severity !== "ok");
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 print:max-w-none print:px-0 print:py-0" data-testid="print-report">
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <Link href={a.viewer === "customer" ? `/my-services/${id}` : a.viewer === "provider" ? `/provider/${id}` : `/admin/services/${id}`} className="btn btn-outline min-h-11">{t.s12_back}</Link>
        <PrintButton label={t.s12_rep_print_now} />
      </div>
      <h1 className="font-display text-2xl font-semibold">{t.s12_rep_title}: {a.order.title}</h1>
      <p className="text-sm text-muted">{b.type ? typeName(b.type, ui) : ""}{a.order.address ? ` · ${a.order.address}` : ""}</p>
      <p className="mt-3 whitespace-pre-line text-sm">{b.report.summary}</p>
      <p className="mt-3 text-sm" data-testid="print-counts">{SEVERITIES.map((s) => `${(t as Record<string, string>)[`s12_sev_${s}`]} ${counts[s]}`).join(" · ")}{b.report.score != null ? ` · ${t.s12_rep_score_label} ${b.report.score}/100` : ""}{rc.total > 0 && rc.fixed + rc.notFixed > 0 ? ` · ${t.s12_rc_title} ${rc.fixed}/${rc.total}` : ""}</p>
      <h2 className="mt-5 font-semibold">{t.s12_rep_print_list}</h2>
      <ol className="mt-2 space-y-3" data-testid="print-items">
        {items.length === 0 && <li className="text-sm text-muted">{t.s12_rep_print_none}</li>}
        {items.map((f, i) => (
          <li key={f.id} className="break-inside-avoid rounded-lg border border-line p-3 text-sm" data-severity={f.severity}>
            <p><b>{i + 1}. {f.title}</b> — {(t as Record<string, string>)[`s12_sev_${f.severity}`]} · {label(f.section)}{f.fix_status ? ` · ${(t as Record<string, string>)[`s12_fix_${f.fix_status}`]}` : ""}</p>
            {f.detail && <p className="mt-1 whitespace-pre-line">{f.detail}</p>}
            <div className="mt-2 flex flex-wrap gap-2">{(b.photosByRef.get(f.id) ?? []).map((m) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={m.id} src={m.url} alt={m.caption ?? f.title} className="h-28 w-28 rounded border border-line object-cover" />)}</div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-muted">{t.s12_rep_disclaimer}</p>
    </div>
  );
}
