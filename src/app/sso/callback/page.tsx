import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { SsoCallback } from "./SsoCallback";

export const metadata: Metadata = { title: "LINE (Aivora)", robots: { index: false } };

export default async function SsoCallbackPage() {
  const { t } = await getT();
  return <SsoCallback t={t} />;
}
