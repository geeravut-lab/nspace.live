"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { formatThb } from "@/lib/listings/format";
import { cancelContractAction, createRepairAction, issueInvoicesAction, payInvoiceAction, sendContractAction, signContractAction, updateRepairAction } from "@/app/actions/contracts";

type Inv = { id: string; period: string; due_date: string; amount_thb: number; status: string };
type Rep = { id: string; title: string; detail: string | null; status: string; cost_thb: number | null };
type Props = { t: Dict; lang: "th" | "en"; role: "owner" | "tenant" | "staff"; contract: { id: string; status: string }; invoices: Inv[]; repairs: Rep[] };

export function ContractPanel({ t, lang, role, contract, invoices, repairs }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [cost, setCost] = useState("");
  const run = (fn: () => Promise<{ ok: boolean; code?: string } & Record<string, unknown>>, after?: (r: Record<string, unknown>) => void) =>
    start(async () => { setErr(null); const r = await fn(); if (!r.ok) setErr(errorText(r.code ?? "err_unknown", t)); else { after?.(r); router.refresh(); } });
  const sign = (kind: "send" | "sign") => (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <label className="text-xs font-medium">{t.ct_sign_name}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="field mt-1 w-64" data-testid="ct-sign-name" autoComplete="off" /></label>
      <button type="button" disabled={pending} className="btn btn-primary min-h-11" data-testid={kind === "send" ? "ct-send" : "ct-sign"} onClick={() => run(() => (kind === "send" ? sendContractAction(contract.id, name) : signContractAction(contract.id, name)))}>
        {pending && <span className="ns-spinner size-4" aria-hidden />}{kind === "send" ? t.ctr_send : t.ct_sign}
      </button>
      <p className="w-full text-xs text-muted">{t.ct_sign_note}</p>
    </div>
  );
  return (
    <div className="mt-4 space-y-4">
      {err && <p role="alert" className="card border-danger/40 p-3 text-sm text-danger" data-testid="ct-panel-err">{err}</p>}
      {role === "owner" && contract.status === "draft" && <section className="card p-5">{sign("send")}</section>}
      {role === "tenant" && contract.status === "sent" && <section className="card p-5"><p className="text-sm">{t.ct_review_then_sign}</p>{sign("sign")}</section>}
      {["draft", "sent"].includes(contract.status) && role !== "staff" && (
        <button type="button" disabled={pending} className="btn btn-outline min-h-10 text-sm" data-testid="ct-cancel" onClick={() => run(() => cancelContractAction(contract.id))}>{t.ct_cancel}</button>
      )}
      {contract.status === "signed" && (
        <section className="card p-5" data-testid="invoices">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">{t.ct_invoices}</h2>
            {role === "owner" && <button type="button" disabled={pending} className="btn btn-outline min-h-10 text-sm" data-testid="ct-issue" onClick={() => run(() => issueInvoicesAction(contract.id))}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_issue}</button>}
          </div>
          <ul className="mt-3 divide-y divide-line text-sm">
            {invoices.length === 0 && <li className="py-2 text-muted">{t.ct_no_invoices}</li>}
            {invoices.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-2" data-testid="invoice-row" data-status={i.status} data-period={i.period}>
                <span className="flex-1">{i.period.slice(0, 7)} · {t.ct_due} {i.due_date}</span>
                <span className="tabular-nums">{formatThb(i.amount_thb, lang)}</span>
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{(t as Record<string, string>)[`inv_st_${i.status}`] ?? i.status}</span>
                {role === "tenant" && i.status === "issued" && <button type="button" disabled={pending} className="btn btn-primary min-h-9 text-xs" data-testid="invoice-pay" onClick={() => run(() => payInvoiceAction(i.id), (r) => router.push(`/pay/${String(r.paymentId)}`))}>{t.ct_pay}</button>}
              </li>
            ))}
          </ul>
          {role === "owner" && <button type="button" disabled={pending} className="btn btn-outline mt-3 min-h-10 text-sm" data-testid="ct-end" onClick={() => run(() => cancelContractAction(contract.id))}>{t.ct_end_contract}</button>}
        </section>
      )}
      {["signed", "ended"].includes(contract.status) && (
        <section className="card p-5" data-testid="repairs">
          <h2 className="font-semibold">{t.ct_repairs}</h2>
          {role === "tenant" && contract.status === "signed" && (
            <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); run(() => createRepairAction(contract.id, title, detail), () => { setTitle(""); setDetail(""); }); }}>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={t.ct_repair_title} className="field" data-testid="repair-title" />
              <textarea value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={1000} rows={2} placeholder={t.ct_repair_detail} className="field" data-testid="repair-detail" />
              <button type="submit" disabled={pending} className="btn btn-outline min-h-10 w-fit text-sm" data-testid="repair-submit">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_repair_send}</button>
            </form>
          )}
          <ul className="mt-3 divide-y divide-line text-sm">
            {repairs.length === 0 && <li className="py-2 text-muted">{t.ct_no_repairs}</li>}
            {repairs.map((r) => (
              <li key={r.id} className="py-2" data-testid="repair-row" data-status={r.status}>
                <p className="font-medium">{r.title} <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs">{(t as Record<string, string>)[`rep_st_${r.status}`] ?? r.status}</span></p>
                {r.detail && <p className="text-xs text-muted">{r.detail}</p>}
                {r.cost_thb != null && <p className="text-xs">{t.ct_cost}: {formatThb(r.cost_thb, lang)}</p>}
                {role === "owner" && ["open", "in_progress"].includes(r.status) && (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    {r.status === "open" && <button type="button" disabled={pending} className="btn btn-outline min-h-9 text-xs" data-testid="repair-progress" onClick={() => run(() => updateRepairAction(r.id, "in_progress"))}>{t.ct_repair_progress}</button>}
                    <input type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} placeholder={t.ct_cost} className="field w-28" aria-label={t.ct_cost} data-testid="repair-cost" />
                    <button type="button" disabled={pending} className="btn btn-primary min-h-9 text-xs" data-testid="repair-resolve" onClick={() => run(() => updateRepairAction(r.id, "resolved", cost === "" ? undefined : Number(cost)))}>{t.ct_repair_resolve}</button>
                  </div>
                )}
                {role === "tenant" && ["open", "in_progress"].includes(r.status) && <button type="button" disabled={pending} className="btn btn-outline mt-2 min-h-9 text-xs" onClick={() => run(() => updateRepairAction(r.id, "cancelled"))}>{t.ct_cancel}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
