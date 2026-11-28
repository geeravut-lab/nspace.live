import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navExperts };
}

export default async function ExpertsPage() {
  const { t, lang } = await getT();
  const sb = await supabaseServer();
  const { data } = await sb.from("experts").select("user_id, headline, specialties, fee_thb, mode, province").eq("status", "approved").order("created_at");
  const ids = (data ?? []).map((e) => e.user_id);
  const admin = supabaseAdmin();
  const [{ data: profs }, { data: rates }] = await Promise.all([
    ids.length ? admin.from("profiles").select("id, display_name").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length ? admin.from("consultations").select("expert_id, rating").in("expert_id", ids).not("rating", "is", null) : Promise.resolve({ data: [] }),
  ]);
  const name = Object.fromEntries((profs ?? []).map((p) => [p.id, p.display_name ?? ""]));
  const avg = (id: string) => { const r = (rates ?? []).filter((x) => x.expert_id === id).map((x) => x.rating as number); return r.length ? { v: r.reduce((a, b) => a + b, 0) / r.length, n: r.length } : null; };
  return (
    <>
      <BackLink pathname="/experts" t={t} />
      <PageHeader title={t.navExperts} desc={t.ex_desc} />
      <ul className="grid gap-4 md:grid-cols-2" data-testid="experts">
        {(data ?? []).length === 0 && <li className="card p-4 text-muted">{t.ex_empty}</li>}
        {(data ?? []).map((e) => { const a = avg(e.user_id); return (
          <li key={e.user_id} className="card p-5" data-testid="expert-card">
            <h2 className="font-semibold">{name[e.user_id]}</h2>
            <p className="text-sm">{e.headline}</p>
            <p className="mt-1 text-xs text-muted">{(e.specialties as string[]).map((s) => (t as Record<string, string>)[`ex_sp_${s}`] ?? s).join(" · ")}</p>
            <p className="mt-2 flex items-center gap-3 text-sm"><span className="tabular-nums">{formatThb(Number(e.fee_thb), lang)}</span><span className="text-xs text-muted">{(t as Record<string, string>)[`ex_mode_${e.mode}`]}</span>{a && <span className="text-xs" data-testid="expert-rating">★ {a.v.toFixed(1)} ({a.n})</span>}</p>
            <Link href={`/experts/${e.user_id}`} className="btn btn-primary mt-3 min-h-11" data-testid="expert-open">{t.ex_book}</Link>
          </li>
        ); })}
      </ul>
    </>
  );
}
