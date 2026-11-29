import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { LoadError } from "@/components/LoadError";
import { PageHeader } from "@/components/PageHeader";
import { MarkAllRead } from "./MarkAllRead";
import { OpenRead } from "./OpenRead";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.nt_title };
}

export default async function NotificationsPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/notifications");
  const { t, lang } = await getT();
  const { data, error } = await (await supabaseServer()).from("notifications").select("id, kind, href, read_at, created_at").order("created_at", { ascending: false }).limit(60);
  if (error) { console.error("[notifications] read failed:", error.code, error.message); return <div className="mx-auto max-w-2xl px-4 py-6 md:px-8 md:py-10"><PageHeader title={t.nt_title} /><LoadError t={t} href="/notifications" /></div>; }
  const rows = data ?? [];
  const unread = rows.filter((r) => !r.read_at).length;
  const label = (k: string) => (t as Record<string, string>)[`nt_${k}`] ?? k;
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.nt_title} />
      {unread > 0 && <MarkAllRead t={t} />}
      {rows.length === 0 ? <p className="card p-8 text-center text-muted" data-testid="nt-empty">{t.nt_empty}</p> : (
        <ul className="card divide-y divide-line" data-testid="nt-list">
          {rows.map((r) => {
            const inner = (
              <span className="flex items-center gap-3 px-4 py-3">
                <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${r.read_at ? "bg-line" : "bg-primary"}`} />
                <span className="flex-1">{label(r.kind)}</span>
                <time className="text-xs text-muted" dateTime={r.created_at}>{new Date(r.created_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "short", timeStyle: "short" })}</time>
              </span>
            );
            return (
              <li key={r.id} data-unread={r.read_at ? "0" : "1"} data-testid="nt-item">
                {r.href ? <Link href={`/notifications/open/${r.id}`} prefetch={false} className="block min-h-12 hover:bg-surface-2" data-testid="nt-open">{inner}</Link> : r.read_at ? inner : <OpenRead id={r.id}>{inner}</OpenRead>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
