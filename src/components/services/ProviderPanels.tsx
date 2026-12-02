"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/lib/i18n/dict";
import { fmt, errorText } from "@/lib/i18n/dict";
import { PROVINCES } from "@/lib/geo/provinces";
import { MAX_DEPOSIT_PCT, milestonePlan } from "@/lib/services/rules";
import { applyProviderAction, cancelChangeAction, declineJobAction, fixDefectAction, markReadyAction, proposeChangeAction, resolveWarrantyClaimAction, resubmitInspectionAction, saveLogAction, scheduleSurveyAction, startWorkAction, submitQuoteAction } from "@/app/actions/services-provider";
import { Btn, baht, Err, Field, num, useAct } from "./ui";
import { PhotoUploader, type PendingPhoto } from "./PhotoUploader";

// ───────────────────────── สมัคร + เอกสาร ─────────────────────────
export function ProviderApplyForm({ t, lang, types }: { t: Dict; lang: "th" | "en"; types: { code: string; name: string }[] }) {
  const router = useRouter();
  const { busy, err, run } = useAct(t);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("company");
  const [provinces, setProvinces] = useState<string[]>([]);
  const [codes, setCodes] = useState<string[]>([]);
  const [bio, setBio] = useState("");
  const tog = (arr: string[], v: string, set: (a: string[]) => void) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  return (
    <form className="space-y-4" data-testid="svc-provider-form" onSubmit={(e) => { e.preventDefault(); void run(() => applyProviderAction({ name, kind, provinces, serviceCodes: codes, bio }), () => router.refresh()); }}>
      <Field label={t.s12_prov_name}><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required data-testid="svc-prov-name" /></Field>
      <Field label={t.s12_prov_kind}>
        <select className="field" value={kind} onChange={(e) => setKind(e.target.value)} data-testid="svc-prov-kind">
          <option value="company">{t.s12_prov_kind_company}</option><option value="team">{t.s12_prov_kind_team}</option><option value="individual">{t.s12_prov_kind_individual}</option>
        </select>
      </Field>
      <fieldset><legend className="text-sm font-medium">{t.s12_prov_services}</legend>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">{types.map((x) => <label key={x.code} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={codes.includes(x.code)} onChange={() => tog(codes, x.code, setCodes)} className="size-5 accent-[var(--color-primary)]" data-testid={`svc-prov-svc-${x.code}`} />{x.name}</label>)}</div>
      </fieldset>
      <fieldset><legend className="text-sm font-medium">{t.s12_prov_provinces}</legend>
        <div className="mt-2 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-line p-2" tabIndex={0}>{PROVINCES.map((p) => <button key={p.key} type="button" aria-pressed={provinces.includes(p.key)} onClick={() => tog(provinces, p.key, setProvinces)} className={`min-h-9 rounded-full px-3 text-xs ${provinces.includes(p.key) ? "bg-primary text-on-primary" : "bg-surface-2"}`} data-testid={`svc-prov-prov-${p.key}`}>{lang === "en" ? p.en : p.th}</button>)}</div>
      </fieldset>
      <Field label={t.s12_prov_bio}><textarea className="field min-h-20" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={800} data-testid="svc-prov-bio" /></Field>
      <Btn type="submit" busy={busy} disabled={name.trim().length < 2 || !codes.length || !provinces.length} testId="svc-prov-submit">{t.s12_prov_submit}</Btn>
      <Err msg={err} />
    </form>
  );
}

export function CredUpload({ t }: { t: Dict }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState("id_card");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = input.current?.files?.[0];
    if (!f) return setErr(t.s12_cred_pick);
    setBusy(true); setErr(null);
    try {
      const fd = new FormData(); fd.append("file", f); fd.append("kind", kind); if (label) fd.append("label", label);
      const res = await fetch("/api/provider/credentials", { method: "POST", body: fd });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !j.ok) setErr(errorText(j.error ?? "err_unknown", t)); else { if (input.current) input.current.value = ""; setLabel(""); router.refresh(); }
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="svc-cred-form">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.s12_cred_kind}><select className="field" value={kind} onChange={(e) => setKind(e.target.value)} data-testid="svc-cred-kind">{["id_card", "company_reg", "license", "insurance", "other"].map((k) => <option key={k} value={k}>{(t as Record<string, string>)[`s12_cred_${k}`]}</option>)}</select></Field>
        <Field label={t.s12_cred_label}><input className="field" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} data-testid="svc-cred-label" /></Field>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="field" aria-label={t.s12_cred_file} data-testid="svc-cred-file" />
      <Btn type="submit" busy={busy} testId="svc-cred-submit">{t.s12_cred_upload}</Btn>
      <Err msg={err} testId="svc-cred-err" />
    </form>
  );
}

// ───────────────────────── รับงาน/นัดสำรวจ ─────────────────────────
export function SurveyForm({ t, orderId, current }: { t: Dict; orderId: string; current?: string | null }) {
  const { busy, err, run } = useAct(t);
  const [at, setAt] = useState(current ? current.slice(0, 16) : "");
  return (
    <div className="space-y-3" data-testid="svc-survey-form">
      <Field label={t.s12_survey_at}><input className="field" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} data-testid="svc-survey-at" /></Field>
      <div className="flex flex-wrap gap-2">
        <Btn busy={busy} disabled={!at} onClick={() => void run(() => scheduleSurveyAction(orderId, new Date(at).toISOString()))} testId="svc-survey-save">{t.s12_survey_save}</Btn>
        <DeclineButton t={t} orderId={orderId} />
      </div>
      <Err msg={err} />
    </div>
  );
}
function DeclineButton({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run, router } = useAct(t);
  return <><Btn variant="outline" busy={busy} onClick={() => void run(() => declineJobAction(orderId), () => router.push("/provider"))} testId="svc-decline">{t.s12_decline}</Btn><Err msg={err} /></>;
}

// ───────────────────────── ใบเสนอราคา ─────────────────────────
type Row = { desc: string; qty: string; unit: string; unitPrice: string };
type PRow = { title: string; weight: string; days: string };
export function QuoteForm({ t, lang, orderId, tpl }: { t: Dict; lang: "th" | "en"; orderId: string; tpl: { phases: { title: string; weight: number }[]; deposit: number; progress: number; handover: number; retention: number } }) {
  const { busy, err, run } = useAct(t);
  const [rows, setRows] = useState<Row[]>([{ desc: "", qty: "1", unit: "", unitPrice: "" }]);
  const [phases, setPhases] = useState<PRow[]>(tpl.phases.map((p) => ({ title: p.title, weight: String(p.weight), days: "1" })));
  const [split, setSplit] = useState({ deposit: String(tpl.deposit), progress: String(tpl.progress), handover: String(tpl.handover), retention: String(tpl.retention) });
  const [start, setStart] = useState("");
  const [note, setNote] = useState("");
  const total = Math.round(rows.reduce((s, r) => s + num(r.qty) * num(r.unitPrice), 0) * 100) / 100;
  const wsum = phases.reduce((s, p) => s + num(p.weight), 0);
  const ssum = num(split.deposit) + num(split.progress) + num(split.handover) + num(split.retention);
  const days = phases.reduce((s, p) => s + num(p.days), 0);
  const plan = total > 0 && Math.abs(ssum - 100) < 1e-6 ? milestonePlan(total, { deposit: num(split.deposit), progress: num(split.progress), handover: num(split.handover), retention: num(split.retention) }) : [];
  const setRow = (i: number, k: keyof Row, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const setPh = (i: number, k: keyof PRow, v: string) => setPhases((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <form className="space-y-5" data-testid="svc-quote-form" onSubmit={(e) => { e.preventDefault(); void run(() => submitQuoteAction(orderId, { items: rows.map((r) => ({ desc: r.desc, qty: num(r.qty), unit: r.unit, unitPrice: num(r.unitPrice) })), phases: phases.map((p) => ({ title: p.title, weight: num(p.weight), days: num(p.days) })), split: { deposit: num(split.deposit), progress: num(split.progress), handover: num(split.handover), retention: num(split.retention) }, proposedStart: start, note })); }}>
      <section><h3 className="font-semibold">{t.s12_q_items}</h3>
        <ul className="mt-2 space-y-3">
          {rows.map((r, i) => (
            <li key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_5rem_5rem_7rem_auto]" data-testid="svc-q-row">
              <input className="field" placeholder={t.s12_q_desc} value={r.desc} onChange={(e) => setRow(i, "desc", e.target.value)} maxLength={200} aria-label={t.s12_q_desc} data-testid="svc-q-desc" />
              <input className="field" inputMode="decimal" placeholder={t.s12_q_qty} value={r.qty} onChange={(e) => setRow(i, "qty", e.target.value)} aria-label={t.s12_q_qty} data-testid="svc-q-qty" />
              <input className="field" placeholder={t.s12_q_unit} value={r.unit} onChange={(e) => setRow(i, "unit", e.target.value)} maxLength={20} aria-label={t.s12_q_unit} data-testid="svc-q-unit" />
              <input className="field" inputMode="decimal" placeholder={t.s12_q_price} value={r.unitPrice} onChange={(e) => setRow(i, "unitPrice", e.target.value)} aria-label={t.s12_q_price} data-testid="svc-q-price" />
              <button type="button" onClick={() => setRows((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : x))} className="min-h-11 rounded-full px-3 text-sm text-muted" aria-label={t.s12_remove}>×</button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><Btn variant="outline" onClick={() => setRows((x) => [...x, { desc: "", qty: "1", unit: "", unitPrice: "" }])} testId="svc-q-add">{t.s12_q_add_row}</Btn><p className="text-lg font-semibold" data-testid="svc-q-total">{t.s12_q_total}: {baht(total, lang)}</p></div>
      </section>
      <section><h3 className="font-semibold">{t.s12_q_phases}</h3><p className="text-xs text-muted">{t.s12_q_phases_hint}</p>
        <ul className="mt-2 space-y-2">
          {phases.map((p, i) => (
            <li key={i} className="grid gap-2 sm:grid-cols-[1fr_5rem_5rem_auto]" data-testid="svc-q-phase">
              <input className="field" value={p.title} onChange={(e) => setPh(i, "title", e.target.value)} maxLength={120} aria-label={t.s12_q_phase_title} data-testid="svc-q-ph-title" />
              <input className="field" inputMode="numeric" value={p.weight} onChange={(e) => setPh(i, "weight", e.target.value)} aria-label={t.s12_q_weight} data-testid="svc-q-ph-weight" />
              <input className="field" inputMode="numeric" value={p.days} onChange={(e) => setPh(i, "days", e.target.value)} aria-label={t.s12_q_days} data-testid="svc-q-ph-days" />
              <button type="button" onClick={() => setPhases((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : x))} className="min-h-11 rounded-full px-3 text-sm text-muted" aria-label={t.s12_remove}>×</button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><Btn variant="outline" onClick={() => setPhases((x) => [...x, { title: "", weight: "0", days: "1" }])} testId="svc-q-add-phase">{t.s12_q_add_phase}</Btn><p className={`text-sm ${wsum === 100 ? "" : "text-danger"}`} data-testid="svc-q-wsum">{fmt(t.s12_q_wsum, { w: wsum, d: days })}</p></div>
      </section>
      <section><h3 className="font-semibold">{t.s12_q_split}</h3><p className="text-xs text-muted">{fmt(t.s12_q_split_hint, { max: MAX_DEPOSIT_PCT, ret: tpl.retention })}</p>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(["deposit", "progress", "handover", "retention"] as const).map((k) => <Field key={k} label={(t as Record<string, string>)[`s12_ms_${k}`] + " %"}><input className="field" inputMode="decimal" value={split[k]} onChange={(e) => setSplit((s) => ({ ...s, [k]: e.target.value }))} data-testid={`svc-q-split-${k}`} /></Field>)}
        </div>
        {plan.length > 0 && <p className="mt-2 text-xs text-muted" data-testid="svc-q-plan">{plan.map((m) => `${(t as Record<string, string>)[`s12_ms_${m.kind}`]} ${baht(m.amount, lang)}`).join(" · ")}</p>}
        {Math.abs(ssum - 100) > 1e-6 && <p className="text-sm text-danger">{t.s12_q_split_bad}</p>}
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.s12_q_start}><input className="field" type="date" value={start} onChange={(e) => setStart(e.target.value)} required data-testid="svc-q-start" /></Field>
        <Field label={t.s12_q_note}><input className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} data-testid="svc-q-note" /></Field>
      </div>
      <Btn type="submit" busy={busy} disabled={total <= 0 || wsum !== 100 || Math.abs(ssum - 100) > 1e-6 || !start} testId="svc-q-submit">{t.s12_q_submit}</Btn>
      <Err msg={err} />
    </form>
  );
}

// ───────────────────────── เริ่มงาน · รายงานรายวัน ─────────────────────────
export function StartWork({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  return <div><Btn busy={busy} onClick={() => void run(() => startWorkAction(orderId))} testId="svc-start-work">{t.s12_start_work}</Btn><Err msg={err} /></div>;
}

export type PhaseLite = { id: string; title: string; weight: number; status: string };
export function LogForm({ t, orderId, phases, progress, minPhotos, pending, attached = 0, today, existing }: {
  t: Dict; orderId: string; phases: PhaseLite[]; progress: number; minPhotos: number; pending: PendingPhoto[]; attached?: number; today: string;
  existing?: { summary: string; progress_pct: number; tasks: { t: string; done: boolean }[]; delay_reason: string | null; delay_days: number | null; issues: string | null } | null;
}) {
  const { busy, err, run } = useAct(t);
  const [summary, setSummary] = useState(existing?.summary ?? "");
  const [pct, setPct] = useState(existing?.progress_pct ?? progress);
  const [tasks, setTasks] = useState<{ t: string; done: boolean }[]>(existing?.tasks ?? []);
  const [newTask, setNewTask] = useState("");
  const [done, setDone] = useState<string[]>(phases.filter((p) => p.status === "done").map((p) => p.id));
  const [reason, setReason] = useState(existing?.delay_reason ?? "");
  const [delay, setDelay] = useState(String(existing?.delay_days ?? 0));
  const [issues, setIssues] = useState(existing?.issues ?? "");
  const have = pending.length + attached;
  const enough = have >= minPhotos;
  return (
    <form className="space-y-4" data-testid="svc-log-form" onSubmit={(e) => { e.preventDefault(); void run(() => saveLogAction(orderId, { date: today, summary, progress: pct, tasks, donePhaseIds: done, delayReason: reason || undefined, delayDays: reason ? num(delay) : undefined, issues })); }}>
      <div>
        <p className="text-sm font-medium">{t.s12_log_tasks}</p>
        <ul className="mt-1 space-y-1">{tasks.map((x, i) => <li key={i} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={x.done} onChange={() => setTasks((a) => a.map((y, j) => (j === i ? { ...y, done: !y.done } : y)))} className="size-5 accent-[var(--color-primary)]" aria-label={x.t} data-testid="svc-log-task" /><span className="flex-1">{x.t}</span><button type="button" onClick={() => setTasks((a) => a.filter((_, j) => j !== i))} className="px-2 text-muted" aria-label={t.s12_remove}>×</button></li>)}</ul>
        <div className="mt-1 flex gap-2"><input className="field" value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder={t.s12_log_task_ph} maxLength={160} aria-label={t.s12_log_task_ph} data-testid="svc-log-newtask" /><Btn variant="outline" disabled={newTask.trim().length < 1} onClick={() => { setTasks((a) => [...a, { t: newTask.trim(), done: true }]); setNewTask(""); }} testId="svc-log-addtask">{t.s12_add}</Btn></div>
      </div>
      {phases.length > 0 && (
        <fieldset><legend className="text-sm font-medium">{t.s12_log_phases}</legend>
          <div className="mt-1 grid gap-1">{phases.map((p) => <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={done.includes(p.id)} disabled={p.status === "done"} onChange={() => setDone((d) => (d.includes(p.id) ? d.filter((x) => x !== p.id) : [...d, p.id]))} className="size-5 accent-[var(--color-primary)]" data-testid={`svc-log-phase-${p.title}`} />{p.title} <span className="text-xs text-muted">({p.weight}%)</span></label>)}</div>
        </fieldset>
      )}
      <label className="block text-sm font-medium">{t.s12_log_progress}: <b data-testid="svc-log-pct-label">{pct}%</b>
        <input type="range" min={progress} max={100} value={Math.max(pct, progress)} onChange={(e) => setPct(Number(e.target.value))} className="mt-1 w-full accent-[var(--color-primary)]" data-testid="svc-log-pct" />
      </label>
      <Field label={t.s12_log_summary}><textarea className="field min-h-20" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={1500} data-testid="svc-log-summary" /></Field>
      <div>
        <p className="text-sm font-medium">{fmt(t.s12_log_photos, { n: minPhotos })}</p>
        <div className="mt-1"><PhotoUploader t={t} orderId={orderId} kind="log" pending={pending} /></div>
        <p className={`mt-1 text-xs ${enough ? "text-success" : "text-muted"}`} data-testid="svc-log-photo-count">{fmt(t.s12_log_photo_count, { n: have, min: minPhotos })}</p>
      </div>
      <details className="rounded-xl border border-line p-3"><summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{t.s12_log_problem}</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <Field label={t.s12_log_delay_reason}><select className="field" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="svc-log-reason"><option value="">—</option>{["weather", "material", "customer", "extra", "other"].map((r) => <option key={r} value={r}>{(t as Record<string, string>)[`s12_delay_${r}`]}</option>)}</select></Field>
          {reason && <Field label={t.s12_log_delay_days}><input className="field" inputMode="numeric" value={delay} onChange={(e) => setDelay(e.target.value)} data-testid="svc-log-delay" /></Field>}
        </div>
        <Field label={t.s12_log_issues}><textarea className="field mt-2 min-h-16" value={issues} onChange={(e) => setIssues(e.target.value)} maxLength={800} data-testid="svc-log-issues" /></Field>
      </details>
      <Btn type="submit" busy={busy} disabled={summary.trim().length < 3 || !enough} testId="svc-log-submit">{t.s12_log_send}</Btn>
      <Err msg={err} testId="svc-log-err" />
    </form>
  );
}

export function ChangeForm({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [amount, setAmount] = useState("0");
  const [days, setDays] = useState("0");
  return (
    <form className="space-y-3" data-testid="svc-change-form" onSubmit={(e) => { e.preventDefault(); void run(() => proposeChangeAction(orderId, { title, detail, amount: num(amount), daysDelta: num(days) }), () => { setTitle(""); setDetail(""); setAmount("0"); setDays("0"); }); }}>
      <Field label={t.s12_chg_title}><input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} data-testid="svc-chg-title" /></Field>
      <Field label={t.s12_chg_detail}><textarea className="field min-h-16" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={1000} data-testid="svc-chg-detail" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t.s12_chg_amount} hint={t.s12_chg_amount_hint}><input className="field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="svc-chg-amount" /></Field>
        <Field label={t.s12_chg_days} hint={t.s12_chg_days_hint}><input className="field" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} data-testid="svc-chg-days" /></Field>
      </div>
      <Btn type="submit" busy={busy} disabled={title.trim().length < 3} testId="svc-chg-send">{t.s12_chg_send}</Btn>
      <Err msg={err} />
    </form>
  );
}
export function CancelChange({ t, changeId }: { t: Dict; changeId: string }) {
  const { busy, err, run } = useAct(t);
  return <><Btn variant="outline" busy={busy} onClick={() => void run(() => cancelChangeAction(changeId))} testId="svc-chg-cancel">{t.s12_chg_cancel}</Btn><Err msg={err} /></>;
}

// ───────────────────────── ส่งตรวจรับ · แก้งาน ─────────────────────────
export function ReadyButton({ t, orderId, ready }: { t: Dict; orderId: string; ready: boolean }) {
  const { busy, err, run } = useAct(t);
  return <div><Btn busy={busy} disabled={!ready} onClick={() => void run(() => markReadyAction(orderId))} testId="svc-ready">{t.s12_mark_ready}</Btn>{!ready && <p className="mt-1 text-xs text-muted">{t.s12_ready_hint}</p>}<Err msg={err} /></div>;
}

export function DefectFix({ t, orderId, defectId, photos }: { t: Dict; orderId: string; defectId: string; photos: PendingPhoto[] }) {
  const { busy, err, run } = useAct(t);
  const [note, setNote] = useState("");
  return (
    <div className="mt-2 space-y-2" data-testid="svc-defect-fix">
      <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.s12_fix_note} maxLength={600} aria-label={t.s12_fix_note} data-testid="svc-fix-note" />
      <PhotoUploader t={t} orderId={orderId} kind="fix" refId={defectId} pending={photos} label={t.s12_add_fix_photo} testId="svc-fix-photo" />
      <Btn busy={busy} disabled={note.trim().length < 3} onClick={() => void run(() => fixDefectAction(defectId, note))} testId="svc-fix-send">{t.s12_fix_send}</Btn>
      <Err msg={err} />
    </div>
  );
}
export function ResubmitButton({ t, orderId, ok }: { t: Dict; orderId: string; ok: boolean }) {
  const { busy, err, run } = useAct(t);
  return <div><Btn busy={busy} disabled={!ok} onClick={() => void run(() => resubmitInspectionAction(orderId))} testId="svc-resubmit">{t.s12_resubmit}</Btn><Err msg={err} /></div>;
}

export function ClaimResolve({ t, claimId }: { t: Dict; claimId: string }) {
  const { busy, err, run } = useAct(t);
  const [res, setRes] = useState("");
  return (
    <div className="mt-2 space-y-2">
      <input className="field" value={res} onChange={(e) => setRes(e.target.value)} maxLength={600} placeholder={t.s12_claim_resolution} aria-label={t.s12_claim_resolution} data-testid="svc-claim-res" />
      <div className="flex flex-wrap gap-2">
        <Btn variant="outline" busy={busy} onClick={() => void run(() => resolveWarrantyClaimAction(claimId, "in_progress"))} testId="svc-claim-progress">{t.s12_claim_inprogress}</Btn>
        <Btn busy={busy} disabled={res.trim().length < 3} onClick={() => void run(() => resolveWarrantyClaimAction(claimId, "resolved", res))} testId="svc-claim-resolve">{t.s12_claim_resolve}</Btn>
      </div>
      <Err msg={err} />
    </div>
  );
}
