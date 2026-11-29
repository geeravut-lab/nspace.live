"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, Search, TrendingUp } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { chooseRolesAction } from "@/app/actions/account";
import type { SelfRole } from "@/lib/auth/roles";

export function WelcomeForm({ t, next }: { t: Dict; next: string }) {
  const router = useRouter();
  const [roles, setRoles] = useState<SelfRole[]>([]);
  const [active, setActive] = useState<SelfRole | null>(null);
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const options: { role: SelfRole; icon: typeof Search; title: string; desc: string }[] = [
    { role: "customer", icon: Search, title: t.roleCustomer, desc: t.roleCustomerDesc },
    { role: "owner", icon: Building2, title: t.roleOwner, desc: t.roleOwnerDesc },
    { role: "investor", icon: TrendingUp, title: t.roleInvestor, desc: t.roleInvestorDesc },
  ];

  function toggle(r: SelfRole) {
    setError(null);
    setRoles((cur) => {
      const nextRoles = cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r];
      if (!nextRoles.includes(active as SelfRole)) setActive(nextRoles[0] ?? null);
      return nextRoles;
    });
    if (!active) setActive(r);
  }

  function submit() {
    if (roles.length === 0) return setError("err_role_choose");
    if (!terms) return setError("err_consent_required");
    setError(null);
    start(async () => {
      const r = await chooseRolesAction({ roles, active: active ?? roles[0], acceptTerms: terms, marketing });
      if (!r.ok && r.code !== "err_role_already") return setError(r.code);
      router.replace(next);
      router.refresh();
    });
  }

  return (
    <div className="card p-6 md:p-8">
      <h1 className="gold-rule font-display text-3xl font-semibold md:text-4xl">{t.welcomeTitle}</h1>
      <p className="mt-3 text-muted">{t.welcomeDesc}</p>

      <div role="group" className="mt-6 grid gap-3" data-testid="role-options">
        {options.map((o) => {
          const on = roles.includes(o.role);
          return (
            <button
              key={o.role}
              type="button"
              role="checkbox"
              aria-checked={on}
              data-nobusy="true"
              data-testid={`role-${o.role}`}
              onClick={() => toggle(o.role)}
              className={`flex items-start gap-4 rounded-2xl border p-4 text-left transition-colors ${on ? "border-primary bg-primary-soft" : "border-line hover:border-gold"}`}
            >
              <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${on ? "bg-primary text-on-primary" : "bg-surface-2 text-gold-ink"}`}>
                <o.icon aria-hidden className="size-6" strokeWidth={1.6} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{o.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{o.desc}</span>
              </span>
              <span className={`mt-1 grid size-6 shrink-0 place-items-center rounded-full border ${on ? "border-primary bg-primary text-on-primary" : "border-line"}`}>
                {on && <Check aria-hidden className="size-4" />}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted">{t.roleAgentNote}</p>

      {roles.length > 1 && (
        <div className="mt-5" role="radiogroup" aria-label={t.roleStartWith}>
          <p className="text-sm font-medium">{t.roleStartWith}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {roles.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={active === r}
                data-nobusy="true"
                onClick={() => setActive(r)}
                className={`min-h-10 rounded-full px-4 text-sm font-medium ${active === r ? "bg-primary text-on-primary" : "bg-surface-2 hover:bg-primary-soft"}`}
              >
                {(t as Record<string, string>)[`roleLabel_${r}`] ?? r}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={terms} onChange={(e) => { setTerms(e.target.checked); setError(null); }} className="mt-1 size-5 shrink-0 accent-[var(--c-primary)]" data-testid="consent-terms" />
          <span>
            {t.consentTerms}{" "}
            <Link href="/terms" target="_blank" className="font-medium text-primary underline">{t.termsLink}</Link> {t.consentAnd}{" "}
            <Link href="/privacy" target="_blank" className="font-medium text-primary underline">{t.privacyLink}</Link>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 text-muted">
          <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--c-primary)]" data-testid="consent-marketing" />
          <span>{t.consentMarketing}</span>
        </label>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="welcome-error">{errorText(error, t)}</p>}
      <button type="button" disabled={pending} onClick={submit} className="btn btn-primary mt-6 w-full" data-testid="welcome-submit">
        {pending && <span className="ns-spinner" aria-hidden />}
        {t.welcomeContinue}
      </button>
    </div>
  );
}
