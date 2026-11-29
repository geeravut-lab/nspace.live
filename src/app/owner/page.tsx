import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { LISTER_ROLES, lacksRole, RoleRequired } from "@/lib/auth/role-gate";
import { supabaseServer } from "@/lib/supabase/server";
import { listingPermission, CARD_SELECT, toCard } from "@/lib/listings/server";
import { PageHeader } from "@/components/PageHeader";
import { OwnerList, type OwnerItem } from "./OwnerList";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.own_title };
}

export default async function OwnerPage({ searchParams }: { searchParams: Promise<{ tab?: string; submitted?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/login?next=/owner");
  if (await lacksRole(user, LISTER_ROLES)) return <RoleRequired />;
  const sp = await searchParams;
  const [{ t, lang }, perm] = await Promise.all([getT(), listingPermission(user)]);
  // ผ่าน RLS ด้วย client ของผู้ใช้เอง: เห็นเฉพาะประกาศของตัวเอง (รวมร่างและในถังขยะ)
  const { data } = await (await supabaseServer())
    .from("listings")
    .select(`${CARD_SELECT},deleted_at,review_note,last_confirmed_at,off_market`)
    .eq("owner_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(200);
  const items: OwnerItem[] = ((data ?? []) as unknown as (Parameters<typeof toCard>[0] & { deleted_at: string | null; review_note: string | null; last_confirmed_at: string | null; off_market: boolean })[]).map((r) => ({
    card: toCard(r, lang), deletedAt: r.deleted_at, reviewNote: r.review_note, lastConfirmedAt: r.last_confirmed_at, offMarket: r.off_market,
  }));
  const tab = ["all", "live", "draft", "pending", "trash"].includes(sp.tab ?? "") ? (sp.tab as string) : "all";

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.own_title} desc={t.own_desc} />
      {sp.submitted && <p role="status" className="mb-4 rounded-2xl border border-success/40 bg-success/10 p-4 text-success" data-testid="submitted-banner">{t.wiz_submitted}</p>}
      {!perm.ok && (
        <div role="note" className="mb-6 rounded-2xl border border-gold/60 bg-surface-2 p-5" data-testid="cannot-list">
          <p className="font-semibold">{t.own_not_allowed}</p>
          <p className="mt-1 text-sm text-muted">{errorTextSafe(perm.code, t)}</p>
          {perm.code === "err_listing_role" && <Link href="/account" className="btn btn-primary mt-3">{t.own_goto_account}</Link>}
        </div>
      )}
      {perm.ok && (
        <Link href="/owner/new" className="btn btn-primary mb-6" data-testid="new-listing"><Plus aria-hidden className="size-5" />{t.own_new}</Link>
      )}
      <OwnerList t={t} lang={lang} items={items} tab={tab} canList={perm.ok} />
    </div>
  );
}

function errorTextSafe(code: string, t: Record<string, string>) {
  return t[code] ?? t.err_unknown;
}
