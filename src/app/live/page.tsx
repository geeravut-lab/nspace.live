import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/ComingSoon";
import { featureEnabled } from "@/lib/flags/server";

export default async function Page() {
  if (!(await featureEnabled("avatar_live"))) notFound();
  return <ComingSoon title="navLive" phase={6} pathname="/live" />;
}
