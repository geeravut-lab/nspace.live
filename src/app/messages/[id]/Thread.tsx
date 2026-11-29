"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { sendMessageAction } from "@/app/actions/engage";

type Msg = { id: string; sender_id: string; body: string; flagged: boolean; created_at: string };

export function Thread({ t, conversationId, meId, initial }: { t: Dict; conversationId: string; meId: string; initial: Msg[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLOListElement>(null);

  // เปิดแชตหรือมีข้อความใหม่ → เลื่อนกล่องแชท (ไม่ใช่ทั้งหน้า) ไปที่ข้อความล่าสุดเสมอ
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [initial.length]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    start(async () => {
      const r = await sendMessageAction(conversationId, body);
      if (!r.ok) return setError(errorText(r.code, t));
      setError(null);
      setText("");
      router.refresh();
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <ol ref={box} tabIndex={0} aria-label={t.msg_title} className="card flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain p-4" data-testid="thread" aria-live="polite">
        {initial.map((m) => {
          const mine = m.sender_id === meId;
          return (
            <li key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${mine ? "self-end bg-primary text-on-primary" : "self-start bg-surface-2"}`} data-testid="msg" data-mine={mine ? "1" : "0"}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              {m.flagged && !mine && <p className="mt-1 text-xs font-medium text-warning" data-testid="msg-flagged">⚠ {t.msg_flagged}</p>}
            </li>
          );
        })}
      </ol>
      <form onSubmit={send} className="flex shrink-0 gap-2" data-testid="chat-form">
        <label className="sr-only" htmlFor="chat-text">{t.ct_message}</label>
        <textarea id="chat-text" value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder={t.msg_placeholder} className="field min-h-12 flex-1 resize-none" data-testid="chat-input" />
        <button type="submit" className="btn btn-primary self-end" disabled={pending || !text.trim()} data-testid="chat-send">{pending && <span className="ns-spinner size-4" aria-hidden />}{t.ct_send}</button>
      </form>
      {error && <p role="note" className="shrink-0 text-sm text-danger" data-testid="chat-error">{error}</p>}
    </div>
  );
}
