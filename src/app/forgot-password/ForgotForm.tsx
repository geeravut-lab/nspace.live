"use client";

import { useState, useTransition } from "react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { requestPasswordResetAction } from "@/app/actions/account";

export function ForgotForm({ t }: { t: Dict }) {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const email = String(new FormData(e.currentTarget).get("email") ?? "");
        start(async () => {
          const r = await requestPasswordResetAction(email, location.origin);
          if (r.ok) { setSent(true); setError(null); } else setError(r.code);
        });
      }}
      className="mt-5 space-y-3"
      noValidate
    >
      <label className="block text-sm font-medium">
        {t.loginEmail}
        <input name="email" type="email" autoComplete="email" required className="field mt-1" data-testid="forgot-email" />
      </label>
      {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="forgot-error">{errorText(error, t)}</p>}
      {sent && <p role="status" className="rounded-xl bg-primary-soft px-3 py-2 text-sm text-primary" data-testid="forgot-sent">{t.forgotSent}</p>}
      <button disabled={pending} className="btn btn-primary w-full" data-testid="forgot-submit">
        {pending && <span className="ns-spinner" aria-hidden />}
        {t.forgotSubmit}
      </button>
    </form>
  );
}
