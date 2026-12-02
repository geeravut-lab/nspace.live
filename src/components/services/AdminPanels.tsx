"use client";

import { useState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import { addPilotUserAction, removePilotUserAction, coordinatorDecisionAction, markPayoutPaidAction, matchOrderAction, resolveDisputeAction, reviewCredentialAction, reviewProviderAction, saveServiceTypeAction, staffCancelOrderAction, type TypePatch } from "@/app/actions/admin-services";
import { Btn, Err, Field, useAct } from "./ui";

export function MatchForm({ t, orderId, providers, current }: { t: Dict; orderId: string; providers: { id: string; name: string; rating: number; fit: boolean }[]; current: string | null }) {
  const { busy, err, run } = useAct(t);
  const [pid, setPid] = useState(current ?? providers.find((p) => p.fit)?.id ?? "");
  return (
    <div className="space-y-3" data-testid="svc-match-form">
      <Field label={t.s12_match_pick}>
        <select className="field" value={pid} onChange={(e) => setPid(e.target.value)} data-testid="svc-match-select">
          <option value="">—</option>
          {providers.map((p) => <option key={p.id} value={p.id}>{p.name} · ★ {p.rating.toFixed(1)}{p.fit ? "" : ` · ${t.s12_match_nofit}`}</option>)}
        </select>
      </Field>
      <Btn busy={busy} disabled={!pid} onClick={() => void run(() => matchOrderAction(orderId, pid))} testId="svc-match-send">{t.s12_match_send}</Btn>
      <Err msg={err} />
    </div>
  );
}

export function ProviderReview({ t, providerId, status }: { t: Dict; providerId: string; status: string }) {
  const { busy, err, run } = useAct(t);
  const [note, setNote] = useState("");
  return (
    <div className="mt-3 space-y-2" data-testid="svc-prov-review">
      <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.s12_review_note} maxLength={300} aria-label={t.s12_review_note} data-testid="svc-prov-note" />
      <div className="flex flex-wrap gap-2">
        {status !== "approved" && <Btn busy={busy} onClick={() => void run(() => reviewProviderAction(providerId, "approved", note))} testId="svc-prov-approve">{t.s12_approve}</Btn>}
        {status !== "rejected" && <Btn variant="outline" busy={busy} disabled={note.trim().length < 3} onClick={() => void run(() => reviewProviderAction(providerId, "rejected", note))} testId="svc-prov-reject">{t.s12_reject}</Btn>}
        {status === "approved" && <Btn variant="danger" busy={busy} disabled={note.trim().length < 3} onClick={() => void run(() => reviewProviderAction(providerId, "suspended", note))} testId="svc-prov-suspend">{t.s12_suspend}</Btn>}
      </div>
      <Err msg={err} />
    </div>
  );
}

export function CredReview({ t, credId }: { t: Dict; credId: string }) {
  const { busy, err, run } = useAct(t);
  const [note, setNote] = useState("");
  const [exp, setExp] = useState("");
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_9rem_auto_auto]" data-testid="svc-cred-review">
      <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.s12_review_note} maxLength={300} aria-label={t.s12_review_note} data-testid="svc-cred-note" />
      <input className="field" type="date" value={exp} onChange={(e) => setExp(e.target.value)} aria-label={t.s12_cred_expires} data-testid="svc-cred-exp" />
      <Btn busy={busy} onClick={() => void run(() => reviewCredentialAction(credId, "verified", note, exp))} testId="svc-cred-verify">{t.s12_cred_verify}</Btn>
      <Btn variant="outline" busy={busy} disabled={note.trim().length < 3} onClick={() => void run(() => reviewCredentialAction(credId, "rejected", note))} testId="svc-cred-reject">{t.s12_reject}</Btn>
      <div className="sm:col-span-4"><Err msg={err} /></div>
    </div>
  );
}

export function CoordinatorForm({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  const [note, setNote] = useState("");
  return (
    <div className="space-y-2" data-testid="svc-coord">
      <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.s12_coord_note} maxLength={600} aria-label={t.s12_coord_note} data-testid="svc-coord-note" />
      <div className="flex flex-wrap gap-2">
        <Btn busy={busy} disabled={note.trim().length < 3} onClick={() => void run(() => coordinatorDecisionAction(orderId, "accept", note))} testId="svc-coord-accept">{t.s12_coord_accept}</Btn>
        <Btn variant="outline" busy={busy} onClick={() => void run(() => coordinatorDecisionAction(orderId, "wait", note))} testId="svc-coord-wait">{t.s12_coord_wait}</Btn>
      </div>
      <Err msg={err} />
    </div>
  );
}

export function DisputeResolve({ t, disputeId, backOptions }: { t: Dict; disputeId: string; backOptions: string[] }) {
  const { busy, err, run } = useAct(t);
  const [res, setRes] = useState("");
  const [back, setBack] = useState(backOptions[0] ?? "in_progress");
  return (
    <div className="mt-2 space-y-2" data-testid="svc-dispute-resolve">
      <textarea className="field min-h-16" value={res} onChange={(e) => setRes(e.target.value)} maxLength={800} placeholder={t.s12_dispute_resolution} aria-label={t.s12_dispute_resolution} data-testid="svc-dres-text" />
      <Field label={t.s12_dispute_back}><select className="field" value={back} onChange={(e) => setBack(e.target.value)} data-testid="svc-dres-back">{backOptions.map((s) => <option key={s} value={s}>{(t as Record<string, string>)[`s12_st_${s}`] ?? s}</option>)}</select></Field>
      <Btn busy={busy} disabled={res.trim().length < 5} onClick={() => void run(() => resolveDisputeAction(disputeId, res, back))} testId="svc-dres-send">{t.s12_dispute_resolve}</Btn>
      <Err msg={err} />
    </div>
  );
}

export function StaffCancel({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  const [why, setWhy] = useState("");
  return (
    <div className="space-y-2" data-testid="svc-staff-cancel">
      <input className="field" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} placeholder={t.s12_cancel_reason} aria-label={t.s12_cancel_reason} data-testid="svc-staff-cancel-reason" />
      <Btn variant="danger" busy={busy} disabled={why.trim().length < 3} onClick={() => void run(() => staffCancelOrderAction(orderId, why))} testId="svc-staff-cancel-send">{t.s12_cancel_confirm}</Btn>
      <Err msg={err} />
    </div>
  );
}

export type TypeRow = TypePatch & { code: string; num: string; flow: string; wave: number };
export function TypeEditor({ t, row }: { t: Dict; row: TypeRow }) {
  const { busy, err, run } = useAct(t);
  const [f, setF] = useState({ ...row, unit_th: row.unit_th ?? "", unit_en: row.unit_en ?? "", optionsText: (Array.isArray(row.options) ? (row.options as { code: string; th: string; en: string; price: number }[]) : []).map((o) => `${o.code} | ${o.th} | ${o.en} | ${o.price}`).join("\n"), base_price: row.base_price == null ? "" : String(row.base_price), name_zh: row.name_zh ?? "", desc_th: row.desc_th ?? "", desc_en: row.desc_en ?? "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const n = (k: keyof typeof f) => Number(f[k]);
  const sum = n("deposit_pct") + n("progress_pct") + n("handover_pct") + n("retention_pct");
  return (
    <details className="rounded-2xl border border-line p-3" data-testid="svc-type-row" data-code={row.code}>
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 py-1">
        <b>{row.num}</b> <span className="flex-1">{row.name_th}</span>
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{row.flow}</span><span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">W{row.wave}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${row.active ? "bg-primary-soft text-primary" : "bg-surface-2 text-muted"}`}>{row.active ? t.s12_active : t.s12_inactive}</span>
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.active} onChange={set("active")} className="size-5 accent-[var(--color-primary)]" data-testid="svc-type-active" />{t.s12_type_active}</label>
        <Field label="TH"><input className="field" value={f.name_th} onChange={set("name_th")} maxLength={160} data-testid="svc-type-th" /></Field>
        <Field label="EN"><input className="field" value={f.name_en} onChange={set("name_en")} maxLength={160} /></Field>
        <Field label="中文"><input className="field" value={f.name_zh} onChange={set("name_zh")} maxLength={160} /></Field>
        <Field label={t.s12_type_price_mode}><select className="field" value={f.price_mode} onChange={set("price_mode")} data-testid="svc-type-mode"><option value="quote">{t.s12_price_quote}</option><option value="fixed">{t.s12_price_fixed}</option><option value="per_sqm">{t.s12_price_sqm}</option><option value="per_unit">{t.s12_price_unit}</option></select></Field>
        <Field label={t.s12_type_base_price}><input className="field" inputMode="decimal" value={f.base_price} onChange={set("base_price")} data-testid="svc-type-price" /></Field>
        <Field label={t.s12_type_fee}><input className="field" inputMode="decimal" value={f.fee_pct} onChange={set("fee_pct")} data-testid="svc-type-fee" /></Field>
        <Field label={t.s12_type_warranty}><input className="field" inputMode="numeric" value={f.warranty_days} onChange={set("warranty_days")} data-testid="svc-type-warranty" /></Field>
        <Field label={t.s12_type_photos}><input className="field" inputMode="numeric" value={f.min_photos} onChange={set("min_photos")} data-testid="svc-type-photos" /></Field>
        <Field label={t.s12_type_audience}><select className="field" value={f.audience} onChange={set("audience")} data-testid="svc-type-audience"><option value="public">{t.s12_aud_public}</option><option value="pilot">{t.s12_aud_pilot}</option></select></Field>
        {f.flow !== "project" && f.flow !== "referral" && <Field label={t.s12_type_report_mode}><select className="field" value={f.report_mode} onChange={set("report_mode")} data-testid="svc-type-report-mode"><option value="findings">{t.s12_rm_findings}</option><option value="files">{t.s12_rm_files}</option><option value="both">{t.s12_rm_both}</option></select></Field>}
        {f.price_mode === "per_unit" && <><Field label={`${t.s12_type_unit} TH`}><input className="field" value={f.unit_th} onChange={set("unit_th")} maxLength={30} data-testid="svc-type-unit-th" /></Field><Field label={`${t.s12_type_unit} EN`}><input className="field" value={f.unit_en} onChange={set("unit_en")} maxLength={30} /></Field></>}
        {f.flow === "report" && <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.recheck} onChange={set("recheck")} className="size-5 accent-[var(--color-primary)]" data-testid="svc-type-recheck" />{t.s12_type_recheck}</label>}
        {f.flow !== "project" && f.flow !== "referral" && <div className="sm:col-span-2"><Field label={t.s12_type_options} hint={t.s12_type_options_hint}><textarea className="field min-h-20 font-mono text-xs" value={f.optionsText} onChange={set("optionsText")} data-testid="svc-type-options" /></Field></div>}
        {f.flow === "recurring" && <><Field label={t.s12_type_visits}><input className="field" inputMode="numeric" value={f.visits} onChange={set("visits")} data-testid="svc-type-visits" /></Field><Field label={t.s12_type_visit_every}><input className="field" inputMode="numeric" value={f.visit_every_days} onChange={set("visit_every_days")} data-testid="svc-type-visit-every" /></Field></>}
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.requires_license} onChange={set("requires_license")} className="size-5 accent-[var(--color-primary)]" />{t.s12_type_license}</label>
        {(["deposit_pct", "progress_pct", "handover_pct", "retention_pct"] as const).map((k) => <Field key={k} label={(t as Record<string, string>)[`s12_type_${k}`]}><input className="field" inputMode="decimal" value={f[k]} onChange={set(k)} data-testid={`svc-type-${k}`} /></Field>)}
        <p className={`text-sm sm:col-span-2 ${Math.abs(sum - 100) < 1e-6 ? "text-muted" : "text-danger"}`}>{t.s12_type_sum}: {sum}%</p>
        <Field label={`${t.s12_type_desc} TH`}><textarea className="field min-h-16" value={f.desc_th} onChange={set("desc_th")} maxLength={600} /></Field>
        <Field label={`${t.s12_type_desc} EN`}><textarea className="field min-h-16" value={f.desc_en} onChange={set("desc_en")} maxLength={600} /></Field>
      </div>
      <div className="mt-3"><Btn busy={busy} disabled={Math.abs(sum - 100) > 1e-6} testId="svc-type-save" onClick={() => void run(() => saveServiceTypeAction(row.code, { ...f, base_price: f.base_price === "" ? null : Number(f.base_price), fee_pct: n("fee_pct"), deposit_pct: n("deposit_pct"), progress_pct: n("progress_pct"), handover_pct: n("handover_pct"), retention_pct: n("retention_pct"), warranty_days: n("warranty_days"), min_photos: n("min_photos"), visits: n("visits"), visit_every_days: n("visit_every_days"), options: f.optionsText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [code, th, en, price] = l.split("|").map((x) => x.trim()); return { code, th, en, price: Number(price) }; }) }))}>{t.s12_save}</Btn></div>
      <Err msg={err} />
    </details>
  );
}

/** บันทึกการโอนให้ผู้ให้บริการ (เลขอ้างอิง + หมายเหตุ) */
export function PayoutForm({ t, payoutId, ready }: { t: Dict; payoutId: string; ready: boolean }) {
  const { busy, err, run } = useAct(t);
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end" data-testid="payout-form">
      <Field label={t.s12_po_ref}><input className="field" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={120} data-testid="payout-ref" /></Field>
      <Field label={t.s12_po_note}><input className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} data-testid="payout-note" /></Field>
      <Btn busy={busy} disabled={!ready || ref.trim().length < 3} testId="payout-pay" onClick={() => void run(() => markPayoutPaidAction(payoutId, ref, note))}>{t.s12_po_mark}</Btn>
      {!ready && <p className="text-xs text-warning sm:col-span-3" data-testid="payout-uncollected">{t.s12_po_uncollected}</p>}
      <div className="sm:col-span-3"><Err msg={err} /></div>
    </div>
  );
}

/** เพิ่ม/ลบผู้ทดลอง (โหมด pilot) */
export function PilotForm({ t }: { t: Dict }) {
  const { busy, err, run } = useAct(t);
  const [email, setEmail] = useState("");
  return (
    <div className="space-y-2" data-testid="pilot-form">
      <Field label={t.s12_pilot_email}><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} data-testid="pilot-email" /></Field>
      <Btn busy={busy} disabled={email.trim().length < 5} testId="pilot-add" onClick={() => void run(() => addPilotUserAction(email), () => setEmail(""))}>{t.s12_pilot_add}</Btn>
      <Err msg={err} />
    </div>
  );
}
export function PilotRemove({ t, userId }: { t: Dict; userId: string }) {
  const { busy, err, run } = useAct(t);
  return <><Btn variant="outline" busy={busy} testId="pilot-remove" onClick={() => void run(() => removePilotUserAction(userId))}>{t.s12_remove}</Btn><Err msg={err} /></>;
}
