import type { Metadata } from "next";
import { getLang } from "@/lib/i18n/server";
import { PRIVACY } from "@/lib/legal/content";
import { PRIVACY_VERSION } from "@/lib/legal/versions";
import { LegalPage } from "@/components/LegalPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: PRIVACY[await getLang()].title };
}

export default async function PrivacyPage() {
  return <LegalPage doc={PRIVACY[await getLang()]} version={PRIVACY_VERSION} pathname="/privacy" />;
}
