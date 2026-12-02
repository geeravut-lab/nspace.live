"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/lib/i18n/dict";
import { SEVERITIES } from "@/lib/services/rules";
import { declineJobAction } from "@/app/actions/services-provider";
import { acceptVisitJobAction, addFindingAction, confirmDeliveryAction, confirmVisitBookingAction, deleteFindingAction, deliverVisitAction } from "@/app/actions/services-visits";
import { Btn, Err, Field, useAct } from "./ui";
import { PhotoUploader, type PendingPhoto } from "./PhotoUploader";

const T = (t: Dict, k: string) => (t as Record<string, string>)[k] ?? k;

/** ผู้ให้บริการ: รับนัด (ราคาตายตัวตามที่ลูกค้าเห็นตอนขอ) → เลือกวันเริ่ม */
export function VisitAccept({ t, orderId, minDate }: { t: Dict; orderId: string; minDate: string }) {
  const router = useRouter();
  const { busy, err, run } = useAct(t);
  const [d, setD] = useState(minDate);
  const dec = useAct(t);
  return (
    <div className="space-y-3" data-testid="svc-visit-accept">
      <Field label={t.s12_visit_start}><input className="field" type="date" min={minDate} value={d} onChange={(e) => setD(e.target.value)} data-testid="svc-visit-start" /></Field>
      <div className="flex flex-wrap gap-2">
        <Btn busy={busy} disabled={!d} onClick={() => void run(() => acceptVisitJobAction(orderId, d))} testId="svc-visit-accept-btn">{t.s12_visit_accept}</Btn>
        <Btn variant="outline" busy={dec.busy} onClick={() => void dec.run(() => declineJobAction(orderId), () => router.push("/provider"))} testId="svc-decline">{t.s12_decline}</Btn>
      </div>
      <Err msg={err ?? dec.err} />
    </div>
  );
}

/** ลูกค้า: ยืนยันการจอง = เซ็นสัญญา (ล็อก SHA-256) → ไปชำระเต็มจำนวน */
export function VisitBooking({ t, orderId, preview }: { t: Dict; orderId: string; preview: string }) {
  const router = useRouter();
  const { busy, err, run } = useAct(t);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  return (
    <div className="space-y-4" data-testid="svc-visit-booking">
      <details className="rounded-2xl border border-line p-3" data-testid="svc-contract-preview">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t.s12_contract_read}</summary>
        <pre className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{preview}</pre>
        <p className="mt-2 text-xs text-muted">{t.s12_contract_note}</p>
      </details>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-5 accent-[var(--color-primary)]" data-testid="svc-agree" />{t.s12_agree}</label>
      <Field label={t.s12_sign_name} hint={t.s12_sign_hint}><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} data-testid="svc-sign-name" /></Field>
      <Btn busy={busy} disabled={!agree || name.trim().length < 2} testId="svc-visit-confirm" onClick={() => void run(() => confirmVisitBookingAction(orderId, name), (r) => { const pid = (r as { paymentId: string | null }).paymentId; if (pid) router.push(`/pay/${pid}`); })}>{t.s12_visit_confirm}</Btn>
      <Err msg={err} />
    </div>
  );
}

const SEV_CLS: Record<string, string> = {
  ok: "border-success text-success", minor: "border-line text-ink", major: "border-warning text-warning", critical: "border-danger text-danger",
};

/** ผู้ให้บริการ: เพิ่มข้อพบ (หัวข้อ + ความรุนแรง + ค่าซ่อมโดยประมาณ) */
export function FindingForm({ t, orderId, sections }: { t: Dict; orderId: string; sections: { value: string; label: string }[] }) {
  const { busy, err, run } = useAct(t);
  const [f, setF] = useState({ section: sections[0]?.value ?? "", severity: "ok", title: "", detail: "", costMin: "", costMax: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <form className="space-y-3" data-testid="svc-finding-form" onSubmit={(e) => { e.preventDefault(); void run(() => addFindingAction(orderId, f), () => setF((p) => ({ ...p, title: "", detail: "", costMin: "", costMax: "" }))); }}>
      <Field label={t.s12_fnd_section}>
        {sections.length ? (
          <select className="field" value={f.section} onChange={set("section")} data-testid="svc-fnd-section">{sections.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
        ) : <input className="field" value={f.section} onChange={set("section")} maxLength={120} required data-testid="svc-fnd-section" />}
      </Field>
      <fieldset><legend className="text-sm font-medium">{t.s12_fnd_severity}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {SEVERITIES.map((s) => (
            <label key={s} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-4 text-sm font-medium ${f.severity === s ? `${SEV_CLS[s]} bg-surface-2` : "border-line"}`}>
              <input type="radio" name="sev" value={s} checked={f.severity === s} onChange={set("severity")} className="size-4 accent-[var(--color-primary)]" data-testid={`svc-fnd-sev-${s}`} />{T(t, `s12_sev_${s}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={t.s12_fnd_title}><input className="field" value={f.title} onChange={set("title")} maxLength={160} required data-testid="svc-fnd-title" /></Field>
      <Field label={t.s12_fnd_detail}><textarea className="field min-h-20" value={f.detail} onChange={set("detail")} maxLength={1000} data-testid="svc-fnd-detail" /></Field>
      {f.severity !== "ok" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t.s12_fnd_cost_min}><input className="field" inputMode="decimal" value={f.costMin} onChange={set("costMin")} data-testid="svc-fnd-cmin" /></Field>
          <Field label={t.s12_fnd_cost_max}><input className="field" inputMode="decimal" value={f.costMax} onChange={set("costMax")} data-testid="svc-fnd-cmax" /></Field>
        </div>
      )}
      <Btn type="submit" busy={busy} disabled={f.title.trim().length < 3 || !f.section} testId="svc-fnd-add">{t.s12_fnd_add}</Btn>
      <Err msg={err} />
    </form>
  );
}

/** รูปหลักฐานของข้อพบ + ลบข้อพบ (ก่อนส่งมอบเท่านั้น) */
export function FindingTools({ t, orderId, findingId, photos }: { t: Dict; orderId: string; findingId: string; photos: PendingPhoto[] }) {
  const { busy, err, run } = useAct(t);
  return (
    <div className="mt-2 space-y-2" data-testid="svc-finding-tools">
      <PhotoUploader t={t} orderId={orderId} kind="finding" refId={findingId} pending={photos} label={t.s12_fnd_add_photo} testId="svc-fnd-photo" />
      <Btn variant="outline" busy={busy} onClick={() => void run(() => deleteFindingAction(findingId))} testId="svc-fnd-del">{t.s12_remove}</Btn>
      <Err msg={err} />
    </div>
  );
}

/** ผู้ให้บริการ: ส่งมอบ (รายงานตรวจต้องมีสรุป + ลงผลครบทุกหัวข้อ) */
export function DeliverVisit({ t, orderId, ready, needsReport, missing }: { t: Dict; orderId: string; ready: boolean; needsReport: boolean; missing: string[] }) {
  const { busy, err, run } = useAct(t);
  const [summary, setSummary] = useState("");
  const canSend = ready && (!needsReport || (summary.trim().length >= 10 && missing.length === 0));
  return (
    <div className="space-y-3" data-testid="svc-deliver">
      {needsReport && (
        <>
          <Field label={t.s12_rep_summary} hint={t.s12_rep_summary_hint}><textarea className="field min-h-24" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={2000} data-testid="svc-rep-summary" /></Field>
          {missing.length > 0 && <p className="text-sm text-warning" role="status" data-testid="svc-rep-missing">{t.s12_rep_missing}: {missing.join(" · ")}</p>}
        </>
      )}
      <Btn busy={busy} disabled={!canSend} onClick={() => void run(() => deliverVisitAction(orderId, summary))} testId="svc-deliver-btn">{needsReport ? t.s12_rep_deliver : t.s12_visit_deliver}</Btn>
      {!ready && <p className="text-xs text-muted">{t.s12_ready_hint}</p>}
      <Err msg={err} />
    </div>
  );
}

/** ลูกค้า: ยืนยันรับมอบ (ลงชื่อ) — ไม่พอใจให้เปิดข้อพิพาท */
export function ConfirmDelivery({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  const [name, setName] = useState("");
  const [rem, setRem] = useState("");
  return (
    <div className="space-y-3" data-testid="svc-confirm-delivery">
      <Field label={t.s12_sign_name} hint={t.s12_sign_hint}><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} data-testid="svc-sign-name" /></Field>
      <Field label={t.s12_accept_remarks}><textarea className="field min-h-16" value={rem} onChange={(e) => setRem(e.target.value)} maxLength={1000} data-testid="svc-accept-remarks" /></Field>
      <Btn busy={busy} disabled={name.trim().length < 2} onClick={() => void run(() => confirmDeliveryAction(orderId, name, rem))} testId="svc-confirm-delivery-btn">{t.s12_visit_receive}</Btn>
      <p className="text-xs text-muted">{t.s12_visit_receive_hint}</p>
      <Err msg={err} />
    </div>
  );
}
