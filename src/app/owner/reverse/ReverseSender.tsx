"use client";

import { useState, useTransition } from "react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { countMatchingBuyersAction, sendReverseOffersAction } from "@/app/actions/reverse";

function Row({ t, id, title }: { t: Dict; id: string; title: string }) {
  const [pending, start] = useTransition();
  const [count, setCount] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  return (
    <li className="card p-4" data-testid="rm-row">
      <p className="font-medium">{title}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-outline min-h-10 text-sm" disabled={pending} data-testid="rm-count" onClick={() => start(async () => { const r = await countMatchingBuyersAction(id); if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) }); setMsg(null); setCount(r.count); })}>{t.rm_check}</button>
        {count != null && <span className="text-sm" data-testid="rm-count-out">{t.rm_matching}: <b>{count}</b></span>}
        <button type="button" className="btn btn-primary min-h-10 text-sm" disabled={pending || count === 0} data-testid="rm-send" onClick={() => start(async () => { const r = await sendReverseOffersAction(id); if (!r.ok) return setMsg({ kind: "err", text: errorText(r.code, t) }); setMsg({ kind: "ok", text: `${t.rm_sent}: ${r.sent}` }); setCount(null); })}>{pending && <span className="ns-spinner size-4" aria-hidden />}{t.rm_send}</button>
      </div>
      {msg && <p role="note" className={`mt-2 text-sm ${msg.kind === "ok" ? "text-success" : "text-danger"}`} data-testid={msg.kind === "ok" ? "rm-ok" : "rm-err"}>{msg.text}</p>}
    </li>
  );
}

export function ReverseSender({ t, items }: { t: Dict; items: { id: string; title: string }[] }) {
  if (!items.length) return <p className="card p-8 text-center text-muted" data-testid="rm-empty">{t.rm_no_listings}</p>;
  return (
    <div>
      <p className="mb-4 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary">{t.rm_privacy_owner}</p>
      <ul className="space-y-3">{items.map((i) => <Row key={i.id} t={t} id={i.id} title={i.title} />)}</ul>
    </div>
  );
}
