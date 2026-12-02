"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/lib/i18n/dict";
import { fmt } from "@/lib/i18n/dict";
import { createReferralAction, issuePartnerLinkAction, partnerUpdateAction, savePartnerAction, updateReferralAdminAction, withdrawReferralAction } from "@/app/actions/referrals";
import { Btn, Err, Field, useAct } from "./ui";

const T = (t: Dict, k: string) => (t as Record<string, string>)[k] ?? k;
type Partner = { id: string; name: string };

/** ฟอร์มขอให้ส่งต่อพันธมิตร (สินเชื่อ/ประกัน) — เลือกพันธมิตรเอง (ไม่แนะนำเจาะจง) + ติ๊กยินยอมที่ระบุชื่อพันธมิตร */
export function ReferralForm({ t, code, kind, partners, listingId, prefill }: { t: Dict; code: string; kind: "loan" | "insurance"; partners: Partner[]; listingId?: string; prefill?: { price?: string; amount?: string; term?: string } }) {
  const router = useRouter();
  const { busy, err, run } = useAct(t);
  const [picked, setPicked] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [f, setF] = useState<Record<string, string>>({ name: "", phone: "", purpose: "buy", income: "30_60", employment: "salaried", price: prefill?.price ?? "", amount: prefill?.amount ?? "", term: prefill?.term ?? "30", cover: "home", value: prefill?.price ?? "", note: "" });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const names = partners.filter((p) => picked.includes(p.id)).map((p) => p.name).join(", ");
  if (partners.length === 0) return <p className="rounded-xl bg-surface-2 p-3 text-sm" data-testid="ref-no-partner">{t.s12_ref_no_partner}</p>;
  return (
    <form className="space-y-4" data-testid="ref-form" onSubmit={(e) => { e.preventDefault(); void run(() => createReferralAction({ code, partnerIds: picked, consent, listingId, form: f }), () => router.push("/my-services/referrals")); }}>
      <fieldset><legend className="text-sm font-medium">{t.s12_ref_partners}</legend>
        <p className="text-xs text-muted">{t.s12_ref_partners_hint}</p>
        <div className="mt-2 grid gap-1">{partners.map((p) => <label key={p.id} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={picked.includes(p.id)} onChange={() => setPicked((x) => (x.includes(p.id) ? x.filter((y) => y !== p.id) : [...x, p.id]))} className="size-5 accent-[var(--color-primary)]" data-testid={`ref-partner-${p.id}`} />{p.name}</label>)}</div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.s12_ref_name}><input className="field" value={f.name} onChange={set("name")} maxLength={120} required data-testid="ref-name" /></Field>
        <Field label={t.s12_ref_phone}><input className="field" inputMode="tel" value={f.phone} onChange={set("phone")} maxLength={20} required data-testid="ref-phone" /></Field>
        {kind === "loan" ? (
          <>
            <Field label={t.s12_ref_purpose}><select className="field" value={f.purpose} onChange={set("purpose")} data-testid="ref-purpose">{["buy", "refinance", "construct"].map((k) => <option key={k} value={k}>{T(t, `s12_ref_purpose_${k}`)}</option>)}</select></Field>
            <Field label={t.s12_ref_price}><input className="field" inputMode="decimal" value={f.price} onChange={set("price")} data-testid="ref-price" /></Field>
            <Field label={t.s12_ref_amount}><input className="field" inputMode="decimal" value={f.amount} onChange={set("amount")} required data-testid="ref-amount" /></Field>
            <Field label={t.s12_ref_term}><input className="field" inputMode="numeric" value={f.term} onChange={set("term")} data-testid="ref-term" /></Field>
            <Field label={t.s12_ref_income}><select className="field" value={f.income} onChange={set("income")} data-testid="ref-income">{["lt30", "30_60", "60_100", "gt100"].map((k) => <option key={k} value={k}>{T(t, `s12_ref_income_${k}`)}</option>)}</select></Field>
            <Field label={t.s12_ref_employ}><select className="field" value={f.employment} onChange={set("employment")} data-testid="ref-employ">{["salaried", "self", "business", "other"].map((k) => <option key={k} value={k}>{T(t, `s12_ref_employ_${k}`)}</option>)}</select></Field>
          </>
        ) : (
          <>
            <Field label={t.s12_ref_cover}><select className="field" value={f.cover} onChange={set("cover")} data-testid="ref-cover">{["home", "fire", "loan_life", "other"].map((k) => <option key={k} value={k}>{T(t, `s12_ref_cover_${k}`)}</option>)}</select></Field>
            <Field label={t.s12_ref_value}><input className="field" inputMode="decimal" value={f.value} onChange={set("value")} data-testid="ref-value" /></Field>
          </>
        )}
      </div>
      <Field label={t.s12_ref_note}><textarea className="field min-h-20" value={f.note} onChange={set("note")} maxLength={500} data-testid="ref-note" /></Field>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-5 accent-[var(--color-primary)]" data-testid="ref-consent" /><span>{fmt(kind === "loan" ? t.s12_ref_consent_loan : t.s12_ref_consent_ins, { partners: names || t.s12_ref_pick_first })}</span></label>
      <p className="text-xs text-muted">{t.s12_ref_disclaimer}</p>
      <Btn type="submit" busy={busy} disabled={!consent || picked.length === 0 || f.name.trim().length < 2 || f.phone.trim().length < 8} testId="ref-submit">{t.s12_ref_submit}</Btn>
      <Err msg={err} />
    </form>
  );
}

export function WithdrawReferral({ t, id }: { t: Dict; id: string }) {
  const { busy, err, run } = useAct(t);
  return <><Btn variant="outline" busy={busy} testId="ref-withdraw" onClick={() => void run(() => withdrawReferralAction(id))}>{t.s12_ref_withdraw}</Btn><Err msg={err} /></>;
}

/** เจ้าหน้าที่: ออกลิงก์ให้พันธมิตร (แสดงครั้งเดียว) */
export function IssueLink({ t, id }: { t: Dict; id: string }) {
  const { busy, err, run } = useAct(t);
  const [url, setUrl] = useState<string | null>(null);
  return (
    <div>
      <Btn busy={busy} testId="ref-issue" onClick={() => void run(() => issuePartnerLinkAction(id), (r) => setUrl(`${window.location.origin}${(r as { path: string }).path}`))}>{t.s12_ref_issue}</Btn>
      {url && <p className="mt-2 break-all rounded-lg bg-surface-2 p-2 font-mono text-xs" data-testid="ref-link" role="status">{url}<span className="mt-1 block font-sans text-muted">{t.s12_ref_link_once}</span></p>}
      <Err msg={err} />
    </div>
  );
}
export function CommissionForm({ t, id, status, amount, note }: { t: Dict; id: string; status: string; amount: number | null; note: string | null }) {
  const { busy, err, run } = useAct(t);
  const [s, setS] = useState(status), [a, setA] = useState(amount == null ? "" : String(amount)), [n, setN] = useState(note ?? "");
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-[10rem_8rem_1fr_auto] sm:items-end">
      <Field label={t.s12_ref_comm}><select className="field" value={s} onChange={(e) => setS(e.target.value)} data-testid="ref-comm-status">{["none", "expected", "invoiced", "received"].map((k) => <option key={k} value={k}>{T(t, `s12_ref_comm_${k}`)}</option>)}</select></Field>
      <Field label={t.s12_ref_comm_amount}><input className="field" inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} data-testid="ref-comm-amount" /></Field>
      <Field label={t.s12_po_note}><input className="field" value={n} onChange={(e) => setN(e.target.value)} maxLength={600} /></Field>
      <Btn busy={busy} testId="ref-comm-save" onClick={() => void run(() => updateReferralAdminAction(id, { commission_status: s, commission_thb: a, note: n }))}>{t.s12_save}</Btn>
      <div className="sm:col-span-4"><Err msg={err} /></div>
    </div>
  );
}
export function PartnerEditor({ t, p }: { t: Dict; p?: { id: string; kind: string; name: string; contact_email: string | null; terms_note: string | null; commission_pct: number | null; active: boolean; is_demo: boolean } }) {
  const { busy, err, run } = useAct(t);
  const [f, setF] = useState({ kind: p?.kind ?? "loan", name: p?.name ?? "", contact_email: p?.contact_email ?? "", terms_note: p?.terms_note ?? "", commission_pct: p?.commission_pct == null ? "" : String(p.commission_pct), active: p?.active ?? false });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid={p ? "partner-edit" : "partner-new"}>
      <Field label={t.s12_ref_pkind}><select className="field" value={f.kind} onChange={set("kind")} disabled={!!p} data-testid="partner-kind"><option value="loan">{t.s12_ref_k_loan}</option><option value="insurance">{t.s12_ref_k_ins}</option></select></Field>
      <Field label={t.s12_ref_pname}><input className="field" value={f.name} onChange={set("name")} maxLength={120} data-testid="partner-name" /></Field>
      <Field label={t.s12_ref_pemail}><input className="field" value={f.contact_email} onChange={set("contact_email")} maxLength={160} /></Field>
      <Field label={t.s12_ref_ppct}><input className="field" inputMode="decimal" value={f.commission_pct} onChange={set("commission_pct")} data-testid="partner-pct" /></Field>
      <div className="sm:col-span-2"><Field label={t.s12_ref_pterms}><textarea className="field min-h-16" value={f.terms_note} onChange={set("terms_note")} maxLength={600} /></Field></div>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={set("active")} className="size-5 accent-[var(--color-primary)]" data-testid="partner-active" />{t.s12_ref_pactive}</label>
      <div><Btn busy={busy} disabled={f.name.trim().length < 2} testId="partner-save" onClick={() => void run(() => savePartnerAction({ id: p?.id, ...f }), () => { if (!p) setF((x) => ({ ...x, name: "", terms_note: "", contact_email: "" })); })}>{t.s12_save}</Btn></div>
      <div className="sm:col-span-2"><Err msg={err} /></div>
    </div>
  );
}
/** หน้าพันธมิตร (ลิงก์ครั้งเดียว): ปรับสถานะ + เลขอ้างอิงของพันธมิตร */
export function PartnerUpdate({ t, token, status }: { t: Dict; token: string; status: string }) {
  const { busy, err, run } = useAct(t);
  const [s, setS] = useState(["contacted", "approved", "declined", "closed"].includes(status) ? status : "contacted");
  const [ref, setRef] = useState("");
  return (
    <div className="space-y-3" data-testid="partner-update">
      <Field label={t.s12_ref_pstatus}><select className="field" value={s} onChange={(e) => setS(e.target.value)} data-testid="pu-status">{["contacted", "approved", "declined", "closed"].map((k) => <option key={k} value={k}>{T(t, `s12_ref_st_${k}`)}</option>)}</select></Field>
      <Field label={t.s12_ref_pref}><input className="field" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={120} data-testid="pu-ref" /></Field>
      <Btn busy={busy} testId="pu-save" onClick={() => void run(() => partnerUpdateAction(token, s, ref))}>{t.s12_save}</Btn>
      <Err msg={err} />
    </div>
  );
}
