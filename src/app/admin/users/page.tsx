import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { requireAdminPage } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { UsersTable, type UserRow } from "./UsersTable";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navAdminUsers };
}
const PAGE = 30;

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdminPage();
  const [{ t }, sp] = await Promise.all([getT(), searchParams]);
  const q = (sp.q ?? "").trim().slice(0, 60).replace(/[%,()*]/g, "");
  const role = ["customer", "owner", "agent", "staff"].includes(sp.role ?? "") ? sp.role! : "";
  const status = sp.status === "suspended" ? "suspended" : "";
  const page = Math.max(0, Math.min(500, Number(sp.page ?? 0) || 0));
  const sb = supabaseAdmin();
  let query = sb.from("profiles").select("id, display_name, roles, suspended_at, suspended_reason, created_at", { count: "exact" }).order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (q) query = query.ilike("display_name", `%${q}%`);
  if (role) query = query.contains("roles", [role]);
  if (status) query = query.not("suspended_at", "is", null);
  const { data, count } = await query;
  const ids = (data ?? []).map((p) => p.id);
  const admins = new Set(((await sb.from("admins").select("user_id").in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])).data ?? []).map((a) => a.user_id as string));
  const users: UserRow[] = (data ?? []).map((p) => ({ id: p.id, name: p.display_name ?? p.id.slice(0, 8), roles: p.roles ?? [], admin: admins.has(p.id), suspended: Boolean(p.suspended_at), reason: p.suspended_reason, since: new Date(p.created_at).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" }) }));
  const base = new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}), ...(status ? { status } : {}) });
  const more = (count ?? 0) > (page + 1) * PAGE;
  return (
    <>
      <BackLink pathname="/admin/users" t={t} />
      <PageHeader title={t.usr_title} desc={t.usr_desc} />
      <form method="get" className="card mb-4 grid gap-3 p-4 sm:grid-cols-4" data-testid="users-filter">
        <label className="text-xs font-medium sm:col-span-2">{t.usr_search}<input name="q" defaultValue={q} className="field mt-1" data-testid="users-q" /></label>
        <label className="text-xs font-medium">{t.aud_role}<select name="role" defaultValue={role} className="field mt-1"><option value="">—</option>{["customer", "owner", "agent", "staff"].map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
        <label className="text-xs font-medium">{t.usr_status}<select name="status" defaultValue={status} className="field mt-1"><option value="">—</option><option value="suspended">{t.usr_suspended}</option></select></label>
        <button type="submit" className="btn btn-outline min-h-11 sm:col-span-4">{t.aud_apply}</button>
      </form>
      <p className="mb-2 text-sm text-muted" data-testid="users-count">{t.usr_total}: {count ?? 0}</p>
      <UsersTable t={t} users={users} />
      <div className="mt-4 flex gap-2">
        {page > 0 && <Link className="btn btn-outline min-h-11" href={`/admin/users?${new URLSearchParams({ ...Object.fromEntries(base), page: String(page - 1) })}`}>←</Link>}
        {more && <Link className="btn btn-outline min-h-11" href={`/admin/users?${new URLSearchParams({ ...Object.fromEntries(base), page: String(page + 1) })}`}>→</Link>}
      </div>
    </>
  );
}
