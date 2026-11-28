import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { VerifyPanel, type VerifyItem } from "./VerifyPanel";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.vf_title };
}

export default async function VerifyPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/verify");
  const { t, lang } = await getT();
  const sb = await supabaseServer();
  const [{ data: vs }, { data: ls }, { data: p }] = await Promise.all([
    sb.from("verifications").select("id, subject, listing_id, status, reference_no, doc_paths, review_note").eq("user_id", user.id).order("created_at", { ascending: false }),
    sb.from("listings").select("id, slug, title_th, title_en, title_verified_at").eq("owner_id", user.id).is("deleted_at", null).order("updated_at", { ascending: false }).limit(50),
    sb.from("profiles").select("identity_verified_at, agent_verified_at").eq("id", user.id).maybeSingle(),
  ]);
  const listings = (ls ?? []).map((l) => ({ id: l.id as string, title: ((lang === "th" ? l.title_th || l.title_en : l.title_en || l.title_th) as string | null) ?? l.slug, verified: Boolean(l.title_verified_at) }));
  const items: VerifyItem[] = (vs ?? []).map((v) => ({ id: v.id, subject: v.subject, listingId: v.listing_id, status: v.status, reference: v.reference_no ?? "", docs: v.doc_paths.length, note: v.review_note }));
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname="/verify" t={t} />
      <PageHeader title={t.vf_title} desc={t.vf_desc} />
      <VerifyPanel t={t} items={items} listings={listings} identityDone={Boolean(p?.identity_verified_at)} agentDone={Boolean(p?.agent_verified_at)} />
    </div>
  );
}
