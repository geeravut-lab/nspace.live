import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseServer } from "@/lib/supabase/server";
import { displayNames, listingTitles } from "@/lib/engage/read";
import { LoadError } from "@/components/LoadError";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.msg_title };
}

export default async function MessagesPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/messages");
  const { t, lang } = await getT();
  const { data, error } = await (await supabaseServer()).from("conversations").select("id, listing_id, buyer_id, owner_id, last_message_at").order("last_message_at", { ascending: false }).limit(60);
  if (error) { console.error("[messages] read failed:", error.code, error.message); return <div className="mx-auto max-w-2xl px-4 py-6 md:px-8 md:py-10"><PageHeader title={t.msg_title} /><LoadError t={t} href="/messages" /></div>; }
  const rows = data ?? [];
  const [names, titles] = await Promise.all([displayNames(rows.map((r) => (r.buyer_id === user.id ? r.owner_id : r.buyer_id))), listingTitles(rows.map((r) => r.listing_id), lang)]);
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 md:px-8 md:py-10">
      <PageHeader title={t.msg_title} />
      <p className="mb-4 rounded-2xl bg-gold-light/40 px-4 py-3 text-sm text-navy" data-testid="scam-note">{t.msg_scam}</p>
      {rows.length === 0 ? <p className="card p-8 text-center text-muted" data-testid="msg-empty">{t.msg_empty}</p> : (
        <ul className="card divide-y divide-line" data-testid="conv-list">
          {rows.map((r) => {
            const other = r.buyer_id === user.id ? r.owner_id : r.buyer_id;
            const label = names.get(other) || (r.buyer_id === user.id ? t.msg_other_owner : t.msg_other_buyer);
            return (
              <li key={r.id}>
                <Link href={`/messages/${r.id}`} className="block min-h-14 px-4 py-3 hover:bg-surface-2" data-testid="conv-item">
                  <span className="block font-medium">{label}</span>
                  <span className="block truncate text-sm text-muted">{titles.get(r.listing_id)?.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
