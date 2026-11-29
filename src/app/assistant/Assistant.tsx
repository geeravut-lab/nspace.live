"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { errorText, type Dict, type UiLang } from "@/lib/i18n/dict";
import { VoiceButton } from "@/components/VoiceButton";
import { askAssistantAction } from "@/app/actions/ai";

type Msg = { role: "user" | "assistant"; text: string; refs?: { slug: string; title: string }[] };

export function Assistant({ t, ui, initial = "" }: { t: Dict; ui: UiLang; initial?: string }) {
  const [pending, start] = useTransition();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLLIElement>(null);
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    const history = msgs.map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setText("");
    start(async () => {
      const r = await askAssistantAction(q, history);
      if (!r.ok) { setError(errorText(r.code, t)); return; }
      setError(null);
      setMsgs((m) => [...m, { role: "assistant", text: r.text, refs: r.refs }]);
      window.setTimeout(() => end.current?.scrollIntoView({ block: "end" }), 50);
    });
  };
  const ideas = [t.as_idea1, t.as_idea2, t.as_idea3];
  return (
    <div className="flex flex-col gap-3" data-testid="assistant">
      <ol className="card flex min-h-60 flex-col gap-3 p-4" aria-live="polite" data-testid="as-thread">
        {msgs.length === 0 && <li className="text-sm text-muted">{t.as_empty}<div className="mt-3 flex flex-wrap gap-2">{ideas.map((i) => <button key={i} type="button" data-nobusy="true" className="rounded-full border border-line px-3 py-1.5 text-xs hover:bg-surface-2" onClick={() => setText(i)}>{i}</button>)}</div></li>}
        {msgs.map((m, i) => (
          <li key={i} className={`max-w-[92%] rounded-2xl px-3 py-2 text-sm ${m.role === "user" ? "self-end bg-primary text-on-primary" : "self-start bg-surface-2"}`} data-testid={`as-${m.role}`}>
            <p className="whitespace-pre-wrap break-words">{m.text}</p>
            {m.refs && m.refs.length > 0 && <ul className="mt-2 space-y-1">{m.refs.map((r) => <li key={r.slug}><Link href={`/p/${r.slug}`} className="text-xs font-medium text-primary underline" data-testid="as-ref">{r.title}</Link></li>)}</ul>}
          </li>
        ))}
        {pending && <li className="flex items-center gap-2 self-start text-sm text-muted" data-testid="as-thinking"><span className="ns-spinner size-4" aria-hidden />{t.as_thinking}</li>}
        <li ref={end} aria-hidden className="h-0 list-none" />
      </ol>
      <form onSubmit={send} className="flex flex-wrap items-end gap-2 sm:flex-nowrap" data-testid="as-form">
        <VoiceButton t={t} lang={ui} value={text} onChange={setText} testId="as-voice" disabled={pending} />
        <label className="sr-only" htmlFor="as-input">{t.ct_message}</label>
        <textarea id="as-input" value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={600} placeholder={t.as_placeholder} className="field min-h-12 min-w-0 flex-1 basis-0 resize-none" data-testid="as-input" />
        <button type="submit" className="btn btn-primary min-h-11 w-full sm:w-auto sm:shrink-0" disabled={pending || !text.trim()} data-testid="as-send">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_send}</button>
      </form>
      {error && <p role="note" className="text-sm text-danger" data-testid="as-error">{error}</p>}
      <p className="text-xs text-muted">{t.as_disclaimer}</p>
      <p className="text-xs text-muted">{t.vc_note}</p>
    </div>
  );
}
