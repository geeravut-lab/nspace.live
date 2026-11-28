"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { setFeatureFlagAction } from "@/app/actions/admin";

export function FlagToggle({ flag, label, on, t }: { flag: string; label: string; on: boolean; t: Dict }) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle() {
    const next = !value;
    start(async () => {
      const r = await setFeatureFlagAction(flag, next);
      if (r.ok) {
        setValue(next);
        setErr(null);
        router.refresh();
      } else setErr(r.code);
    });
  }

  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="font-medium">{label}</p>
        {err && <p role="alert" className="text-sm text-danger">{errorText(err, t)}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={label}
        disabled={pending}
        onClick={toggle}
        data-testid={`flag-${flag}`}
        className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${value ? "bg-primary" : "bg-line"}`}
      >
        <span className={`inline-block size-6 rounded-full bg-white shadow transition-transform ${value ? "translate-x-7" : "translate-x-1"}`} />
        <span className="sr-only">{value ? t.flagOn : t.flagOff}</span>
      </button>
    </li>
  );
}
