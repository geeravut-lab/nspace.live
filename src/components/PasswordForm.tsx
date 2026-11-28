"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { passwordProblem } from "@/lib/auth/password";
import { changePasswordAction, resetPasswordAction } from "@/app/actions/account";

/** ฟอร์มเปลี่ยน/ตั้งรหัสผ่านใหม่ — ทุกช่องกดดูสิ่งที่พิมพ์ได้; ตรวจในหน้าจอก่อนถามเซิร์ฟเวอร์ */
export function PasswordForm({ t, mode }: { t: Dict; mode: "change" | "reset" }) {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  function submit(fd: FormData) {
    const problem = passwordProblem({
      current: String(fd.get("current") ?? ""),
      next: String(fd.get("next") ?? ""),
      confirm: String(fd.get("confirm") ?? ""),
      requireCurrent: mode === "change",
    });
    if (problem) return setError(problem);
    setError(null);
    start(async () => {
      const r = mode === "change" ? await changePasswordAction(fd) : await resetPasswordAction(fd);
      if (!r.ok) return setError(r.code);
      setDone(true);
      if (mode === "reset") setTimeout(() => { router.replace("/account"); router.refresh(); }, 1200);
    });
  }

  const type = show ? "text" : "password";
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }} className="card space-y-4 p-5 md:p-6" noValidate data-testid="password-form">
      {mode === "change" && (
        <label className="block text-sm font-medium">
          {t.passwordCurrent}
          <input name="current" type={type} autoComplete="current-password" className="field mt-1" data-testid="pw-current" />
        </label>
      )}
      <label className="block text-sm font-medium">
        {t.passwordNew}
        <input name="next" type={type} autoComplete="new-password" className="field mt-1" data-testid="pw-new" />
      </label>
      <label className="block text-sm font-medium">
        {t.passwordConfirm}
        <input name="confirm" type={type} autoComplete="new-password" className="field mt-1" data-testid="pw-confirm" />
      </label>
      <button type="button" data-nobusy="true" onClick={() => setShow((s) => !s)} className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-primary">
        {show ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
        {show ? t.passwordHide : t.passwordShow}
      </button>
      {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="pw-error">{errorText(error, t)}</p>}
      {done && <p role="status" className="flex items-center gap-1.5 text-sm text-success" data-testid="pw-done"><CheckCircle2 aria-hidden className="size-4" />{t.passwordChanged}</p>}
      <button disabled={pending} className="btn btn-primary w-full" data-testid="pw-submit">
        {pending && <span className="ns-spinner" aria-hidden />}
        {t.passwordSubmit}
      </button>
    </form>
  );
}
