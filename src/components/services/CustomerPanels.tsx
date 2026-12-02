"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/lib/i18n/dict";
import { fmt } from "@/lib/i18n/dict";
import { PROVINCES } from "@/lib/geo/provinces";
import { RATING_KEYS } from "@/lib/services/rules";
import {
  acceptQuoteAction, acceptWorkAction, addInspectionItemAction, cancelOrderAction, createServiceOrderAction, decideChangeAction, openDisputeAction, openWarrantyClaimAction,
  requestQuoteRevisionAction, setInspectionItemAction, submitInspectionAction, submitReviewAction, waiveItemAction,
} from "@/app/actions/services";
import { Btn, Err, Field, useAct } from "./ui";
import { PhotoUploader } from "./PhotoUploader";

// ───────────────────────── ขอบริการ ─────────────────────────
export function RequestForm({ t, lang, code, signedIn, prefill, price }: { t: Dict; lang: "th" | "en"; code: string; signedIn: boolean; prefill?: { listingId: string; title: string; address: string; province: string; listingTitle: string; description?: string; fromReport?: boolean } | null; price?: { mode: string; base: number | null; visits: number; every: number; flow: string } }) {
  const router = useRouter();
  const { busy, err, run } = useAct(t);
  const [f, setF] = useState({ title: prefill?.fromReport ? `${t.s12_repair_prefix} ${prefill.title}`.slice(0, 140) : "", description: prefill?.description ?? "", address: prefill?.address ?? "", province: prefill?.province ?? "", areaSqm: "", budgetMin: "", budgetMax: "", desiredDate: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  if (!signedIn) return <a href={`/login?next=/services/${code}`} className="btn btn-primary min-h-11" data-testid="svc-login">{t.s12_login_to_request}</a>;
  return (
    <form className="space-y-4" data-testid="svc-request-form" onSubmit={(e) => { e.preventDefault(); void run(() => createServiceOrderAction({ code, ...f, listingId: prefill?.listingId || undefined }), (r) => router.push(`/my-services/${(r as { id: string }).id}`)); }}>
      {prefill && <p className="rounded-xl bg-primary-soft p-3 text-sm" data-testid={prefill.fromReport ? "svc-req-from-report" : "svc-req-from-listing"}>{fmt(prefill.fromReport ? t.s12_req_from_report : t.s12_req_from_listing, { title: prefill.listingTitle })}</p>}
      <Field label={t.s12_req_title} hint={t.s12_req_title_hint}><input className="field" value={f.title} onChange={set("title")} maxLength={140} required data-testid="svc-req-title" /></Field>
      <Field label={t.s12_req_desc}><textarea className="field min-h-28" value={f.description} onChange={set("description")} maxLength={2000} data-testid="svc-req-desc" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.s12_req_address}><input className="field" value={f.address} onChange={set("address")} maxLength={240} data-testid="svc-req-address" /></Field>
        <Field label={t.s12_req_province}>
          <select className="field" value={f.province} onChange={set("province")} data-testid="svc-req-province"><option value="">—</option>{PROVINCES.map((p) => <option key={p.key} value={p.key}>{lang === "en" ? p.en : p.th}</option>)}</select>
        </Field>
        <Field label={t.s12_req_area}><input className="field" inputMode="decimal" value={f.areaSqm} onChange={set("areaSqm")} data-testid="svc-req-area" /></Field>
        <Field label={t.s12_req_date}><input className="field" type="date" value={f.desiredDate} onChange={set("desiredDate")} data-testid="svc-req-date" /></Field>
        <Field label={t.s12_req_budget_min}><input className="field" inputMode="decimal" value={f.budgetMin} onChange={set("budgetMin")} data-testid="svc-req-bmin" /></Field>
        <Field label={t.s12_req_budget_max}><input className="field" inputMode="decimal" value={f.budgetMax} onChange={set("budgetMax")} data-testid="svc-req-bmax" /></Field>
      </div>
      {price && price.base ? <PriceBox t={t} lang={lang} price={price} area={Number(String(f.areaSqm).replace(/,/g, "")) || 0} /> : null}
      <p className="rounded-xl bg-surface-2 p-3 text-sm">{price && price.base ? t.s12_req_visit_note : t.s12_req_no_charge}</p>
      <Btn type="submit" busy={busy} testId="svc-req-submit">{t.s12_req_submit}</Btn>
      <Err msg={err} />
    </form>
  );
}

/** ราคาตายตัวของบริการนัดเข้าทำ (ตามราคา/พื้นที่) — ลูกค้าเห็นก่อนกดขอ */
function PriceBox({ t, lang, price, area }: { t: Dict; lang: "th" | "en"; price: { mode: string; base: number | null; visits: number; every: number; flow: string }; area: number }) {
  const base = price.base ?? 0;
  const total = price.mode === "per_sqm" ? (area > 0 ? Math.round(base * area * 100) / 100 : null) : base;
  const fmtB = (n: number) => `฿${n.toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 2 })}`;
  return (
    <div className="rounded-xl border border-gold bg-gold-light/30 p-3 text-sm" data-testid="svc-req-price">
      <p className="font-semibold">{price.mode === "per_sqm" ? fmt(t.s12_price_per_sqm, { rate: fmtB(base) }) : t.s12_price_fixed}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums" data-testid="svc-req-total">{total != null ? fmtB(total) : t.s12_price_need_area}</p>
      {price.flow === "recurring" && price.visits > 1 && <p className="mt-1 text-xs text-muted">{fmt(t.s12_price_visits, { n: price.visits, d: price.every })}</p>}
      <p className="mt-1 text-xs text-muted">{t.s12_price_terms}</p>
    </div>
  );
}

export function CancelOrder({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState("");
  if (!open) return <Btn variant="outline" onClick={() => setOpen(true)} testId="svc-cancel-open">{t.s12_cancel_order}</Btn>;
  return (
    <div className="space-y-2" data-testid="svc-cancel-box">
      <Field label={t.s12_cancel_reason}><input className="field" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} data-testid="svc-cancel-reason" /></Field>
      <div className="flex gap-2"><Btn variant="danger" busy={busy} onClick={() => void run(() => cancelOrderAction(orderId, why))} testId="svc-cancel-confirm">{t.s12_cancel_confirm}</Btn><Btn variant="outline" onClick={() => setOpen(false)}>{t.s12_back}</Btn></div>
      <Err msg={err} />
    </div>
  );
}

// ───────────────────────── ใบเสนอราคา → เซ็นสัญญา ─────────────────────────
export function QuoteDecision({ t, orderId, quoteId, contractPreview }: { t: Dict; orderId: string; quoteId: string; contractPreview: string }) {
  const router = useRouter();
  const { busy, err, run } = useAct(t);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [note, setNote] = useState("");
  const [rev, setRev] = useState(false);
  return (
    <div className="space-y-4" data-testid="svc-quote-decision">
      <details className="rounded-2xl border border-line p-3" data-testid="svc-contract-preview">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t.s12_contract_read}</summary>
        <pre className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{contractPreview}</pre>
        <p className="mt-2 text-xs text-muted">{t.s12_contract_note}</p>
      </details>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-5 accent-[var(--color-primary)]" data-testid="svc-agree" />{t.s12_agree}</label>
      <Field label={t.s12_sign_name} hint={t.s12_sign_hint}><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} data-testid="svc-sign-name" /></Field>
      <div className="flex flex-wrap gap-2">
        <Btn busy={busy} disabled={!agree || name.trim().length < 2} testId="svc-accept-quote" onClick={() => void run(() => acceptQuoteAction(orderId, quoteId, name), (r) => { const pid = (r as { paymentId: string | null }).paymentId; if (pid) router.push(`/pay/${pid}`); })}>{t.s12_accept_sign}</Btn>
        <Btn variant="outline" onClick={() => setRev((v) => !v)} testId="svc-revise-open">{t.s12_ask_revision}</Btn>
      </div>
      {rev && (
        <div className="space-y-2">
          <Field label={t.s12_revision_note}><textarea className="field min-h-20" value={note} onChange={(e) => setNote(e.target.value)} maxLength={800} data-testid="svc-revise-note" /></Field>
          <Btn variant="outline" busy={busy} onClick={() => void run(() => requestQuoteRevisionAction(orderId, note))} testId="svc-revise-send">{t.s12_send}</Btn>
        </div>
      )}
      <Err msg={err} />
    </div>
  );
}

// ───────────────────────── งานเพิ่ม-ลด ─────────────────────────
export function ChangeDecision({ t, changeId }: { t: Dict; changeId: string }) {
  const { busy, err, run } = useAct(t);
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <Btn busy={busy} onClick={() => void run(() => decideChangeAction(changeId, true))} testId="svc-change-approve">{t.s12_approve}</Btn>
      <Btn variant="outline" busy={busy} onClick={() => void run(() => decideChangeAction(changeId, false))} testId="svc-change-reject">{t.s12_reject}</Btn>
      <Err msg={err} />
    </div>
  );
}

// ───────────────────────── ตรวจรับ ─────────────────────────
export type InspItem = { id: string; title: string; status: string; note: string | null; custom: boolean };
export function InspectionChecklist({ t, orderId, inspectionId, items, round, photos }: { t: Dict; orderId: string; inspectionId: string; items: InspItem[]; round: number; photos: Record<string, { id: string; url: string }[]> }) {
  const { busy, err, run } = useAct(t);
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries(items.map((i) => [i.id, i.note ?? ""])));
  const [newItem, setNewItem] = useState("");
  const pass = items.filter((i) => i.status === "pass" || i.status === "waived").length;
  const fail = items.filter((i) => i.status === "fail").length;
  const pending = items.filter((i) => i.status === "pending").length;
  const set = (id: string, status: "pass" | "fail" | "pending") => void run(() => setInspectionItemAction(id, status, notes[id]));
  const pct = items.length ? Math.round((pass / items.length) * 100) : 0;
  return (
    <div data-testid="svc-inspection" data-round={round}>
      <div className="flex items-center gap-4 rounded-2xl bg-surface-2 p-3">
        <div className="grid size-14 place-items-center rounded-full text-sm font-bold" style={{ background: `conic-gradient(var(--c-primary) ${pct * 3.6}deg, var(--c-line) 0)` }}><span className="grid size-11 place-items-center rounded-full bg-surface" data-testid="svc-insp-ring">{pass}/{items.length}</span></div>
        <p className="text-sm" data-testid="svc-insp-summary">{fmt(t.s12_insp_summary, { pass, fail, pending })}</p>
      </div>
      <ul className="mt-3 divide-y divide-line">
        {items.map((i) => (
          <li key={i.id} className="py-3" data-testid="svc-insp-item" data-status={i.status}>
            <p className="font-medium">{i.title}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={i.title}>
              <button type="button" disabled={busy} onClick={() => set(i.id, "pass")} aria-pressed={i.status === "pass"} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${i.status === "pass" ? "bg-primary text-on-primary" : "border border-line"}`} data-testid="svc-item-pass">✓ {t.s12_pass}</button>
              <button type="button" disabled={busy} onClick={() => set(i.id, "fail")} aria-pressed={i.status === "fail"} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${i.status === "fail" ? "bg-danger text-white" : "border border-line"}`} data-testid="svc-item-fail">✗ {t.s12_fail}</button>
              {i.status === "waived" && <span className="rounded-full bg-gold-light/60 px-3 py-1 text-xs font-semibold text-navy">{t.s12_waived}</span>}
            </div>
            {(i.status === "fail" || i.status === "waived") && (
              <div className="mt-2 space-y-2">
                <input className="field" placeholder={t.s12_fail_note} value={notes[i.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [i.id]: e.target.value }))} onBlur={() => i.status === "fail" && set(i.id, "fail")} maxLength={600} data-testid="svc-item-note" />
                {i.status === "fail" && <PhotoSlot t={t} orderId={orderId} refId={i.id} photos={photos[i.id] ?? []} />}
                {i.status === "fail" && <WaiveButton t={t} itemId={i.id} note={notes[i.id] ?? ""} />}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <input className="field" placeholder={t.s12_add_item} value={newItem} onChange={(e) => setNewItem(e.target.value)} maxLength={200} data-testid="svc-new-item" />
        <Btn variant="outline" busy={busy} disabled={newItem.trim().length < 1} onClick={() => void run(() => addInspectionItemAction(inspectionId, newItem), () => setNewItem(""))} testId="svc-add-item">{t.s12_add}</Btn>
      </div>
      <div className="mt-4"><Btn busy={busy} disabled={pending > 0} onClick={() => void run(() => submitInspectionAction(inspectionId))} testId="svc-submit-inspection">{fail > 0 ? fmt(t.s12_send_rework, { n: fail }) : t.s12_submit_inspection}</Btn></div>
      <Err msg={err} />
    </div>
  );
}
function PhotoSlot({ t, orderId, refId, photos }: { t: Dict; orderId: string; refId: string; photos: { id: string; url: string }[] }) {
  return (
    <div>
      {photos.length > 0 && <ul className="mb-2 grid grid-cols-4 gap-2 sm:grid-cols-6">{photos.map((p) => <li key={p.id}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={p.url} alt="" className="aspect-square w-full rounded-lg border border-line object-cover" /></li>)}</ul>}
      <PhotoUploader t={t} orderId={orderId} kind="inspection" refId={refId} label={t.s12_add_evidence} testId="svc-insp-photo" />
    </div>
  );
}
function WaiveButton({ t, itemId, note }: { t: Dict; itemId: string; note: string }) {
  const { busy, err, run } = useAct(t);
  return <div><Btn variant="outline" busy={busy} disabled={note.trim().length < 3} onClick={() => void run(() => waiveItemAction(itemId, note))} testId="svc-item-waive">{t.s12_accept_with_remark}</Btn><Err msg={err} /></div>;
}

export function SignOff({ t, orderId }: { t: Dict; orderId: string }) {
  const router = useRouter();
  const { busy, err, run } = useAct(t);
  const [name, setName] = useState("");
  const [remarks, setRemarks] = useState("");
  return (
    <div className="space-y-3 rounded-2xl border border-primary/40 bg-primary-soft p-4" data-testid="svc-signoff">
      <h3 className="font-semibold">{t.s12_signoff_title}</h3>
      <p className="text-sm">{t.s12_signoff_desc}</p>
      <Field label={t.s12_sign_name}><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} data-testid="svc-accept-name" /></Field>
      <Field label={t.s12_signoff_remarks}><textarea className="field min-h-16" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} data-testid="svc-accept-remarks" /></Field>
      <Btn busy={busy} disabled={name.trim().length < 2} testId="svc-accept-work" onClick={() => void run(() => acceptWorkAction(orderId, name, remarks), (r) => { const pid = (r as { paymentId: string | null }).paymentId; if (pid) router.push(`/pay/${pid}`); })}>{t.s12_signoff_btn}</Btn>
      <Err msg={err} />
    </div>
  );
}

// ───────────────────────── ประกัน · รีวิว · ข้อพิพาท ─────────────────────────
export function WarrantyForm({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  return (
    <form className="space-y-3" data-testid="svc-claim-form" onSubmit={(e) => { e.preventDefault(); void run(() => openWarrantyClaimAction(orderId, title, detail), () => { setTitle(""); setDetail(""); }); }}>
      <Field label={t.s12_claim_title}><input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} data-testid="svc-claim-title" /></Field>
      <Field label={t.s12_claim_detail}><textarea className="field min-h-20" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={1000} data-testid="svc-claim-detail" /></Field>
      <Btn type="submit" busy={busy} disabled={title.trim().length < 3} testId="svc-claim-send">{t.s12_claim_send}</Btn>
      <Err msg={err} />
    </form>
  );
}

export function ReviewForm({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  const [r, setR] = useState<Record<string, number>>(() => Object.fromEntries(RATING_KEYS.map((k) => [k, 5])));
  const [comment, setComment] = useState("");
  return (
    <form className="space-y-3" data-testid="svc-review-form" onSubmit={(e) => { e.preventDefault(); void run(() => submitReviewAction(orderId, r, comment)); }}>
      {RATING_KEYS.map((k) => (
        <div key={k} className="flex items-center justify-between gap-3">
          <span className="text-sm">{(t as Record<string, string>)[`s12_rate_${k}`]}</span>
          <div role="radiogroup" aria-label={(t as Record<string, string>)[`s12_rate_${k}`]} className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={r[k] === n} onClick={() => setR((x) => ({ ...x, [k]: n }))} className={`grid size-10 place-items-center rounded-full text-sm font-semibold ${r[k] >= n ? "bg-gold text-navy-deep" : "border border-line"}`} data-testid={`svc-rate-${k}-${n}`}>{n}</button>)}
          </div>
        </div>
      ))}
      <Field label={t.s12_review_comment}><textarea className="field min-h-16" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={800} data-testid="svc-review-comment" /></Field>
      <Btn type="submit" busy={busy} testId="svc-review-send">{t.s12_review_send}</Btn>
      <Err msg={err} />
    </form>
  );
}

export function DisputeForm({ t, orderId }: { t: Dict; orderId: string }) {
  const { busy, err, run } = useAct(t);
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="text-sm text-muted underline" data-testid="svc-dispute-open">{t.s12_dispute_open}</button>;
  return (
    <div className="space-y-2 rounded-2xl border border-danger/40 p-3" data-testid="svc-dispute-box">
      <p className="text-sm">{t.s12_dispute_desc}</p>
      <textarea className="field min-h-20" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={1000} aria-label={t.s12_dispute_reason} data-testid="svc-dispute-reason" />
      <div className="flex gap-2"><Btn variant="danger" busy={busy} disabled={why.trim().length < 5} onClick={() => void run(() => openDisputeAction(orderId, why))} testId="svc-dispute-send">{t.s12_dispute_send}</Btn><Btn variant="outline" onClick={() => setOpen(false)}>{t.s12_back}</Btn></div>
      <Err msg={err} />
    </div>
  );
}
