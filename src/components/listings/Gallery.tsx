"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";

export type GalleryImage = { full: string; thumb: string; kind: "image" | "floorplan" };

/** แกลเลอรี: เลื่อนปัดได้บนมือถือ (scroll-snap) + แถบภาพย่อ + เปิดเต็มจอด้วยแป้นลูกศร/Esc */
export function Gallery({ images, title, t }: { images: GalleryImage[]; title: string; t: Dict }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);

  const go = useCallback((i: number) => {
    const n = (i + images.length) % images.length;
    setIndex(n);
    const el = scroller.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: "smooth" });
  }, [images.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowRight") setIndex((i) => (i + 1) % images.length);
      if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, images.length]);

  if (!images.length) return <div className="grid aspect-[16/9] place-items-center rounded-3xl bg-navy text-on-navy-muted">{title}</div>;

  return (
    <div data-testid="gallery">
      <div className="relative overflow-hidden rounded-3xl bg-navy">
        <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; setIndex(Math.round(el.scrollLeft / el.clientWidth)); }} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto" data-testid="gallery-track">
          {images.map((im, i) => (
            <button key={im.full} type="button" onClick={() => setOpen(true)} data-nobusy="true" aria-label={`${t.d_open_gallery} (${i + 1}/${images.length})`} className="relative aspect-[16/10] w-full shrink-0 snap-center md:aspect-[16/9]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={i === 0 ? im.full : im.thumb} alt={`${title} ${i + 1}`} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} decoding="async" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        {images.length > 1 && (
          <>
            <button type="button" data-nobusy="true" onClick={() => go(index - 1)} aria-label={t.d_prev} className="absolute left-3 top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-bg/90 shadow md:grid"><ChevronLeft aria-hidden className="size-5" /></button>
            <button type="button" data-nobusy="true" onClick={() => go(index + 1)} aria-label={t.d_next} className="absolute right-3 top-1/2 hidden size-11 -translate-y-1/2 place-items-center rounded-full bg-bg/90 shadow md:grid"><ChevronRight aria-hidden className="size-5" /></button>
          </>
        )}
        <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-navy/80 px-3 py-1 text-xs text-on-navy" data-testid="gallery-counter"><Expand aria-hidden className="size-3.5" />{index + 1} / {images.length}</span>
      </div>
      {images.length > 1 && (
        <div className="no-scrollbar mt-3 hidden gap-2 overflow-x-auto md:flex">
          {images.slice(0, 12).map((im, i) => (
            <button key={im.thumb} type="button" data-nobusy="true" onClick={() => go(i)} aria-label={`${i + 1}`} aria-current={i === index} className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 ${i === index ? "border-primary" : "border-transparent opacity-80 hover:opacity-100"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {open && (
        <div role="dialog" aria-modal="true" aria-label={t.d_gallery} className="fixed inset-0 z-[90] flex flex-col bg-black/95" data-testid="lightbox">
          <div className="flex items-center justify-between p-4 text-white">
            <span className="text-sm">{index + 1} / {images.length}</span>
            <button type="button" data-nobusy="true" onClick={() => setOpen(false)} aria-label={t.d_close} className="grid size-11 place-items-center rounded-full bg-white/10"><X aria-hidden className="size-5" /></button>
          </div>
          <div className="relative flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={images[index].full} alt={`${title} ${index + 1}`} className="absolute inset-0 h-full w-full object-contain" />
            <button type="button" data-nobusy="true" onClick={() => setIndex((i) => (i - 1 + images.length) % images.length)} aria-label={t.d_prev} className="absolute left-3 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white"><ChevronLeft aria-hidden className="size-6" /></button>
            <button type="button" data-nobusy="true" onClick={() => setIndex((i) => (i + 1) % images.length)} aria-label={t.d_next} className="absolute right-3 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white"><ChevronRight aria-hidden className="size-6" /></button>
          </div>
        </div>
      )}
    </div>
  );
}
