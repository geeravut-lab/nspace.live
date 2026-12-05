import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { LISTER_ROLES, lacksRole, RoleRequired } from "@/lib/auth/role-gate";
import { supabaseServer } from "@/lib/supabase/server";
import { displayNames, listingTitles } from "@/lib/engage/read";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { dealKindsOf, kindFitsDeal, type CommissionKind } from "@/lib/deals/rules";
import { PageHeader } from "@/components/PageHeader";
import { LeadBoard, type LeadItem } from "./LeadBoard";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.ld_title };
}

export default async function LeadsPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/owner/leads");
  if (await lacksRole(user, LISTER_ROLES)) return <RoleRequired />;
  const { t, lang } = await getT();
  const sb = await supabaseServer();
  const [{ data: leads }, { data: offers }, { data: convs }] = await Promise.all([
    sb.from("leads").select("id, listing_id, buyer_id, stage, note, source, updated_at").eq("owner_id", user.id).order("updated_at", { ascending: false }).limit(200),
    sb.from("price_offers").select("id, listing_id, buyer_id, offer_type, amount_thb, status, message").eq("owner_id", user.id).in("status", ["submitted", "countered"]).limit(200),
    sb.from("conversations").select("id, listing_id, buyer_id").eq("owner_id", user.id).limit(200),
  ]);
  const rows = leads ?? [];
  const [names, titles] = await Promise.all([displayNames(rows.map((r) => r.buyer_id)), listingTitles(rows.map((r) => r.listing_id), lang)]);
  // ค่านายหน้าสำเร็จรูป (13-F): ดีล + ข้อตกลงของลีดเหล่านี้ — ทนช่วง migration (อ่านพลาด = ไม่แสดงปุ่ม)
  const dealsOn = await featureEnabled("deals");
  const dealMap = new Map<string, { id: string; status: string }>();
  const commMap = new Map<string, { kind: CommissionKind }>();
  const kindsMap = new Map<string, ("sale" | "rent")[]>();
  if (dealsOn && rows.length) {
    const admin = supabaseAdmin();
    const lids = [...new Set(rows.map((r) => r.listing_id))];
    const [dl, cm, of] = await Promise.all([
      admin.from("deals").select("id, listing_id, buyer_id, status, created_at").eq("owner_id", user.id).in("listing_id", lids).order("created_at", { ascending: false }),
      admin.from("listing_commissions").select("listing_id, kind").eq("owner_id", user.id).eq("status", "active").in("listing_id", lids),
      admin.from("listing_offers").select("listing_id, offer_type").eq("active", true).in("listing_id", lids),
    ]);
    for (const d of dl.data ?? []) { if (d.status === "cancelled") continue; const k = `${d.listing_id}:${d.buyer_id}`; if (!dealMap.has(k)) dealMap.set(k, { id: d.id, status: d.status }); }
    for (const c of cm.data ?? []) commMap.set(c.listing_id, { kind: c.kind as CommissionKind });
    for (const l of lids) kindsMap.set(l, dealKindsOf((of.data ?? []).filter((o) => o.listing_id === l).map((o) => o.offer_type as string)));
  }
  const items: LeadItem[] = rows.map((r) => ({
    id: r.id, stage: r.stage, note: r.note ?? "", buyer: names.get(r.buyer_id) || t.ld_buyer, title: titles.get(r.listing_id)?.title ?? "", slug: titles.get(r.listing_id)?.slug ?? "",
    deal: dealsOn ? {
      existing: dealMap.get(`${r.listing_id}:${r.buyer_id}`) ?? null, listingId: r.listing_id,
      kinds: (kindsMap.get(r.listing_id) ?? []).filter((k) => !commMap.get(r.listing_id) || kindFitsDeal(commMap.get(r.listing_id)!.kind, k)),
      hasCommission: commMap.has(r.listing_id),
    } : null,
    chatId: (convs ?? []).find((c) => c.listing_id === r.listing_id && c.buyer_id === r.buyer_id)?.id ?? null,
    offer: (offers ?? []).filter((o) => o.listing_id === r.listing_id && o.buyer_id === r.buyer_id).map((o) => ({ id: o.id, type: o.offer_type, amount: Number(o.amount_thb), status: o.status, message: o.message }))[0] ?? null,
  }));
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.ld_title} desc={t.ld_desc} />
      <LeadBoard t={t} lang={lang} items={items} />
    </div>
  );
}
