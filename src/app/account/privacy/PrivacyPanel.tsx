"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Trash2 } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { deleteMyAccountAction, exportMyDataAction, setConsentAction } from "@/app/actions/account";
import type { ConsentState } from "./page";

export function PrivacyPanel({ t, state }: { t: Dict; state: ConsentState }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");

  const toggles: [string, string][] = [
    ["marketing", t.consentMarketingLabel],
    ["feng_shui_profile", t.consentFengShuiLabel],
    ["line_notify", t.consentLineLabel],
  ];
  const fmtDate = (s: string) => new Date(s).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

  function setConsent(purpose: string, granted: boolean) {
    start(async () => {
      const r = await setConsentAction(purpose, granted);
      if (!r.ok) return setError(r.code);
      setError(null);
      router.refresh();
    });
  }

  function exportData() {
    start(async () => {
      const r = await exportMyDataAction();
      if (!r.ok) return setError(r.code);
      const url = URL.createObjectURL(new Blob([r.json], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = r.filename;
      a.click();
      URL.revokeObjectURL(url);
      setError(null);
    });
  }

  function remove() {
    start(async () => {
      const r = await deleteMyAccountAction(confirm);
      if (!r.ok) return setError(r.code);
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section className="card p-5 md:p-6">
        <h2 className="font-semibold">{t.consentsTitle}</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {(["terms", "privacy"] as const).map((p) => (
            <li key={p} className="flex items-center justify-between gap-3 py-3">
              <span>{p === "terms" ? t.termsLink : t.privacyLink} <span className="text-muted">· {t.consentRequired}</span></span>
              <span className="text-right text-muted" data-testid={`consent-${p}`}>{state[p] ? `${t.consentVersion} ${state[p]!.version} · ${fmtDate(state[p]!.at)}` : "—"}</span>
            </li>
          ))}
          {toggles.map(([purpose, label]) => {
            const on = state[purpose]?.granted === true;
            return (
              <li key={purpose} className="flex items-center justify-between gap-3 py-3">
                <span>{label}</span>
                <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={pending} data-testid={`consent-switch-${purpose}`} onClick={() => setConsent(purpose, !on)} className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${on ? "bg-primary" : "bg-line"}`}>
                  <span className={`inline-block size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-7" : "translate-x-1"}`} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card p-5 md:p-6">
        <h2 className="font-semibold">{t.exportTitle}</h2>
        <p className="mt-1 text-sm text-muted">{t.exportDesc}</p>
        <button type="button" disabled={pending} onClick={exportData} className="btn btn-soft mt-4" data-testid="export-data">
          <Download aria-hidden className="size-4" />
          {t.exportButton}
        </button>
      </section>

      <section className="card border-danger/40 p-5 md:p-6">
        <h2 className="font-semibold text-danger">{t.deleteTitle}</h2>
        <p className="mt-1 text-sm text-muted">{t.deleteDesc}</p>
        <label className="mt-4 block text-sm font-medium">
          {t.deleteConfirmLabel}
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} className="field mt-1" autoComplete="off" data-testid="delete-confirm" />
        </label>
        <button type="button" disabled={pending || confirm.trim() !== "DELETE"} onClick={remove} className="btn mt-4 bg-danger text-white disabled:opacity-40" data-testid="delete-account">
          <Trash2 aria-hidden className="size-4" />
          {t.deleteButton}
        </button>
      </section>

      {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="privacy-error">{errorText(error, t)}</p>}
    </div>
  );
}
