import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CARD_SELECT, toCard } from "@/lib/listings/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { STATUSES } from "@/lib/listings/constants";
import { lbl } from "@/lib/listings/labels";
import { AdminListings, type AdminRow } from "./AdminListings";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_title };
}

export default async function AdminListingsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const sp = await searchParams;
  const { t, lang } = await getT();
  const filter = sp.status === "trash" || sp.status === "all" || (STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as string) : "pending_review";   // "all" ต้องอยู่ในรายการที่รับ ไม่งั้นแท็บ "ทั้งหมด" ตกไปแสดงคิวรอตรวจ (ว่าง)
  const admin = supabaseAdmin();
  let q = admin.from("listings").select(`${CARD_SELECT},owner_id,deleted_at,review_note,submitted_at`).order("submitted_at", { ascending: true, nullsFirst: false }).order("updated_at", { ascending: false }).limit(100);
  if (filter === "trash") q = q.not("deleted_at", "is", null);
  else if (filter !== "all") q = q.eq("status", filter).is("deleted_at", null);
  else q = q.is("deleted_at", null);
  const { data } = await q;
  const raw = (data ?? []) as unknown as (Parameters<typeof toCard>[0] & { owner_id: string; deleted_at: string | null; review_note: string | null; submitted_at: string | null })[];
  const owners = new Map<string, string>();
  for (const id of new Set(raw.map((r) => r.owner_id))) {
    const u = await admin.auth.admin.getUserById(id);
    owners.set(id, u.data.user?.email ?? id.slice(0, 8));
  }
  const { data: licenses } = raw.length
    ? await admin.from("listing_offers").select("listing_id, license_status, license_kind, license_no").eq("offer_type", "rent_short").in("listing_id", raw.map((r) => r.id))
    : { data: [] };
  const { data: scr } = raw.length ? await admin.from("listing_ai").select("listing_id, screening").in("listing_id", raw.map((r) => r.id)) : { data: [] };
  const screens = new Map((scr ?? []).map((x) => [x.listing_id as string, x.screening as AdminRow["screening"]]));
  const lic = new Map((licenses ?? []).map((l) => [l.listing_id, l]));
  const rows: AdminRow[] = raw.map((r) => ({
    screening: screens.get(r.id) ?? null, card: toCard(r, lang), owner: owners.get(r.owner_id) ?? "", deletedAt: r.deleted_at, submittedAt: r.submitted_at, id: r.id,
    license: lic.get(r.id) ? { status: lic.get(r.id)!.license_status, kind: lic.get(r.id)!.license_kind, no: lic.get(r.id)!.license_no } : null,
  }));
  const tabs = ["pending_review", "published", "rejected", "draft", "archived", "all", "trash"];
  return (
    <div>
      <BackLink pathname="/admin/listings" t={t} />
      <PageHeader title={t.adm_title} desc={t.adm_desc} />
      <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto" role="tablist">
        {tabs.map((s) => (
          <Link key={s} href={`/admin/listings?status=${s}`} role="tab" aria-selected={filter === s} data-testid={`adm-tab-${s}`} className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium ${filter === s ? "bg-primary text-on-primary" : "bg-surface-2 hover:bg-primary-soft"}`}>
            {s === "all" ? t.adm_all : s === "trash" ? t.adm_trash : s === "pending_review" ? t.adm_queue : lbl(t, "status_", s)}
          </Link>
        ))}
      </div>
      <AdminListings t={t} lang={lang} rows={rows} />
    </div>
  );
}
