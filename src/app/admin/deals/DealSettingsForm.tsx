"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import type { DealSettings } from "@/lib/deals/rules";
import { saveDealSettingsAction } from "@/app/actions/deals";

const FIELDS: { key: keyof DealSettings; label: keyof Dict; step: string }[] = [
  { key: "salePctMin", label: "dl_set_sale_min", step: "0.1" }, { key: "salePctDefault", label: "dl_set_sale_def", step: "0.1" }, { key: "salePctMax", label: "dl_set_sale_max", step: "0.1" },
  { key: "rentMonthsMin", label: "dl_set_rent_min", step: "0.1" }, { key: "rentMonthsDefault", label: "dl_set_rent_def", step: "0.1" }, { key: "rentMonthsMax", label: "dl_set_rent_max", step: "0.1" },
  { key: "tailDaysDefault", label: "dl_set_tail_def", step: "1" }, { key: "tailDaysMax", label: "dl_set_tail_max", step: "1" },
  { key: "agentPlatformSharePct", label: "dl_set_agent_share", step: "1" }, { key: "vatPct", label: "dl_set_vat", step: "0.5" }, { key: "leakEstimatePct", label: "dl_set_leak", step: "1" },
];

export function DealSettingsForm({ t, initial }: { t: Dict; initial: DealSettings }) {
  const router = useRouter();
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(initial).map(([k, x]) => [k, String(x)])));
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form className="card p-4" data-testid="deal-settings" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await saveDealSettingsAction(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)])));
        setMsg(r.ok ? { ok: true, text: t.dl_set_saved } : { ok: false, text: errorText(r.code, t) });
        if (r.ok) router.refresh();
      });
    }}>
      <h2 className="font-semibold">{t.dl_set_title}</h2>
      <p className="mt-1 text-sm text-muted">{t.dl_set_desc}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="text-sm font-medium">{t[f.label] as string}
            <input className="field mt-1" type="number" step={f.step} min="0" value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} data-testid={`set-${f.key}`} disabled={pending} />
          </label>
        ))}
      </div>
      <button type="submit" className="btn btn-primary mt-3 min-h-10" disabled={pending} data-testid="set-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.dl_set_save}</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-primary" : "text-danger"}`} data-testid="set-msg">{msg.text}</p>}
    </form>
  );
}
