import type { Metadata } from "next";
import { getLang } from "@/lib/i18n/server";
import { TERMS } from "@/lib/legal/content";
import { TERMS_VERSION } from "@/lib/legal/versions";
import { LegalPage } from "@/components/LegalPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: TERMS[await getLang()].title };
}

export default async function TermsPage() {
  return <LegalPage doc={TERMS[await getLang()]} version={TERMS_VERSION} pathname="/terms" />;
}
