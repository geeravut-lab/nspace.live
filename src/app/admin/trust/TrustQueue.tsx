"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { decideVerificationAction, viewVerificationDocAction } from "@/app/actions/trust";
import { resolveReportAction } from "@/app/actions/engage";

export type QVerif = { id: string; subject: "identity" | "agent" | "title_deed"; who: string; listing: string; reference: string; docs: string[]; at: string | null };
export type QReport = { id: string; reason: string; detail: string; listing: string; slug: string; who: string; at: string };

function VerifCard({ t, lang, v }: { t: Dict; lang: "th" | "en"; v: QVerif }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>) => start(async () => {
    const r = await fn();
    if (!r.ok) return setError(errorText(r.code, t));
    setError(null);
    router.refresh();
  });
  async function open(path: string) {
    const r = await viewVerificationDocAction(v.id, path);
    if (!r.ok) return setError(errorText(r.code, t));
    window.open(r.url, "_blank", "noopener,noreferrer");
  }
  const subject = v.subject === "identity" ? t.vf_identity : v.subject === "agent" ? t.vf_agent : t.vf_title_deed;
  return (
    <li className="card p-4" data-testid="q-verif" data-subject={v.subject}>
      <p className="font-medium">{subject}</p>
      <p className="text-sm text-muted">{v.who}{v.listing ? ` · ${v.listing}` : ""}{v.reference ? ` · ${v.reference}` : ""}{v.at ? ` · ${t.adm_submitted_at} ${new Date(v.at).toLocaleString(lang === "th" ? "th-TH" : "en-GB")}` : ""}</p>
      {v.subject === "agent" && <p className="text-xs text-muted">{t.adm_agent_admin_only}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {v.docs.map((p, i) => <button key={p} type="button" className="btn btn-outline min-h-9 px-3 text-xs" data-testid="q-open-doc" onClick={() => void open(p)}>{t.adm_open_doc} {i + 1}</button>)}
      </div>
      <label className="mt-3 block text-xs font-medium">{t.vf_reject_note}<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="field mt-1" data-testid="q-note" /></label>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-primary min-h-10 text-sm" disabled={pending} data-testid="q-verify" onClick={() => run(() => decideVerificationAction(v.id, "verified", note))}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_decide_ok}</button>
        <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="q-reject" onClick={() => run(() => decideVerificationAction(v.id, "rejected", note))}>{t.adm_decide_no}</button>
      </div>
      {error && <p role="note" className="mt-2 text-sm text-danger" data-testid="q-error">{error}</p>}
    </li>
  );
}

function ReportCard({ t, r }: { t: Dict; r: QReport }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; code?: string }>) => start(async () => {
    const x = await fn();
    if (!x.ok) return setError(errorText(x.code, t));
    setError(null);
    router.refresh();
  });
  return (
    <li className="card p-4" data-testid="q-report">
      <Link href={`/p/${r.slug}`} className="font-medium text-primary hover:underline">{r.listing}</Link>
      <p className="text-sm text-muted">{t.adm_reason}: <b>{t[`rr_${r.reason}` as keyof Dict] as string}</b> · {r.who}</p>
      {r.detail && <p className="mt-1 text-sm">{r.detail}</p>}
      <label className="mt-3 block text-xs font-medium">{t.vf_reject_note}<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="field mt-1" data-testid="q-report-note" /></label>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-primary min-h-10 text-sm" disabled={pending} data-testid="q-report-action" onClick={() => run(() => resolveReportAction(r.id, "actioned", note, true))}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_report_action}</button>
        <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="q-report-dismiss" onClick={() => run(() => resolveReportAction(r.id, "dismissed", note))}>{t.adm_report_dismiss}</button>
      </div>
      {error && <p role="note" className="mt-2 text-sm text-danger" data-testid="q-report-error">{error}</p>}
    </li>
  );
}

export function TrustQueue({ t, lang, tab, verifs, reports }: { t: Dict; lang: "th" | "en"; tab: "verif" | "reports"; verifs: QVerif[]; reports: QReport[] }) {
  if (tab === "reports") return reports.length ? <ul className="space-y-3" data-testid="report-queue">{reports.map((r) => <ReportCard key={r.id} t={t} r={r} />)}</ul> : <p className="card p-6 text-center text-muted" data-testid="q-empty">{t.adm_nothing}</p>;
  return verifs.length ? <ul className="space-y-3" data-testid="verif-queue">{verifs.map((v) => <VerifCard key={v.id} t={t} lang={lang} v={v} />)}</ul> : <p className="card p-6 text-center text-muted" data-testid="q-empty">{t.adm_nothing}</p>;
}
