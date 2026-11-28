import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { ExpertReview } from "./ExpertReview";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminExperts };
}

export default async function AdminExpertsPage() {
  await requireAdminPage();
  const { t } = await getT();
  const admin = supabaseAdmin();
  const { data } = await admin.from("experts").select("user_id, headline, bio, fee_thb, status, commission_pct").order("created_at", { ascending: false }).limit(100);
  const ids = (data ?? []).map((e) => e.user_id);
  const { data: profs } = ids.length ? await admin.from("profiles").select("id, display_name").in("id", ids) : { data: [] };
  const name = Object.fromEntries((profs ?? []).map((p) => [p.id, p.display_name ?? p.id.slice(0, 8)]));
  return (
    <>
      <BackLink pathname="/admin/experts" t={t} />
      <PageHeader title={t.navAdminExperts} desc={t.ex_adm_desc} />
      <ul className="space-y-3" data-testid="expert-queue">
        {(data ?? []).length === 0 && <li className="card p-4 text-muted">{t.aud_empty}</li>}
        {(data ?? []).map((e) => (
          <li key={e.user_id} className="card p-4" data-testid="expert-item" data-name={name[e.user_id]} data-status={e.status}>
            <p className="font-medium">{name[e.user_id]} <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs">{(t as Record<string, string>)[`ex_st_${e.status}`]}</span></p>
            <p className="text-sm">{e.headline}</p>
            {e.bio && <p className="mt-1 whitespace-pre-line text-xs text-muted">{e.bio}</p>}
            {e.status === "pending" && <ExpertReview t={t} userId={e.user_id} />}
          </li>
        ))}
      </ul>
    </>
  );
}
