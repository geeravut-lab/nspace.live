"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { createContractAction } from "@/app/actions/contracts";

export function NewContractForm({ t, listingId, tenants }: { t: Dict; listingId: string; tenants: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ tenantId: tenants[0]?.id ?? "", rent: "", deposit: "", start: "", end: "", dueDay: "5" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((c) => ({ ...c, [k]: e.target.value }));
  if (tenants.length === 0) return <p className="card p-4 text-muted" data-testid="ct-no-tenant">{t.ct_no_tenant}</p>;
  return (
    <form className="card grid gap-3 p-5 sm:grid-cols-2" data-testid="contract-form" onSubmit={(e) => { e.preventDefault(); start(async () => { setErr(null); const r = await createContractAction({ listingId, tenantId: f.tenantId, rent: Number(f.rent), deposit: Number(f.deposit || 0), start: f.start, end: f.end, dueDay: Number(f.dueDay) }); if (r.ok) router.push(`/contracts/${r.id}`); else setErr(errorText(r.code, t)); }); }}>
      <label className="text-xs font-medium sm:col-span-2">{t.ct_tenant}<select value={f.tenantId} onChange={set("tenantId")} className="field mt-1" data-testid="ct-tenant">{tenants.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label className="text-xs font-medium">{t.ct_rent}<input type="number" min={1} value={f.rent} onChange={set("rent")} className="field mt-1" data-testid="ct-rent" required /></label>
      <label className="text-xs font-medium">{t.ct_deposit}<input type="number" min={0} value={f.deposit} onChange={set("deposit")} className="field mt-1" data-testid="ct-deposit" /></label>
      <label className="text-xs font-medium">{t.ct_start}<input type="date" value={f.start} onChange={set("start")} className="field mt-1" data-testid="ct-start" required /></label>
      <label className="text-xs font-medium">{t.ct_end}<input type="date" value={f.end} onChange={set("end")} className="field mt-1" data-testid="ct-end" required /></label>
      <label className="text-xs font-medium">{t.ct_dueday}<input type="number" min={1} max={28} value={f.dueDay} onChange={set("dueDay")} className="field mt-1" data-testid="ct-dueday" /></label>
      <div className="sm:col-span-2">
        <p className="text-xs text-muted">{t.ct_legal_note}</p>
        <button type="submit" disabled={pending} className="btn btn-primary mt-3 min-h-11" data-testid="ct-create">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_create}</button>
        {err && <p role="alert" className="mt-2 text-sm text-danger" data-testid="ct-err">{err}</p>}
      </div>
    </form>
  );
}
