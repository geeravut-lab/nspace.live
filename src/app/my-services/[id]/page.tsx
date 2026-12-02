import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { BackLink } from "@/components/BackLink";
import { isUuid } from "@/lib/engage/server";
import { getType, orderAccess } from "@/lib/services/server";
import { loadBundle } from "@/lib/services/bundle";
import { OrderView } from "@/components/services/OrderView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_my_title, robots: { index: false } };
}

export default async function MyServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, lang, ui }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect(`/login?next=/my-services/${id}`);
  if (!isUuid(id)) notFound();
  const a = await orderAccess(user.id, id);
  if (!a || a.viewer !== "customer") {
    if (a?.viewer === "provider") redirect(`/provider/${id}`);
    if (a?.viewer === "staff") redirect(`/admin/services/${id}`);
    notFound();
  }
  const b = await loadBundle(a.order, "customer", user.id);
  const { data: prof } = await supabaseAdmin().from("profiles").select("display_name").eq("id", a.order.customer_id).maybeSingle();
  const reno = b.report ? await getType("renovation") : null;
  const repairHref = reno?.active ? `/services/renovation?from=${id}` : null;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname="/my-services" t={t} />
      <OrderView t={t} lang={lang} ui={ui} order={a.order} viewer="customer" b={b} userId={user.id} customerName={prof?.display_name ?? null} repairHref={repairHref} />
    </div>
  );
}
