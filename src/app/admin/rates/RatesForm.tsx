"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { DEFAULT_RATES, RATE_KEYS, type Rates } from "@/lib/calc/finance";
import { saveRatesAction } from "@/app/actions/admin-rates";

export function RatesForm({ t, rates }: { t: Dict; rates: Rates }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(RATE_KEYS.map((k) => [k, String(rates[k])])));
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const r = await saveRatesAction(Object.fromEntries(RATE_KEYS.map((k) => [k, Number(vals[k])])));
      if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) });
      setMsg({ kind: "ok", text: t.match_saved });
      router.refresh();
    });
  }
  return (
    <form onSubmit={save} className="card space-y-4 p-5 md:p-6" data-testid="rates-form">
      <div className="grid gap-4 sm:grid-cols-2">
        {RATE_KEYS.map((k) => (
          <label key={k} className="block text-sm font-medium">{t[`rate_${k}` as const]}
            <input inputMode="decimal" value={vals[k]} onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))} className="field mt-1" data-testid={`rate-${k}`} />
          </label>
        ))}
      </div>
      {msg && <p role="note" data-testid={msg.kind === "ok" ? "rates-ok" : "rates-error"} className={msg.kind === "ok" ? "text-sm text-success" : "text-sm text-danger"}>{msg.text}</p>}
      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary min-h-11" disabled={pending} data-testid="rates-save">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.adm_fs_save}</button>
        <button type="button" className="btn btn-outline min-h-11" disabled={pending} onClick={() => setVals(Object.fromEntries(RATE_KEYS.map((k) => [k, String(DEFAULT_RATES[k])])))}>{t.adm_reset_defaults}</button>
      </div>
    </form>
  );
}
