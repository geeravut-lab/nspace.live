"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/lib/i18n/dict";
import { errorText } from "@/lib/i18n/dict";
import { switchRoleAction } from "@/app/actions/account";

export type RoleOpt = { value: string; label: string };

/** สลับบทบาทที่ใช้งานอยู่จากเมนูโดยตรง (เมนูจะเปลี่ยนตามบทบาทที่เลือก) — แสดงเมื่อผู้ใช้มีมากกว่า 1 บทบาท */
export function RoleSwitcher({ t, roles, active, testId = "role-switcher" }: { t: Dict; roles: RoleOpt[]; active: string | null; testId?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (roles.length < 2) return null;
  const pick = (value: string) => {
    if (value === active || pending) return;
    setError(null);
    setTarget(value);
    start(async () => {
      const r = await switchRoleAction(value);
      if (!r.ok) setError(errorText(r.code ?? "err_role_failed", t));
      else router.refresh();
      setTarget(null);
    });
  };
  return (
    <div data-testid={testId} className="px-1">
      <p className="px-2 pb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-gold-ink">{t.roleSwitcherLabel}</p>
      <div role="radiogroup" aria-label={t.roleSwitcherLabel} aria-busy={pending || undefined} className="flex flex-wrap gap-1.5">
        {roles.map((r) => {
          const on = (target ?? active) === r.value;
          return (
            <button
              key={r.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={pending}
              data-nobusy="true"
              data-testid={`${testId}-${r.value}`}
              onClick={() => pick(r.value)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors ${on ? "bg-primary text-on-primary" : "bg-surface-2 hover:bg-primary-soft"}`}
            >
              {pending && target === r.value && <span className="ns-spinner size-3.5" aria-hidden />}
              {r.label}
            </button>
          );
        })}
      </div>
      {error && <p role="note" className="mt-1.5 px-2 text-xs text-danger" data-testid={`${testId}-error`}>{error}</p>}
    </div>
  );
}
