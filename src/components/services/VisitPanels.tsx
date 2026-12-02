"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { SEVERITIES } from "@/lib/services/rules";
import { declineJobAction } from "@/app/actions/services-provider";
import { supabaseBrowser } from "@/lib/supabase/client";
import { openWarrantyClaimAction } from "@/app/actions/services";
import { acceptVisitJobAction, addDeliverableLinkAction, addFindingAction, deleteDeliverableAction, registerDeliverableAction, requestDeliverableUploadAction, confirmDeliveryAction, confirmVisitBookingAction, deleteFindingAction, deliverVisitAction, recheckFindingAction } from "@/app/actions/services-visits";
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
  ok: "border-success text-ink", minor: "border-line text-ink", major: "border-warning text-ink", critical: "border-danger text-ink",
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
export function DeliverVisit({ t, orderId, ready, needsReport, missing, fileCount = null }: { t: Dict; orderId: string; ready: boolean; needsReport: boolean; missing: string[]; fileCount?: number | null }) {
  const { busy, err, run } = useAct(t);
  const [summary, setSummary] = useState("");
  const canSend = ready && (!needsReport || (summary.trim().length >= 10 && missing.length === 0)) && (fileCount === null || fileCount > 0);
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
      {fileCount === 0 && <p className="text-sm text-warning" role="status" data-testid="svc-dlv-missing">{t.s12_dlv_missing}</p>}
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

// ───────────────────────── ไฟล์ส่งมอบ (12-F2) ─────────────────────────
export function DeliverableDelete({ t, id }: { t: Dict; id: string }) {
  const { busy, err, run } = useAct(t);
  return <><Btn variant="outline" busy={busy} onClick={() => void run(() => deleteDeliverableAction(id))} testId="svc-dlv-del">{t.s12_remove}</Btn><Err msg={err} /></>;
}
/** ผู้ให้บริการ: อัปโหลดไฟล์ตรงเข้าที่เก็บ (ขนาดสูงสุด 25 MB ต่อไฟล์) หรือแนบลิงก์วิดีโอ/ทัวร์ */
export function DeliverablesPanel({ t, orderId }: { t: Dict; orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const link = useAct(t);
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setErr(null);
    try {
      for (const f of Array.from(files).slice(0, 10)) {
        const r = await requestDeliverableUploadAction(orderId, f.name, f.size);
        if (!r.ok) { setErr(errorText(r.code, t)); break; }
        const up = await supabaseBrowser().storage.from("service-deliverables").uploadToSignedUrl(r.path, r.token, f, { contentType: f.type || undefined });
        if (up.error) { setErr(t.err_unknown); break; }
        const reg = await registerDeliverableAction(orderId, r.path, label || f.name);
        if (!reg.ok) { setErr(errorText(reg.code, t)); break; }
      }
      setLabel("");
    } catch { setErr(t.err_unknown); } finally { setBusy(false); router.refresh(); }
  }
  return (
    <div className="space-y-4" data-testid="svc-dlv-panel">
      <div>
        <Field label={t.s12_dlv_label}><input className="field" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={160} data-testid="svc-dlv-label" /></Field>
        <label className="btn btn-outline mt-2 min-h-11 cursor-pointer" aria-disabled={busy}>
          {busy ? <span className="ns-spinner size-4" aria-hidden /> : <span aria-hidden>📎</span>}
          <span>{t.s12_dlv_upload}</span>
          <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.zip" className="sr-only" disabled={busy} onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} data-testid="svc-dlv-input" />
        </label>
        <p className="mt-1 text-xs text-muted">{t.s12_dlv_hint}</p>
        {err && <p role="alert" className="mt-1 text-sm text-danger" data-testid="svc-dlv-err">{err}</p>}
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label={t.s12_dlv_link_url} hint={t.s12_dlv_link_hint}><input className="field" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={600} data-testid="svc-dlv-url" /></Field>
        <Btn busy={link.busy} disabled={url.trim().length < 12} testId="svc-dlv-link-add" onClick={() => void link.run(() => addDeliverableLinkAction(orderId, url, label), () => { setUrl(""); setLabel(""); })}>{t.s12_dlv_link_add}</Btn>
      </div>
      <Err msg={link.err} />
    </div>
  );
}

// ───────────────────────── ตรวจซ้ำ (12-F3) ─────────────────────────
/** ลูกค้า: ขอตรวจซ้ำรายการที่ผู้พัฒนาแก้แล้ว (เปิดเป็นคำขอในช่วงติดตาม) */
export function RequestRecheck({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  return <div><Btn busy={busy} testId="svc-recheck-request" onClick={() => void run(() => openWarrantyClaimAction(orderId, t.s12_rc_claim_title, t.s12_rc_claim_detail))}>{t.s12_rc_request}</Btn><p className="mt-1 text-xs text-muted">{t.s12_rc_request_hint}</p><Err msg={err} /></div>;
}
/** ผู้ตรวจ: บันทึกผลตรวจซ้ำรายข้อ + รูปหลังแก้ */
export function RecheckRow({ t, orderId, f, photos }: { t: Dict; orderId: string; f: { id: string; title: string; severity: string; fix_status?: string | null; fix_note?: string | null }; photos: PendingPhoto[] }) {
  const { busy, err, run } = useAct(t);
  const [note, setNote] = useState(f.fix_note ?? "");
  return (
    <li className="rounded-xl border border-line p-3 text-sm" data-testid="svc-recheck-row" data-fix={f.fix_status ?? ""}>
      <div className="flex flex-wrap items-center justify-between gap-2"><b>{f.title}</b><span className="text-xs text-muted">{T(t, `s12_sev_${f.severity}`)}{f.fix_status ? ` · ${T(t, `s12_fix_${f.fix_status}`)}` : ""}</span></div>
      <input className="field mt-2" value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} placeholder={t.s12_fix_note} aria-label={t.s12_fix_note} data-testid="svc-recheck-note" />
      <div className="mt-2 flex flex-wrap gap-2">
        <Btn busy={busy} testId="svc-recheck-fixed" onClick={() => void run(() => recheckFindingAction(f.id, "fixed", note))}>{t.s12_fix_fixed}</Btn>
        <Btn variant="outline" busy={busy} testId="svc-recheck-notfixed" onClick={() => void run(() => recheckFindingAction(f.id, "not_fixed", note))}>{t.s12_fix_not_fixed}</Btn>
      </div>
      <div className="mt-2"><PhotoUploader t={t} orderId={orderId} kind="finding" refId={f.id} stage="after" pending={photos} label={t.s12_rc_photo} testId="svc-recheck-photo" /></div>
      <Err msg={err} />
    </li>
  );
}
