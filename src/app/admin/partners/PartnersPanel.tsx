"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { createKeyAction, createPartnerAction, generateInvoiceAction, revokeKeyAction, setInvoiceStatusAction, updatePartnerAction, type PartnerInput } from "@/app/actions/admin-partners";

type Key = { id: string; label: string; prefix: string; revoked_at: string | null; last_used_at: string | null };
type Inv = { id: string; period: string; calls: number; included: number; overage_calls: number; amount_thb: number; status: string };
export type PartnerView = { id: string; name: string; note: string; status: string; quota: number; hardLimit: number; baseFee: number; overage: number; ratePerMin: number; origins: string; brand: { name?: string; color?: string; logo_url?: string; powered_by?: boolean }; widgetToken: string; keys: Key[]; used: number; invoices: Inv[] };

const empty = { name: "", note: "", quota: "1000", hardLimit: "2000", baseFee: "0", overage: "0", ratePerMin: "60", origins: "", brandName: "", color: "", logo: "", powered: true };
type Form = typeof empty;
const toInput = (f: Form): PartnerInput => ({ name: f.name, note: f.note, quota: Number(f.quota), hardLimit: Number(f.hardLimit), baseFee: Number(f.baseFee), overage: Number(f.overage), ratePerMin: Number(f.ratePerMin), origins: f.origins, brand: { name: f.brandName, color: f.color, logo_url: f.logo, powered_by: f.powered } });

function Fields({ t, f, set, prefix }: { t: Dict; f: Form; set: (p: Partial<Form>) => void; prefix: string }) {
  const inp = (k: keyof Form, label: string, type = "text") => <label className="text-xs font-medium">{label}<input type={type} value={String(f[k])} onChange={(e) => set({ [k]: e.target.value } as Partial<Form>)} className="field mt-1" data-testid={`${prefix}-${k}`} /></label>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {inp("name", t.pt_name)}{inp("note", t.pt_note)}
      {inp("quota", t.pt_quota, "number")}{inp("hardLimit", t.pt_hard, "number")}{inp("baseFee", t.pt_base, "number")}{inp("overage", t.pt_overage, "number")}{inp("ratePerMin", t.pt_rate, "number")}
      <label className="text-xs font-medium sm:col-span-2">{t.pt_origins}<textarea value={f.origins} onChange={(e) => set({ origins: e.target.value })} rows={2} className="field mt-1" data-testid={`${prefix}-origins`} /></label>
      {inp("brandName", t.pt_brand_name)}{inp("color", t.pt_brand_color)}{inp("logo", t.pt_brand_logo)}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.powered} onChange={(e) => set({ powered: e.target.checked })} className="size-5 accent-[var(--c-primary)]" data-testid={`${prefix}-powered`} />{t.pt_powered}</label>
    </div>
  );
}

function PartnerCard({ t, p }: { t: Dict; p: PartnerView }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState<Form>({ name: p.name, note: p.note, quota: String(p.quota), hardLimit: String(p.hardLimit), baseFee: String(p.baseFee), overage: String(p.overage), ratePerMin: String(p.ratePerMin), origins: p.origins, brandName: p.brand.name ?? "", color: p.brand.color ?? "", logo: p.brand.logo_url ?? "", powered: p.brand.powered_by !== false });
  const [label, setLabel] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; code?: string } & Record<string, unknown>>, after?: (r: Record<string, unknown>) => void) => start(async () => { setMsg(null); const r = await fn(); if (!r.ok) setMsg({ ok: false, text: errorText(r.code ?? "err_unknown", t) }); else { after?.(r); setMsg({ ok: true, text: t.saved }); router.refresh(); } });
  const active = p.status === "active";
  return (
    <li className="card p-5" data-testid="partner" data-name={p.name} data-status={p.status}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{p.name}</h2>
        <span className={`rounded-full px-2 py-0.5 text-xs ${active ? "bg-primary-soft text-primary" : "bg-surface-2 font-semibold text-danger"}`}>{active ? t.pt_active : t.pt_suspended}</span>
        <span className="ml-auto text-sm tabular-nums" data-testid="partner-used">{p.used} / {p.quota} ({t.pt_hard} {p.hardLimit})</span>
      </div>
      <p className="mt-1 break-all text-xs text-muted">{t.pt_widget}: <span className="font-mono" data-testid="widget-token">{p.widgetToken}</span></p>
      <details className="mt-3"><summary className="min-h-10 cursor-pointer py-2 text-sm font-medium text-primary">{t.pt_edit}</summary>
        <div className="mt-2"><Fields t={t} f={f} set={(x) => setF((c) => ({ ...c, ...x }))} prefix={`edit-${p.name}`} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending} className="btn btn-primary min-h-10" data-testid="partner-save" onClick={() => run(() => updatePartnerAction(p.id, toInput(f), p.status as "active" | "suspended"))}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
            <button type="button" disabled={pending} className="btn btn-outline min-h-10" data-testid="partner-toggle" onClick={() => run(() => updatePartnerAction(p.id, toInput(f), active ? "suspended" : "active"))}>{active ? t.pt_suspend : t.pt_activate}</button>
          </div></div>
      </details>
      <section className="mt-3" aria-label={t.pt_keys}>
        <h3 className="text-sm font-semibold">{t.pt_keys}</h3>
        <ul className="mt-1 divide-y divide-line text-sm" data-testid="keys">
          {p.keys.length === 0 && <li className="py-2 text-muted">{t.pt_no_keys}</li>}
          {p.keys.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center gap-2 py-2" data-testid="key-row" data-revoked={k.revoked_at ? "1" : "0"}>
              <span className="font-mono text-xs">{k.prefix}…</span><span>{k.label}</span>
              <span className="text-xs text-muted">{k.revoked_at ? t.pt_revoked : k.last_used_at ? `${t.pt_last_used} ${new Date(k.last_used_at).toLocaleDateString("th-TH")}` : t.pt_never_used}</span>
              {!k.revoked_at && <button type="button" disabled={pending} className="btn btn-outline ml-auto min-h-9 text-xs" data-testid="key-revoke" onClick={() => run(() => revokeKeyAction(k.id))}>{t.pt_revoke}</button>}
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium">{t.pt_key_label}<input value={label} onChange={(e) => setLabel(e.target.value)} className="field mt-1 w-48" data-testid="key-label" /></label>
          <button type="button" disabled={pending} className="btn btn-outline min-h-10" data-testid="key-create" onClick={() => run(() => createKeyAction(p.id, label), (r) => { setShown(String(r.key)); setLabel(""); })}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.pt_key_create}</button>
        </div>
        {shown && <p role="alert" className="mt-2 break-all rounded-xl border border-gold bg-surface-2 p-3 text-sm" data-testid="key-shown"><b>{t.pt_key_once}</b><br /><code className="font-mono" data-testid="key-value">{shown}</code></p>}
      </section>
      <section className="mt-3" aria-label={t.pt_invoices}>
        <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{t.pt_invoices}</h3>
          <button type="button" disabled={pending} className="btn btn-outline min-h-9 text-xs" data-testid="invoice-gen" onClick={() => run(() => generateInvoiceAction(p.id))}>{t.pt_invoice_gen}</button></div>
        <ul className="mt-1 divide-y divide-line text-sm" data-testid="invoices">
          {p.invoices.length === 0 && <li className="py-2 text-muted">{t.ct_no_invoices}</li>}
          {p.invoices.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 py-2" data-testid="pinvoice" data-status={i.status} data-period={i.period}>
              <span>{i.period.slice(0, 7)}</span><span className="text-xs text-muted">{i.calls} / {i.included} (+{i.overage_calls})</span><b className="tabular-nums" data-testid="pinvoice-amount">{i.amount_thb.toLocaleString("th-TH")}</b>
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{(t as Record<string, string>)[`pi_st_${i.status}`] ?? i.status}</span>
              {i.status === "draft" && <button type="button" disabled={pending} className="btn btn-outline min-h-9 text-xs" data-testid="pinvoice-issue" onClick={() => run(() => setInvoiceStatusAction(i.id, "issued"))}>{t.pt_issue}</button>}
              {i.status === "issued" && <button type="button" disabled={pending} className="btn btn-primary min-h-9 text-xs" data-testid="pinvoice-paid" onClick={() => run(() => setInvoiceStatusAction(i.id, "paid"))}>{t.pt_mark_paid}</button>}
            </li>
          ))}
        </ul>
      </section>
      {msg && <p role="note" className={`mt-2 text-sm ${msg.ok ? "text-success" : "text-danger"}`} data-testid={msg.ok ? "partner-ok" : "partner-err"}>{msg.text}</p>}
    </li>
  );
}

export function PartnersPanel({ t, partners }: { t: Dict; partners: PartnerView[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState<Form>(empty);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="space-y-6">
      <form className="card p-5" data-testid="partner-form" onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await createPartnerAction(toInput(f)); if (!r.ok) setMsg({ ok: false, text: errorText(r.code, t) }); else { setF(empty); setMsg({ ok: true, text: t.saved }); router.refresh(); } }); }}>
        <h2 className="font-semibold">{t.pt_new}</h2>
        <div className="mt-3"><Fields t={t} f={f} set={(x) => setF((c) => ({ ...c, ...x }))} prefix="new" /></div>
        <div className="mt-3 flex items-center gap-3">
          <button type="submit" disabled={pending} className="btn btn-primary min-h-11" data-testid="partner-create">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.pt_create}</button>
          {msg && <p role="note" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`} data-testid={msg.ok ? "new-ok" : "new-err"}>{msg.text}</p>}
        </div>
      </form>
      <ul className="space-y-4" data-testid="partners">{partners.map((p) => <PartnerCard key={p.id} t={t} p={p} />)}</ul>
    </div>
  );
}
