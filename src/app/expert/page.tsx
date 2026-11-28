import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";
import { ExpertForm, CompleteButton } from "./ExpertForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navExpertMe, robots: { index: false } };
}

export default async function ExpertMePage() {
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect("/login?next=/expert");
  const sb = await supabaseServer();
  const [{ data: ex }, { data: cons }] = await Promise.all([
    sb.from("experts").select("headline, bio, specialties, fee_thb, mode, province, status").eq("user_id", user.id).maybeSingle(),
    sb.from("consultations").select("id, starts_at, mode, status, fee_thb, platform_fee_thb, rating").eq("expert_id", user.id).order("starts_at", { ascending: false }).limit(50),
  ]);
  return (
    <>
      <BackLink pathname="/expert" t={t} />
      <PageHeader title={t.navExpertMe} desc={t.ex_me_desc} />
      {ex && <p className="mb-3 inline-block rounded-full bg-surface-2 px-3 py-1 text-xs" data-testid="expert-status" data-status={ex.status}>{(t as Record<string, string>)[`ex_st_${ex.status}`]}</p>}
      <ExpertForm t={t} initial={ex ? { headline: ex.headline, bio: ex.bio ?? "", specialties: ex.specialties as string[], fee: String(ex.fee_thb), mode: ex.mode } : null} />
      <section className="card mt-6 p-5" aria-label={t.ex_requests}>
        <h2 className="font-semibold">{t.ex_requests}</h2>
        <ul className="mt-2 divide-y divide-line text-sm" data-testid="consults">
          {(cons ?? []).length === 0 && <li className="py-2 text-muted">{t.ex_no_requests}</li>}
          {(cons ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-2" data-testid="consult-row" data-status={c.status}>
              <span className="flex-1">{new Date(c.starts_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })} · {(t as Record<string, string>)[`ex_mode_${c.mode}`]}</span>
              <span className="tabular-nums">{formatThb(Number(c.fee_thb) - Number(c.platform_fee_thb), lang)}</span>
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{(t as Record<string, string>)[`cs_st_${c.status}`]}</span>
              {c.status === "confirmed" && <CompleteButton t={t} id={c.id} />}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">{t.ex_net_note}</p>
      </section>
    </>
  );
}
