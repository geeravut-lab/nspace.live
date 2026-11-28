"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import type { LegalConfig } from "@/lib/listings/legal";
import { saveLegalAction } from "@/app/actions/admin";

export function LegalForm({ t, legal }: { t: Dict; legal: LegalConfig }) {
  const router = useRouter();
  const [res, setRes] = useState<{ ok: boolean; code?: string } | null>(null);
  const [pending, start] = useTransition();
  const fields: [string, string, number][] = [
    ["rentCap", t.adm_rent_cap, legal.rentCapMonths], ["shortMin", t.adm_short_min, legal.shortRentMinDays], ["shortMax", t.adm_short_max, legal.shortRentMaxDays],
    ["leaseMax", t.adm_lease_max, legal.leaseMaxYears], ["leaseReg", t.adm_lease_reg, legal.leaseRegisterOverYears],
  ];
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => { const r = await saveLegalAction(fd); setRes(r); if (r.ok) router.refresh(); }); }} className="card space-y-4 p-5 md:p-6" data-testid="legal-form">
      <div className="grid gap-4 md:grid-cols-2">
        {fields.map(([k, label, v]) => (
          <label key={k} className="block text-sm font-medium">{label}<input name={k} defaultValue={v} inputMode="numeric" className="field mt-1" data-testid={`legal-${k}`} /></label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className="btn btn-primary" data-testid="legal-save">{pending && <span className="ns-spinner" aria-hidden />}{t.save}</button>
        {res?.ok && <p role="status" className="flex items-center gap-1.5 text-sm text-success"><CheckCircle2 aria-hidden className="size-4" />{t.saved}</p>}
        {res && !res.ok && <p role="alert" className="text-sm text-danger">{errorText(res.code, t)}</p>}
      </div>
    </form>
  );
}
