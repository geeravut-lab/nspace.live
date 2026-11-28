import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { loadLineConfig } from "@/lib/line/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { LineConnect } from "./LineConnect";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.al_title };
}

export default async function AccountLinePage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/account/line");
  const { t, lang } = await getT();
  const cfg = await loadLineConfig();
  const [{ data: link }, { data: prefs }] = await Promise.all([
    supabaseAdmin().from("line_links").select("status, last_error, code_expires_at").eq("user_id", user.id).maybeSingle(),
    (await supabaseServer()).from("notification_prefs").select("line_transactional, line_reminders").maybeSingle(),
  ]);
  const available = cfg.enabled && Boolean(cfg.secret) && Boolean(cfg.token);
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname="/account/line" t={t} />
      <PageHeader title={t.al_title} desc={t.al_desc} />
      <LineConnect t={t} lang={lang} available={available} basicId={cfg.basicId} status={(link?.status as "pending" | "active" | "stopped" | undefined) ?? null} lastError={link?.last_error ?? null}
        prefs={{ transactional: prefs?.line_transactional ?? true, reminders: prefs?.line_reminders ?? false }} />
    </div>
  );
}
