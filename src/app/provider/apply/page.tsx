import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { loadTypes, myProvider, typeName } from "@/lib/services/server";
import { CredUpload, ProviderApplyForm } from "@/components/services/ProviderPanels";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_prov_apply_title, robots: { index: false } };
}

export default async function ProviderApplyPage() {
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, lang, ui }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/provider/apply");
  const prov = await myProvider(user.id);
  const types = await loadTypes();
  const { data: creds } = prov ? await supabaseAdmin().from("provider_credentials").select("id, kind, label, status, review_note, expires_on, created_at").eq("provider_id", prov.id).order("created_at") : { data: [] };
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10" data-testid="provider-apply">
      <BackLink pathname="/provider" t={t} />
      <PageHeader title={t.s12_prov_apply_title} desc={t.s12_prov_apply_desc} />
      {!prov ? (
        <section className="card p-5"><ProviderApplyForm t={t} lang={lang} types={types.filter((x) => x.flow === "project" || x.active).map((x) => ({ code: x.code, name: typeName(x, ui) }))} /></section>
      ) : (
        <>
          <p className="mb-4 inline-block rounded-full bg-surface-2 px-3 py-1 text-sm" data-testid="provider-status" data-status={prov.status}>{(t as Record<string, string>)[`s12_provst_${prov.status}`]}</p>
          <section className="card p-5" aria-labelledby="creds-h">
            <h2 id="creds-h" className="font-display text-xl font-semibold">{t.s12_cred_title}</h2>
            <p className="mt-1 text-sm text-muted">{t.s12_cred_desc}</p>
            <ul className="mt-3 divide-y divide-line text-sm" data-testid="cred-list">
              {(creds ?? []).length === 0 && <li className="py-2 text-muted">{t.s12_cred_none}</li>}
              {(creds ?? []).map((c) => <li key={c.id} className="flex flex-wrap items-center gap-2 py-2" data-testid="cred-row" data-status={c.status}><span className="flex-1">{(t as Record<string, string>)[`s12_cred_${c.kind}`]}{c.label ? ` · ${c.label}` : ""}</span><a className="text-xs underline" href={`/api/provider/credentials?id=${c.id}`} target="_blank" rel="noreferrer">{t.s12_cred_view}</a><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.status === "verified" ? "bg-primary-soft text-primary" : c.status === "rejected" ? "border border-danger bg-surface text-danger" : "bg-gold-light/60 text-navy"}`}>{(t as Record<string, string>)[`s12_credst_${c.status}`]}</span>{c.review_note && <span className="w-full text-xs text-muted">{c.review_note}</span>}</li>)}
            </ul>
            <div className="mt-4"><CredUpload t={t} /></div>
          </section>
        </>
      )}
    </div>
  );
}
