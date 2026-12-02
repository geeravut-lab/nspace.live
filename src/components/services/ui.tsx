"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";

type R = { ok: true } | { ok: false; code: string };

/** เรียก server action: busy + ข้อความผิดพลาด + refresh หลังสำเร็จ (ปุ่มที่กดแล้วมี spinner กันกดซ้ำ — ดู BusyFeedback/ns-spinner) */
export function useAct(t: Dict) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function run<T extends R>(fn: () => Promise<T>, after?: (r: Extract<T, { ok: true }>) => void): Promise<boolean> {
    setBusy(true); setErr(null);
    try {
      const r = await fn();
      if (!r.ok) { setErr(errorText((r as { code: string }).code, t)); return false; }
      after?.(r as Extract<T, { ok: true }>);
      router.refresh();
      return true;
    } catch { setErr(t.err_unknown); return false; }
    finally { setBusy(false); }
  }
  return { busy, err, setErr, run, router };
}

export function Err({ msg, testId = "svc-err" }: { msg: string | null; testId?: string }) {
  return msg ? <p role="alert" className="mt-2 text-sm text-danger" data-testid={testId}>{msg}</p> : null;
}

export function Btn({ busy, children, onClick, testId, variant = "primary", type = "button", disabled }: { busy?: boolean; children: React.ReactNode; onClick?: () => void; testId?: string; variant?: "primary" | "outline" | "danger"; type?: "button" | "submit"; disabled?: boolean }) {
  const cls = variant === "primary" ? "btn btn-primary" : variant === "danger" ? "btn btn-outline !border-danger !text-danger" : "btn btn-outline";
  return <button type={type} disabled={busy || disabled} onClick={onClick} className={`${cls} min-h-11`} data-testid={testId}>{busy && <span className="ns-spinner size-4" aria-hidden />}{children}</button>;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block text-sm font-medium">{label}
      <span className="mt-1 block">{children}</span>
      {hint && <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

export const baht = (n: number, lang: "th" | "en") => `฿${n.toLocaleString(lang === "th" ? "th-TH" : "en-US", { maximumFractionDigits: 2 })}`;
export const num = (s: string) => { const n = Number(String(s).replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };
