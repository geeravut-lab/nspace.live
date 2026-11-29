import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { LISTER_ROLES, lacksRole, RoleRequired } from "@/lib/auth/role-gate";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { ReverseSender } from "./ReverseSender";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.rm_owner_title };
}

export default async function OwnerReversePage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/owner/reverse");
  if (await lacksRole(user, LISTER_ROLES)) return <RoleRequired />;
  const { t, lang } = await getT();
  const { data } = await (await supabaseServer()).from("listings").select("id, slug, title_th, title_en").eq("owner_id", user.id).eq("status", "published").is("deleted_at", null).order("updated_at", { ascending: false }).limit(50);
  const items = (data ?? []).map((l) => ({ id: l.id as string, title: ((lang === "th" ? l.title_th || l.title_en : l.title_en || l.title_th) as string | null) ?? l.slug }));
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.rm_owner_title} desc={t.rm_owner_desc} />
      <ReverseSender t={t} items={items} />
    </div>
  );
}
