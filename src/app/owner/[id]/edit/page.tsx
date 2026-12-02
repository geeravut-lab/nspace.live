import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { loadEditorBundle, loadLegal, listingPermission } from "@/lib/listings/server";
import { loadFlags } from "@/lib/flags/server";
import { formFromListing, offersFromRows } from "@/lib/listings/form";
import { supabaseServer } from "@/lib/supabase/server";
import { BackLink } from "@/components/BackLink";
import { ListingEditor } from "./ListingEditor";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.wiz_edit_title, robots: { index: false } };
}

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/owner/${id}/edit`)}`);
  const bundle = await loadEditorBundle(id, user);
  if (!bundle || bundle.listing.deleted_at) notFound(); // ไม่ใช่เจ้าของ/ทีมงาน = เหมือนไม่มีอยู่
  const [{ t, lang }, legal, flags, perm] = await Promise.all([getT(), loadLegal(true), loadFlags({ fresh: true }), listingPermission(user)]);
  if (bundle.actor === "owner" && !perm.ok) redirect("/owner");
  const { data: sg } = await (await supabaseServer()).from("fs_suggestions").select("id, flag_id, source, evidence").eq("listing_id", id).eq("status", "pending").order("created_at");
  const suggestions = (sg ?? []).map((x) => ({ id: x.id as string, flag: x.flag_id as string, source: x.source as "floorplan" | "map", evidence: (x.evidence as string | null) ?? "" }));
  return (
    <div>
      <div className="mx-auto max-w-3xl px-4 pt-4 md:px-8"><BackLink pathname={`/owner/${id}/edit`} t={t} /></div>
      <ListingEditor
        t={t} lang={lang} listingId={bundle.listing.id} slug={bundle.listing.slug} status={bundle.listing.status} actor={bundle.actor}
        reviewNote={bundle.listing.review_note} legalFlags={bundle.listing.legal_flags}
        initialForm={formFromListing(bundle.listing, bundle.private)} initialOffers={offersFromRows(bundle.offers)}
        initialMedia={bundle.media} legal={legal} shortStayEnabled={flags.short_stay} aiEnabled={flags.ai_chat} sectionFlags={{ feng_shui: flags.feng_shui, ai_chat: flags.ai_chat, avatar_live: flags.avatar_live }} suggestions={suggestions}
      />
    </div>
  );
}
