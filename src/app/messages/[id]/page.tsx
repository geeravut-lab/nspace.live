import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { displayNames, listingTitles } from "@/lib/engage/read";
import { isUuid } from "@/lib/engage/read-guard";
import { Thread } from "./Thread";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.msg_title, robots: { index: false } };
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/messages/${id}`)}`);
  if (!isUuid(id)) notFound();
  const sb = await supabaseServer();
  const { data: conv } = await sb.from("conversations").select("id, listing_id, buyer_id, owner_id").eq("id", id).maybeSingle();
  if (!conv) notFound(); // RLS: ไม่ใช่ผู้ร่วมสนทนา = เหมือนไม่มี
  const { t, lang } = await getT();
  const { data: msgs } = await sb.from("messages").select("id, sender_id, body, flagged, created_at").eq("conversation_id", id).order("created_at", { ascending: true }).limit(300);
  const other = conv.buyer_id === user.id ? conv.owner_id : conv.buyer_id;
  const [names, titles] = await Promise.all([displayNames([other]), listingTitles([conv.listing_id], lang)]);
  const l = titles.get(conv.listing_id);
  return (
    <div className="mx-auto flex max-w-2xl flex-col px-4 py-4 md:px-8 md:py-8">
      <Link href="/messages" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm text-primary"><ChevronLeft aria-hidden className="size-4" />{t.msg_back}</Link>
      <h1 className="font-display text-2xl font-semibold">{names.get(other) || (conv.buyer_id === user.id ? t.msg_other_owner : t.msg_other_buyer)}</h1>
      {l && <Link href={`/p/${l.slug}`} className="mb-3 text-sm text-muted hover:underline">{l.title}</Link>}
      <p className="mb-3 rounded-2xl bg-gold-light/40 px-4 py-3 text-sm text-navy" data-testid="scam-note">{t.msg_scam}</p>
      <Thread t={t} conversationId={id} meId={user.id} initial={msgs ?? []} />
    </div>
  );
}
