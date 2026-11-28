"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { createIncidentAction, updateIncidentAction } from "@/app/actions/admin-incidents";

export type IncidentView = { id: string; title: string; severity: string; summary: string; affected: number | null; status: string; detectedAt: string; pdpc: string | null; subjects: string | null; hours: number; urgency: "done" | "overdue" | "soon" | "ok" };

export function IncidentsPanel({ t, items }: { t: Dict; items: IncidentView[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState({ title: "", severity: "medium", summary: "", affected: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const T = t as Record<string, string>;
  const tone = (u: string) => (u === "overdue" ? "bg-danger/15 text-danger" : u === "soon" ? "bg-warning/20 text-ink" : "bg-surface-2 text-ink");
  const step = (id: string, s: Parameters<typeof updateIncidentAction>[1]) => start(async () => { const r = await updateIncidentAction(id, s); if (r.ok) router.refresh(); else setMsg({ ok: false, text: errorText(r.code, t) }); });
  return (
    <div className="space-y-6">
      <form className="card p-5" data-testid="incident-form" onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await createIncidentAction({ title: f.title, severity: f.severity, summary: f.summary, affected: f.affected === "" ? null : Number(f.affected) }); if (r.ok) { setF({ title: "", severity: "medium", summary: "", affected: "" }); setMsg({ ok: true, text: t.saved }); router.refresh(); } else setMsg({ ok: false, text: errorText(r.code, t) }); }); }}>
        <h2 className="font-semibold">{t.inc9_new}</h2>
        <p className="mt-1 text-xs text-muted">{t.inc9_no_pii}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium sm:col-span-2">{t.inc9_title}<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} className="field mt-1" data-testid="inc-title" required /></label>
          <label className="text-xs font-medium">{t.inc9_severity}<select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })} className="field mt-1" data-testid="inc-sev">{["low", "medium", "high", "critical"].map((s) => <option key={s} value={s}>{T[`inc9_sev_${s}`]}</option>)}</select></label>
          <label className="text-xs font-medium">{t.inc9_affected}<input type="number" min={0} value={f.affected} onChange={(e) => setF({ ...f, affected: e.target.value })} className="field mt-1" data-testid="inc-affected" /></label>
          <label className="text-xs font-medium sm:col-span-2">{t.inc9_summary}<textarea value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} rows={3} maxLength={1500} className="field mt-1" data-testid="inc-summary" /></label>
        </div>
        <div className="mt-3 flex items-center gap-3"><button type="submit" disabled={pending} className="btn btn-primary min-h-11" data-testid="inc-create">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.inc9_create}</button>
          {msg && <p role="note" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`} data-testid={msg.ok ? "inc-ok" : "inc-err"}>{msg.text}</p>}</div>
      </form>
      <ul className="space-y-3" data-testid="incidents">
        {items.length === 0 && <li className="card p-4 text-muted">{t.aud_empty}</li>}
        {items.map((i) => (
          <li key={i.id} className="card p-4" data-testid="incident" data-urgency={i.urgency} data-status={i.status}>
            <div className="flex flex-wrap items-center gap-2"><b>{i.title}</b><span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{T[`inc9_sev_${i.severity}`]}</span><span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{T[`inc9_st_${i.status}`]}</span>
              <span className={`ml-auto rounded-full px-3 py-1 text-xs font-semibold ${tone(i.urgency)}`} data-testid="inc-deadline">{i.urgency === "done" ? T.inc9_done : i.hours <= 0 ? `${T.inc9_overdue} ${Math.abs(i.hours)} ${T.inc9_hours}` : `${T.inc9_left} ${i.hours} ${T.inc9_hours}`}</span></div>
            {i.summary && <p className="mt-1 whitespace-pre-line text-sm text-muted">{i.summary}</p>}
            <p className="mt-1 text-xs text-muted">{new Date(i.detectedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}{i.affected != null ? ` · ~${i.affected}` : ""}{i.pdpc ? ` · ${T.inc9_pdpc_done}` : ""}{i.subjects ? ` · ${T.inc9_subj_done}` : ""}</p>
            {i.status !== "closed" && (
              <div className="mt-2 flex flex-wrap gap-2">
                {i.status === "open" && <button type="button" disabled={pending} className="btn btn-outline min-h-9 text-xs" data-testid="inc-contain" onClick={() => step(i.id, "contained")}>{t.inc9_contain}</button>}
                {!i.pdpc && <button type="button" disabled={pending} className="btn btn-outline min-h-9 text-xs" data-testid="inc-pdpc" onClick={() => step(i.id, "pdpc_notified")}>{t.inc9_mark_pdpc}</button>}
                {!i.subjects && <button type="button" disabled={pending} className="btn btn-outline min-h-9 text-xs" onClick={() => step(i.id, "subjects_notified")}>{t.inc9_mark_subj}</button>}
                <button type="button" disabled={pending} className="btn btn-primary min-h-9 text-xs" data-testid="inc-close" onClick={() => step(i.id, "closed")}>{t.inc9_close}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
