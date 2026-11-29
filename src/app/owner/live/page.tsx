import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { LISTER_ROLES, lacksRole, RoleRequired } from "@/lib/auth/role-gate";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { LiveScheduler } from "./LiveScheduler";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.lv_owner_title };
}
export default async function OwnerLivePage() {
  if (!(await featureEnabled("avatar_live"))) notFound();
  const user = await getUser();
  if (!user) redirect("/login?next=/owner/live");
  if (await lacksRole(user, LISTER_ROLES)) return <RoleRequired />;
  const { t, lang } = await getT();
  const sb = await supabaseServer();
  const [{ data: ls }, { data: ss }] = await Promise.all([
    sb.from("listings").select("id, slug, title_th, title_en").eq("owner_id", user.id).eq("status", "published").is("deleted_at", null).limit(50),
    sb.from("live_sessions").select("id, title, starts_at, platform, status").eq("host_id", user.id).in("status", ["scheduled", "live"]).order("starts_at").limit(30),
  ]);
  const listings = (ls ?? []).map((l) => ({ id: l.id as string, title: ((lang === "th" ? l.title_th || l.title_en : l.title_en || l.title_th) as string | null) ?? l.slug }));
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.lv_owner_title} desc={t.lv_owner_desc} />
      <LiveScheduler t={t} lang={lang} listings={listings} sessions={(ss ?? []).map((s) => ({ id: s.id as string, title: s.title as string, startsAt: s.starts_at as string, platform: s.platform as string }))} />
    </div>
  );
}
