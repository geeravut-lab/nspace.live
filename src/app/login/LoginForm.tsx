"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { supabaseBrowser } from "@/lib/supabase/client";
import { afterSignInAction } from "@/app/actions/auth";

export function LoginForm({ t, next, initialError, initialMode }: { t: Dict; next: string; initialError: string | null; initialMode: "signin" | "signup" }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [error, setError] = useState<string | null>(initialError);
  const [pending, start] = useTransition();

  async function google() {
    setError(null);
    const redirectTo = `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) setError("err_login_failed");
  }

  function submit(fd: FormData) {
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError("err_email_invalid");
    if (mode === "signup" && password.length < 8) return setError("err_weak_password");
    start(async () => {
      const sb = supabaseBrowser();
      const res =
        mode === "signin"
          ? await sb.auth.signInWithPassword({ email, password })
          : await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
      if (res.error || !res.data.session) {
        setError(mode === "signin" ? "err_login_failed" : "err_signup_failed");
        return;
      }
      await afterSignInAction(mode === "signin" ? "password" : "signup");
      router.replace(next);
      router.refresh();
    });
  }

  return (
    <div className="mt-6">
      <h1 className="text-center font-display text-3xl font-semibold">{mode === "signin" ? t.loginTitle : t.loginSignupTitle}</h1>
      <p className="mt-2 text-center text-sm text-muted">{t.loginSubtitle}</p>

      <button type="button" onClick={() => void google()} className="btn btn-ghost mt-6 w-full" data-testid="google-login">
        <svg aria-hidden viewBox="0 0 24 24" className="size-5">
          <path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h6c-.3 1.4-1.1 2.6-2.3 3.4v2.8h3.7c2.1-2 3.2-4.9 3.2-8.2z" />
          <path fill="#34A853" d="M12 23c3.1 0 5.7-1 7.6-2.8l-3.7-2.8c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v2.9C3.7 20.5 7.6 23 12 23z" />
          <path fill="#FBBC05" d="M5.6 13.8c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.5H1.8C1 8 .6 9.7.6 11.6s.4 3.6 1.2 5.1l3.8-2.9z" />
          <path fill="#EA4335" d="M12 4.7c1.7 0 3.2.6 4.4 1.7l3.3-3.3C17.7 1.2 15.1.2 12 .2 7.6.2 3.7 2.7 1.8 6.5l3.8 2.9c.9-2.7 3.4-4.7 6.4-4.7z" />
        </svg>
        {t.loginGoogle}
      </button>
      <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-center text-xs text-muted">{t.loginLineSoon}</p>

      <div className="my-5 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        {t.loginOr}
        <span className="h-px flex-1 bg-line" />
      </div>

      <form action={submit} className="space-y-3" noValidate>
        <label className="block text-sm font-medium">
          {t.loginEmail}
          <input name="email" type="email" autoComplete="email" required className="field mt-1" data-testid="login-email" />
        </label>
        <label className="block text-sm font-medium">
          {t.loginPassword}
          <input name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} required className="field mt-1" data-testid="login-password" />
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
            {errorText(error, t)}
          </p>
        )}
        <button disabled={pending} className="btn btn-primary w-full" data-testid="login-submit">
          {pending && <span className="ns-spinner" aria-hidden />}
          {mode === "signin" ? t.loginSubmit : t.loginSignupSubmit}
        </button>
      </form>
      <button type="button" data-nobusy="true" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); }} className="mt-4 min-h-11 w-full text-sm font-medium text-primary">
        {mode === "signin" ? t.loginToSignup : t.loginToSignin}
      </button>
    </div>
  );
}
