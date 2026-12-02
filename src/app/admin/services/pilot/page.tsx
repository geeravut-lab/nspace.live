import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LoadError } from "@/components/LoadError";
import { AdminServicesTabs } from "@/components/services/AdminTabs";
import { PilotForm, PilotRemove } from "@/components/services/AdminPanels";
import { loadTypes, typeName } from "@/lib/services/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_adm_tab_pilot };
}

export default async function AdminPilotPage() {
  const { t, ui } = await getT();
  const admin = supabaseAdmin();
  const [{ data: rows, error }, types, users] = await Promise.all([
    admin.from("service_pilot_users").select("user_id, created_at").order("created_at", { ascending: false }).limit(200),
    loadTypes(),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  if (error) return <LoadError t={t} href="/admin/services/pilot" />;
  const mail = new Map(users.data.users.map((u) => [u.id, u.email ?? u.id]));
  const pilotTypes = types.filter((x) => x.audience === "pilot");
  return (
    <>
      <BackLink pathname="/admin/services/pilot" t={t} />
      <PageHeader title={t.navAdminServices} desc={t.s12_adm_pilot_desc} />
      <AdminServicesTabs t={t} active="pilot" />
      <section className="card p-4" aria-labelledby="pilot-types-h">
        <h2 id="pilot-types-h" className="font-display text-xl font-semibold">{t.s12_pilot_services}</h2>
        <ul className="mt-2 flex flex-wrap gap-2" data-testid="pilot-types">
          {pilotTypes.length === 0 && <li className="text-sm text-muted">{t.aud_empty}</li>}
          {pilotTypes.map((x) => <li key={x.code} className="rounded-full bg-gold-light/60 px-3 py-1 text-sm text-navy" data-code={x.code}>{typeName(x, ui)} · {x.active ? t.s12_active : t.s12_inactive}</li>)}
        </ul>
      </section>
      <section className="card mt-5 p-4" aria-labelledby="pilot-users-h">
        <h2 id="pilot-users-h" className="font-display text-xl font-semibold">{t.s12_pilot_users}</h2>
        <p className="mt-1 text-sm text-muted">{t.s12_pilot_note}</p>
        <ul className="mt-3 divide-y divide-line" data-testid="pilot-users">
          {(rows ?? []).length === 0 && <li className="py-2 text-sm text-muted">{t.aud_empty}</li>}
          {(rows ?? []).map((r) => <li key={r.user_id as string} className="flex flex-wrap items-center gap-3 py-2 text-sm" data-testid="pilot-user"><span className="min-w-0 flex-1 truncate">{mail.get(r.user_id as string)}</span><PilotRemove t={t} userId={r.user_id as string} /></li>)}
        </ul>
        <div className="mt-4"><PilotForm t={t} /></div>
      </section>
    </>
  );
}
