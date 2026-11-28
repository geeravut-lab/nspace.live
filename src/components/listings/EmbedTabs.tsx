"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import { embedUrl } from "@/lib/listings/embed";

type Item = { id: string; kind: "video" | "tour360"; url: string };

/** วิดีโอ / ทัวร์ 360° — ฝังเฉพาะผู้ให้บริการที่รู้จัก (sandbox) ที่เหลือแสดงเป็นลิงก์ */
export function EmbedTabs({ items, t }: { items: Item[]; t: Dict }) {
  const [i, setI] = useState(0);
  if (!items.length) return null;
  const cur = items[Math.min(i, items.length - 1)];
  const src = embedUrl(cur.kind, cur.url);
  return (
    <section aria-label={t.d_video} data-testid="embeds">
      {items.length > 1 && (
        <div className="mb-2 flex gap-2">
          {items.map((x, k) => (<button key={x.id} type="button" data-nobusy="true" onClick={() => setI(k)} aria-pressed={k === i} className={`min-h-10 rounded-full px-4 text-sm font-medium ${k === i ? "bg-primary text-on-primary" : "bg-surface-2"}`}>{x.kind === "video" ? t.d_video : t.d_tour360} {k + 1}</button>))}
        </div>
      )}
      {src ? (
        <div className="aspect-video overflow-hidden rounded-2xl bg-navy">
          <iframe src={src} title={cur.kind === "video" ? t.d_video : t.d_tour360} loading="lazy" allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; gyroscope; fullscreen; xr-spatial-tracking" className="h-full w-full" />
        </div>
      ) : (
        <a href={cur.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-soft"><ExternalLink aria-hidden className="size-4" />{t.d_open_link}</a>
      )}
    </section>
  );
}
