import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { displayNames, listingTitles } from "@/lib/engage/read";
import { LoadError } from "@/components/LoadError";
import { PageHeader } from "@/components/PageHeader";
import { ViewingList, type ViewingItem } from "./ViewingList";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.vw_title };
}

const nowMs = () => Date.now();

export default async function ViewingsPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/viewings");
  const { t, lang } = await getT();
  const sb = await supabaseServer();
  const { data, error } = await sb.from("viewings").select("id, listing_id, requester_id, owner_id, kind, starts_at, status, note, video_url")
    // นโยบาย RLS ให้ทีมงาน/แอดมินอ่านนัดชมของทุกคนได้ (เพื่องานตรวจสอบ) — หน้า "ของฉัน" ต้องกรองเป็นของตัวเองเสมอ
    .or(`requester_id.eq.${user.id},owner_id.eq.${user.id}`)
    .order("starts_at", { ascending: true }).limit(200);
  if (error) { console.error("[viewings] read failed:", error.code, error.message); return <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10"><PageHeader title={t.vw_title} /><LoadError t={t} href="/viewings" /></div>; }
  const rows = data ?? [];
  const ids = rows.map((r) => r.id);
  const { data: reviewed } = ids.length ? await sb.from("listing_reviews").select("viewing_id").in("viewing_id", ids) : { data: [] };
  const done = new Set((reviewed ?? []).map((r) => r.viewing_id));
  const [names, titles] = await Promise.all([displayNames(rows.map((r) => (r.owner_id === user.id ? r.requester_id : r.owner_id))), listingTitles(rows.map((r) => r.listing_id), lang)]);
  const items: ViewingItem[] = rows.map((r) => ({
    id: r.id, kind: r.kind, startsAt: r.starts_at, status: r.status, note: r.note, videoUrl: r.video_url,
    role: r.owner_id === user.id ? "owner" : "buyer",
    other: names.get(r.owner_id === user.id ? r.requester_id : r.owner_id) || (r.owner_id === user.id ? t.msg_other_buyer : t.msg_other_owner),
    title: titles.get(r.listing_id)?.title ?? "", slug: titles.get(r.listing_id)?.slug ?? "", reviewed: done.has(r.id),
  }));
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.vw_title} desc={t.vw_calendar} />
      <ViewingList t={t} lang={lang} items={items} now={nowMs()} />
    </div>
  );
}
