import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { listingPermission } from "@/lib/listings/server";
import { BackLink } from "@/components/BackLink";
import { NewListingForm } from "./NewListingForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navListProperty };
}

export default async function NewListingPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/owner/new");
  const [{ t }, perm] = await Promise.all([getT(), listingPermission(user)]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname="/owner/new" t={t} />
      {perm.ok ? (
        <NewListingForm t={t} />
      ) : (
        <div role="note" className="card mt-4 p-6" data-testid="cannot-list">
          <h1 className="font-display text-2xl font-semibold">{t.own_not_allowed}</h1>
          <p className="mt-2 text-muted">{(t as Record<string, string>)[perm.code] ?? t.err_unknown}</p>
          {perm.code === "err_listing_role" && <Link href="/account" className="btn btn-primary mt-4">{t.own_goto_account}</Link>}
        </div>
      )}
    </div>
  );
}
