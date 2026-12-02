import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { featureEnabled } from "@/lib/flags/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { BackLink } from "@/components/BackLink";
import { isUuid } from "@/lib/engage/server";
import { orderAccess } from "@/lib/services/server";
import { loadBundle } from "@/lib/services/bundle";
import { OrderView } from "@/components/services/OrderView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.s12_prov_home_title, robots: { index: false } };
}

export default async function ProviderJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await featureEnabled("services"))) notFound();
  const [{ t, lang, ui }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect(`/login?next=/provider/${id}`);
  if (!isUuid(id)) notFound();
  const a = await orderAccess(user.id, id);
  if (!a) notFound();
  if (a.viewer === "customer") redirect(`/my-services/${id}`);
  if (a.viewer === "staff") redirect(`/admin/services/${id}`);
  const b = await loadBundle(a.order, "provider", user.id);
  const { data: prof } = await supabaseAdmin().from("profiles").select("display_name").eq("id", a.order.customer_id).maybeSingle();
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname="/provider" t={t} />
      <OrderView t={t} lang={lang} ui={ui} order={a.order} viewer="provider" b={b} userId={user.id} customerName={prof?.display_name ?? null} />
    </div>
  );
}
