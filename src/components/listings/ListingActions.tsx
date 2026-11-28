"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Heart, Scale, Share2 } from "lucide-react";
import type { Dict } from "@/lib/i18n/dict";
import { toggleFavoriteAction } from "@/app/actions/listings";
import { toggleCompare, useStored, COMPARE_KEY } from "@/lib/client-store";

/** ปุ่มหัวใจ: ยังไม่ล็อกอิน → พาไปหน้าเข้าสู่ระบบแล้วกลับมาที่เดิม; ผลลัพธ์แสดงทันที (optimistic) */
export function FavoriteButton({ listingId, initial, signedIn, t, variant = "icon", returnTo }: { listingId: string; initial: boolean; signedIn: boolean; t: Dict; variant?: "icon" | "full"; returnTo: string }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);

  function click(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!signedIn) return router.push(`/login?next=${encodeURIComponent(returnTo)}`);
    const next = !on;
    setOn(next);
    setErr(false);
    start(async () => {
      const r = await toggleFavoriteAction(listingId, next);
      if (!r.ok) {
        setOn(!next);
        setErr(true);
      }
    });
  }

  const label = on ? t.d_saved : t.d_save;
  if (variant === "full")
    return (
      <button type="button" onClick={click} disabled={pending} aria-pressed={on} data-testid="favorite" data-nobusy="true" className={`btn ${on ? "btn-primary" : "btn-soft"}`}>
        <Heart aria-hidden className={`size-5 ${on ? "fill-current" : ""}`} />
        {err ? t.err_favorite : label}
      </button>
    );
  return (
    <button type="button" onClick={click} aria-pressed={on} aria-label={label} title={signedIn ? label : t.d_login_to_save} data-testid="favorite" data-nobusy="true" className="grid size-10 place-items-center rounded-full bg-bg/90 text-ink shadow backdrop-blur transition-colors hover:text-primary">
      <Heart aria-hidden className={`size-5 ${on ? "fill-primary text-primary" : ""}`} />
    </button>
  );
}

export function CompareButton({ listingId, t, variant = "icon" }: { listingId: string; t: Dict; variant?: "icon" | "full" }) {
  const list = useStored(COMPARE_KEY);
  const on = list.includes(listingId);
  const [full, setFull] = useState(false);
  function click(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setFull(toggleCompare(listingId) === "full");
  }
  const label = full ? t.cmp_full : on ? t.d_compare_added : t.d_compare;
  if (variant === "full")
    return (
      <button type="button" onClick={click} aria-pressed={on} data-testid="compare" data-nobusy="true" className={`btn ${on ? "btn-primary" : "btn-soft"}`}>
        {on ? <Check aria-hidden className="size-5" /> : <Scale aria-hidden className="size-5" />}
        {label}
      </button>
    );
  return (
    <button type="button" onClick={click} aria-pressed={on} aria-label={label} title={label} data-testid="compare" data-nobusy="true" className="grid size-10 place-items-center rounded-full bg-bg/90 text-ink shadow backdrop-blur transition-colors hover:text-primary">
      {on ? <Check aria-hidden className="size-5 text-primary" /> : <Scale aria-hidden className="size-5" />}
    </button>
  );
}

export function ShareButton({ title, t }: { title: string; t: Dict }) {
  const [copied, setCopied] = useState(false);
  async function click() {
    const url = location.href;
    try {
      if (navigator.share) return void (await navigator.share({ title, url }));
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }
  return (
    <button type="button" onClick={() => void click()} data-nobusy="true" data-testid="share" className="btn btn-soft">
      {copied ? <Check aria-hidden className="size-5" /> : <Share2 aria-hidden className="size-5" />}
      {copied ? t.d_copied : t.d_share}
    </button>
  );
}
