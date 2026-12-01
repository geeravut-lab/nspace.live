import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { isUuid } from "@/lib/engage/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { trackUsage } from "@/lib/usage/server";
import { formatThb } from "@/lib/listings/format";
import { BookForm, ReviewBox } from "./BookForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navExperts };
}

export default async function ExpertPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!isUuid(id)) notFound();
  const sb = await supabaseServer();
  const { data: e } = await sb.from("experts").select("user_id, headline, bio, specialties, fee_thb, mode, status").eq("user_id", id).maybeSingle();
  if (!e || e.status !== "approved") notFound();
  const admin = supabaseAdmin();
  const [{ data: p }, { data: done }] = await Promise.all([
    admin.from("profiles").select("display_name").eq("id", id).maybeSingle(),
    user ? admin.from("consultations").select("id, rating").eq("expert_id", id).eq("client_id", user.id).eq("status", "completed") : Promise.resolve({ data: [] }),
  ]);
  void trackUsage({ kind: "tool", key: "expert_open" }, user?.id ?? null);
  const pending = (done ?? []).find((c) => c.rating == null);
  return (
    <>
      <BackLink pathname="/experts/[id]" t={t} />
      <PageHeader title={p?.display_name ?? ""} desc={e.headline} />
      <section className="card p-5">
        {e.bio && <p className="whitespace-pre-line text-sm">{e.bio}</p>}
        <p className="mt-3 text-sm">{t.ex_fee}: <b className="tabular-nums" data-testid="expert-fee">{formatThb(Number(e.fee_thb), lang)}</b></p>
        <p className="mt-2 rounded-xl bg-surface-2 p-3 text-xs">{t.ex_belief}</p>
      </section>
      <section className="card mt-4 p-5">
        {user ? <BookForm t={t} expertId={id} mode={e.mode} /> : <a className="btn btn-primary" href={`/login?next=/experts/${id}`}>{t.ex_login}</a>}
      </section>
      {pending && <ReviewBox t={t} id={pending.id} />}
    </>
  );
}
