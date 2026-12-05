"use client";

import { AiLoginNote } from "@/components/AiLoginNote";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Bot, MessageCircle } from "lucide-react";
import type { Dict, UiLang } from "@/lib/i18n/dict";
import { VoiceButton } from "@/components/VoiceButton";

/** อวตาร AI/TAKRA บนหน้าทรัพย์: ฝังห้อง (โหลดเมื่อผู้ใช้กดเริ่ม — ขอไมค์ตอนมีท่าทีของผู้ใช้เท่านั้น) หรือโหมดสำรอง = กล่องถามผู้ช่วย AI */
export function AvatarPanel({ t, ui, title, embedUrl, assistant, signedIn, slug }: { t: Dict; ui: UiLang; title: string; embedUrl: string | null; assistant: boolean; signedIn: boolean; slug: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  void slug;
  return (
    <section aria-labelledby="av-h" data-testid="avatar-panel" data-mode={embedUrl ? "embed" : "fallback"}>
      <h2 id="av-h" className="gold-rule font-display text-2xl font-semibold">{embedUrl ? t.av_title : t.av_fallback_title}</h2>
      <div className="card mt-5 p-5">
        {embedUrl ? (
          <>
            <p className="text-sm text-muted">{t.av_desc}</p>
            {open ? (
              <div className="mt-4 overflow-hidden rounded-xl border border-line" data-testid="avatar-embed">
                <iframe src={embedUrl} title={t.av_title} className="aspect-video w-full" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" allow="autoplay; fullscreen; microphone" />
              </div>
            ) : (
              <button type="button" className="btn btn-primary mt-4 min-h-11" onClick={() => setOpen(true)} data-track-tool="avatar_open" data-testid="avatar-start"><Bot aria-hidden className="size-4" />{t.av_start}</button>
            )}
          </>
        ) : !assistant ? null : signedIn ? (
          <form className="flex flex-wrap items-end gap-2 sm:flex-nowrap" data-testid="avatar-ask" onSubmit={(e) => { e.preventDefault(); const s = q.trim(); if (!s) return; start(() => router.push(`/assistant?q=${encodeURIComponent(`${title} — ${s}`.slice(0, 600))}`)); }}>
            <VoiceButton t={t} lang={ui} value={q} onChange={setQ} max={400} testId="avatar-voice" disabled={pending} />
            <label className="sr-only" htmlFor="av-q">{t.av_ask_label}</label>
            <textarea id="av-q" value={q} onChange={(e) => setQ(e.target.value)} rows={2} maxLength={400} placeholder={t.av_ask_placeholder} className="field min-h-12 min-w-0 flex-1 basis-0 resize-none" data-testid="avatar-q" />
            <button type="submit" className="btn btn-primary min-h-11 w-full sm:w-auto sm:shrink-0" disabled={pending || !q.trim()} data-testid="avatar-send">{pending ? <span className="ns-spinner size-4" aria-hidden /> : <MessageCircle aria-hidden className="size-4" />}{t.av_ask_send}</button>
          </form>
        ) : (
          <div className="space-y-3">
            <AiLoginNote t={t} next={`/p/${slug}`} tone="light" />
            <Link href={`/login?next=/p/${slug}`} className="btn btn-outline min-h-11" data-testid="avatar-login">{t.av_ask_login}</Link>
          </div>
        )}
        <p className="mt-3 text-xs text-muted">{t.vc_note}</p>
      </div>
    </section>
  );
}
