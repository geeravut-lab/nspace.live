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
import { CommissionCard, type CommissionCurrent } from "@/components/deals/CommissionCard";
import { loadDealSettings } from "@/lib/deals/server";
import { dealKindsOf } from "@/lib/deals/rules";
import { supabaseAdmin } from "@/lib/supabase/admin";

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
  // ค่านายหน้าสำเร็จรูป (เฟส 13-F) — แสดงเมื่อเปิดฟีเจอร์ และเฉพาะเจ้าของประกาศ
  let commission: { current: CommissionCurrent; kinds: ("sale" | "rent")[]; limits: Awaited<ReturnType<typeof loadDealSettings>>; active: boolean } | null = null;
  if (flags.deals && bundle.actor === "owner") {
    const admin = supabaseAdmin();
    const [limits, { data: c }, { count }] = await Promise.all([
      loadDealSettings(),
      admin.from("listing_commissions").select("kind, value, tail_days, status, signed_name, signed_at").eq("listing_id", id).maybeSingle(),
      admin.from("deals").select("id", { count: "exact", head: true }).eq("listing_id", id).in("status", ["open", "review", "invoiced"]),
    ]);
    const kinds = dealKindsOf(bundle.offers.filter((o) => o.active).map((o) => o.offer_type as string));
    if (kinds.length) commission = {
      kinds, limits, active: (count ?? 0) > 0,
      current: c ? { kind: c.kind, value: Number(c.value), tailDays: c.tail_days, status: c.status, signedName: c.signed_name, signedAt: c.signed_at } : null,
    };
  }
  return (
    <div>
      <div className="mx-auto max-w-3xl px-4 pt-4 md:px-8"><BackLink pathname={`/owner/${id}/edit`} t={t} /></div>
      <ListingEditor
        t={t} lang={lang} listingId={bundle.listing.id} slug={bundle.listing.slug} status={bundle.listing.status} actor={bundle.actor}
        reviewNote={bundle.listing.review_note} legalFlags={bundle.listing.legal_flags}
        initialForm={formFromListing(bundle.listing, bundle.private)} initialOffers={offersFromRows(bundle.offers)}
        initialMedia={bundle.media} legal={legal} shortStayEnabled={flags.short_stay} aiEnabled={flags.ai_chat} sectionFlags={{ feng_shui: flags.feng_shui, ai_chat: flags.ai_chat, avatar_live: flags.avatar_live }} suggestions={suggestions}
      />
      {commission && <CommissionCard t={t} lang={lang} listingId={bundle.listing.id} dealKinds={commission.kinds} current={commission.current} limits={commission.limits} hasActiveDeal={commission.active} />}
    </div>
  );
}
