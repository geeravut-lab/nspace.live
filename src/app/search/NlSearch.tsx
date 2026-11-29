"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { errorText, type Dict, type UiLang } from "@/lib/i18n/dict";
import { VoiceButton } from "@/components/VoiceButton";
import { aiNaturalSearchAction } from "@/app/actions/ai";

/** ค้นหาภาษาธรรมชาติ: โมเดลตีความเป็นฟิลเตอร์ → พาไปหน้าค้นหาปกติ (ผู้ใช้เห็นและแก้ฟิลเตอร์ได้เอง) */
export function NlSearch({ t, ui, signedIn }: { t: Dict; ui: UiLang; signedIn: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!signedIn) return null;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; start(async () => { const r = await aiNaturalSearchAction(text); if (!r.ok) return setError(errorText(r.code, t)); setError(null); router.push(r.query ? `/search?${r.query}` : "/search"); }); }} className="mb-4 flex flex-wrap items-center gap-2 sm:flex-nowrap" data-testid="nl-search">
      <label className="sr-only" htmlFor="nl-q">{t.nl_label}</label>
      <input id="nl-q" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={t.nl_placeholder} className="field min-w-0 flex-1 basis-0" data-testid="nl-q" />
      <VoiceButton t={t} lang={ui} value={text} onChange={setText} max={300} testId="nl-voice" disabled={pending} />
      <button type="submit" className="btn btn-primary min-h-11 w-full sm:w-auto sm:shrink-0" disabled={pending || !text.trim()} data-testid="nl-go">{pending ? <span className="ns-spinner size-4" aria-hidden /> : <Sparkles aria-hidden className="size-4" />}{t.nl_go}</button>
      {error && <p role="note" className="w-full text-xs text-danger" data-testid="nl-error">{error}</p>}
    </form>
  );
}
