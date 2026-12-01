import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseServer } from "@/lib/supabase/server";
import { loadTakra } from "@/lib/takra/server";
import { listingTitles } from "@/lib/engage/read";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.lv_title };
}

const nowMs = () => Date.now();

export default async function LivePage() {
  if (!(await featureEnabled("avatar_live"))) notFound();
  const [{ t, lang }, user, cfg] = await Promise.all([getT(), getUser(), loadTakra()]);
  const sb = await supabaseServer();
  const { data } = await sb.from("live_sessions").select("id, listing_id, title, starts_at, platform, url, status").in("status", ["scheduled", "live"]).gte("starts_at", new Date(nowMs() - 3 * 3600_000).toISOString()).order("starts_at").limit(30);
  const rows = data ?? [];
  const titles = await listingTitles(rows.map((r) => r.listing_id), lang);
  const embed = cfg.mode === "embed" && cfg.embedUrl;
  const assistantOn = await featureEnabled("ai_chat");
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.lv_title} desc={t.lv_desc} />
      {embed ? (
        <div className="card mb-6 overflow-hidden" data-testid="live-embed">
          <iframe src={cfg.embedUrl!} title={t.lv_title} className="aspect-video w-full" loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" allow="autoplay; fullscreen" />
        </div>
      ) : (
        <div className="card mb-6 p-5" data-testid="live-fallback">
          <p className="font-medium">{t.lv_fallback_title}</p>
          <p className="mt-1 text-sm text-muted">{t.lv_fallback_desc}</p>
          {cfg.fallbackAssistant && assistantOn && <Link href={user ? "/assistant" : "/login?next=/assistant"} className="btn btn-primary mt-4" data-testid="live-assistant">{t.lv_open_assistant}</Link>}
        </div>
      )}
      <h2 className="gold-rule font-display text-2xl font-semibold">{t.lv_schedule}</h2>
      {rows.length === 0 ? <p className="mt-5 text-sm text-muted" data-testid="live-empty">{t.lv_none}</p> : (
        <ul className="mt-5 space-y-3" data-testid="live-list">
          {rows.map((r) => {
            const l = titles.get(r.listing_id);
            return (
              <li key={r.id} className="card p-4" data-testid="live-item">
                <p className="font-medium">{r.title}</p>
                <p className="text-sm text-muted"><time dateTime={r.starts_at}>{new Date(r.starts_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "full", timeStyle: "short" })}</time> · {(t as Record<string, string>)[`lv_p_${r.platform}`]}</p>
                <div className="mt-2 flex flex-wrap gap-3 text-sm">
                  {l && <Link href={`/p/${l.slug}`} className="font-medium text-primary underline">{l.title}</Link>}
                  {r.url && <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline" data-track-tool="live_watch" data-testid="live-join">{t.lv_join}</a>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
