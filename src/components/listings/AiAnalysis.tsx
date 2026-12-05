"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { AiLoginNote } from "@/components/AiLoginNote";
import { aiAnalysisAction } from "@/app/actions/ai";

/** กล่อง AI Analysis: ผู้ใช้กดเองเมื่ออยากอ่าน (ไม่เรียกโมเดลอัตโนมัติ — คุมต้นทุน); ผลเรียบเรียงจากข้อเท็จจริงที่โค้ดคำนวณ */
export function AiAnalysis({ t, slug, signedIn }: { t: Dict; slug: string; signedIn: boolean }) {
  const [pending, start] = useTransition();
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <section aria-labelledby="ai-h" data-testid="ai-analysis">
      <h2 id="ai-h" className="gold-rule font-display text-2xl font-semibold">{t.aa_title}</h2>
      <div className="card mt-5 p-5">
        {text ? <p className="whitespace-pre-line text-sm leading-relaxed" data-testid="ai-text">{text}</p> : (
          signedIn ? (
            <button type="button" className="btn btn-outline min-h-11" disabled={pending} data-testid="ai-run" onClick={() => start(async () => { const r = await aiAnalysisAction(slug); if (!r.ok) return setError(errorText(r.code, t)); setError(null); setText(r.text); })}>
              {pending ? <span className="ns-spinner size-4" aria-hidden /> : <Sparkles aria-hidden className="size-4" />}{t.aa_run}
            </button>
          ) : <AiLoginNote t={t} next={`/p/${slug}`} tone="light" />
        )}
        {error && <p role="note" className="mt-3 text-sm text-danger" data-testid="ai-error">{error}</p>}
        <p className="mt-3 text-xs text-muted">{t.aa_note}</p>
      </div>
    </section>
  );
}
