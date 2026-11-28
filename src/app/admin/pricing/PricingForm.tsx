"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { savePricesAction, savePaymentTargetAction } from "@/app/actions/admin-pay";

type Row = { code: string; label: string; amount: number; active: boolean };

export function PricingForm({ t, rows, promptpay, accountName }: { t: Dict; rows: Row[]; promptpay: string; accountName: string }) {
  const router = useRouter();
  const [list, setList] = useState(rows.map((r) => ({ ...r, amount: String(r.amount) })));
  const [pp, setPp] = useState(promptpay);
  const [name, setName] = useState(accountName);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending2, start2] = useTransition();
  const [msg2, setMsg2] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="space-y-6">
      <form className="card p-5" data-testid="target-form" onSubmit={(e) => { e.preventDefault(); start2(async () => { setMsg2(null); const r = await savePaymentTargetAction(pp, name); setMsg2(r.ok ? { ok: true, text: t.saved } : { ok: false, text: errorText(r.code, t) }); if (r.ok) router.refresh(); }); }}>
        <h2 className="font-semibold">{t.pr_target}</h2>
        <p className="mt-1 text-sm text-muted">{t.pr_target_desc}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium">{t.pr_promptpay}<input value={pp} onChange={(e) => setPp(e.target.value)} inputMode="numeric" className="field mt-1" data-testid="pr-promptpay" autoComplete="off" /></label>
          <label className="text-xs font-medium">{t.pay_account}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="field mt-1" data-testid="pr-account" /></label>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button type="submit" disabled={pending2} className="btn btn-primary min-h-11" data-testid="pr-target-save">{pending2 && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
          {msg2 && <p role="note" className={`text-sm ${msg2.ok ? "text-success" : "text-danger"}`} data-testid={msg2.ok ? "pr-target-ok" : "pr-target-err"}>{msg2.text}</p>}
        </div>
      </form>
      <form className="card p-5" data-testid="price-form" onSubmit={(e) => { e.preventDefault(); start(async () => { setMsg(null); const r = await savePricesAction(list.map((l) => ({ code: l.code, amount: Number(l.amount), active: l.active }))); setMsg(r.ok ? { ok: true, text: t.saved } : { ok: false, text: errorText(r.code, t) }); if (r.ok) router.refresh(); }); }}>
        <h2 className="font-semibold">{t.pr_prices}</h2>
        <ul className="mt-3 divide-y divide-line">
          {list.map((l, i) => (
            <li key={l.code} className="flex flex-wrap items-center gap-3 py-3" data-code={l.code}>
              <span className="min-w-0 flex-1 text-sm">{l.label} <span className="font-mono text-xs text-muted">{l.code}</span></span>
              <input aria-label={l.code} type="number" min={0} step="0.01" value={l.amount} onChange={(e) => setList((cur) => cur.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} className="field w-32" data-testid={`price-${l.code}`} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={l.active} onChange={(e) => setList((cur) => cur.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} className="size-5 accent-[var(--c-primary)]" data-testid={`price-active-${l.code}`} />{t.pr_active}</label>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-3">
          <button type="submit" disabled={pending} className="btn btn-primary min-h-11" data-testid="price-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
          {msg && <p role="note" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`} data-testid={msg.ok ? "price-ok" : "price-err"}>{msg.text}</p>}
        </div>
      </form>
    </div>
  );
}
