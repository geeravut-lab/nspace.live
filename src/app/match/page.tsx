import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/ComingSoon";
import { featureEnabled } from "@/lib/flags/server";

export default async function Page() {
  if (!(await featureEnabled("feng_shui"))) notFound();
  return <ComingSoon title="navMatch" phase={3} pathname="/match" />;
}
