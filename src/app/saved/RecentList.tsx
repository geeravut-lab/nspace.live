"use client";

import { useEffect, useState } from "react";
import type { Dict } from "@/lib/i18n/dict";
import type { CardData } from "@/lib/listings/types";
import { clearRecent, RECENT_KEY, useStored } from "@/lib/client-store";
import { getCardsAction } from "@/app/actions/listings";
import { ListingCard } from "@/components/listings/ListingCard";

export function RecentList({ t, signedIn }: { t: Dict; signedIn: boolean }) {
  const ids = useStored(RECENT_KEY);
  const key = ids.join(",");
  const [data, setData] = useState<{ key: string; cards: CardData[]; lang: "th" | "en" } | null>(null);

  useEffect(() => {
    if (!key) return;
    let live = true;
    getCardsAction(key.split(",")).then((r) => live && setData({ key, ...r }));
    return () => { live = false; };
  }, [key]);

  if (!ids.length) return <p className="mt-5 text-sm text-muted" data-testid="recent-empty">{t.recent_empty}</p>;
  const cards = data?.key === key ? data.cards : [];
  return (
    <div className="mt-5" data-testid="recent-list">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => <ListingCard key={c.id} c={c} t={t} lang={data!.lang} signedIn={signedIn} returnTo="/saved" />)}
      </div>
      <button type="button" data-nobusy="true" onClick={clearRecent} className="mt-4 text-sm text-muted underline" data-testid="recent-clear">{t.recent_clear}</button>
    </div>
  );
}
