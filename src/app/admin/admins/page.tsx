import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { loadSettings } from "@/lib/settings/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { AdminsPanel } from "./AdminsPanel";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adminAdminsTitle };
}

export default async function AdminsPage() {
  const [{ t }, me, settings] = await Promise.all([getT(), getUser(), loadSettings({ fresh: true })]);
  const admin = supabaseAdmin();
  const { data } = await admin.from("admins").select("user_id, granted_at").order("granted_at", { ascending: true });
  const rows = await Promise.all(
    (data ?? []).map(async (a) => {
      const u = await admin.auth.admin.getUserById(a.user_id);
      const email = u.data.user?.email ?? null;
      return { id: a.user_id as string, email, isOwner: Boolean(email && settings.ownerEmails.includes(email.toLowerCase())), isMe: a.user_id === me?.id };
    }),
  );
  return (
    <>
      <BackLink pathname="/admin/admins" t={t} />
      <PageHeader title={t.adminAdminsTitle} desc={t.adminAdminsDesc} />
      <AdminsPanel t={t} rows={rows} />
    </>
  );
}
