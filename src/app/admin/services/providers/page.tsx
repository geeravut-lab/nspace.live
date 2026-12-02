import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LoadError } from "@/components/LoadError";
import { AdminServicesTabs } from "@/components/services/AdminTabs";
import { CredReview, ProviderReview } from "@/components/services/AdminPanels";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminServices };
}

export default async function AdminProvidersPage() {
  const { t } = await getT();
  const admin = supabaseAdmin();
  const [{ data: provs, error }, { data: creds }] = await Promise.all([
    admin.from("service_providers").select("id, owner_user, name, kind, status, provinces, service_codes, bio, review_note, rating_avg, rating_count, created_at").order("created_at", { ascending: false }).limit(100),
    admin.from("provider_credentials").select("id, provider_id, kind, label, status, expires_on, review_note").order("created_at"),
  ]);
  if (error) return <LoadError t={t} href="/admin/services/providers" />;
  return (
    <>
      <BackLink pathname="/admin/services/providers" t={t} />
      <PageHeader title={t.navAdminServices} desc={t.s12_adm_providers_desc} />
      <AdminServicesTabs t={t} active="providers" />
      <ul className="space-y-4" data-testid="adm-providers">
        {(provs ?? []).length === 0 && <li className="card p-4 text-muted">{t.aud_empty}</li>}
        {(provs ?? []).map((p) => (
          <li key={p.id} className="card p-4" data-testid="adm-provider" data-status={p.status} data-name={p.name}>
            <div className="flex flex-wrap items-center gap-2"><b>{p.name}</b><span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{(t as Record<string, string>)[`s12_prov_kind_${p.kind}`]}</span><span className="ml-auto rounded-full bg-gold-light/60 px-2 py-0.5 text-xs font-semibold text-navy">{(t as Record<string, string>)[`s12_provst_${p.status}`]}</span></div>
            <p className="mt-1 text-xs text-muted">{(p.service_codes ?? []).join(", ")} · {(p.provinces ?? []).join(", ")}</p>
            {p.bio && <p className="mt-1 text-sm">{p.bio}</p>}
            <ul className="mt-3 divide-y divide-line text-sm">
              {(creds ?? []).filter((c) => c.provider_id === p.id).map((c) => (
                <li key={c.id} className="py-2" data-testid="adm-cred" data-status={c.status}>
                  <div className="flex flex-wrap items-center gap-2"><span className="flex-1">{(t as Record<string, string>)[`s12_cred_${c.kind}`]}{c.label ? ` · ${c.label}` : ""}</span><a className="text-xs underline" href={`/api/provider/credentials?id=${c.id}`} target="_blank" rel="noreferrer">{t.s12_cred_view}</a><span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{(t as Record<string, string>)[`s12_credst_${c.status}`]}{c.expires_on ? ` · ${c.expires_on}` : ""}</span></div>
                  {c.status === "pending" && <CredReview t={t} credId={c.id} />}
                </li>
              ))}
            </ul>
            <ProviderReview t={t} providerId={p.id} status={p.status} />
          </li>
        ))}
      </ul>
    </>
  );
}
