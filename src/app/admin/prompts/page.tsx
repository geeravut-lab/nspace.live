import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { EDITABLE_TASKS, TASK_ROUTES } from "@/lib/ai/registry";
import { TASK_KINDS } from "@/lib/ai/types";
import { loadBrand } from "@/lib/brand/server";
import { SYSTEMS } from "@/lib/ai/prompts";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { PromptsForm } from "./PromptsForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.adm_prompts_title };
}

export default async function PromptsPage() {
  const { t, lang } = await getT();
  const brand = await loadBrand();
  const { data } = await supabaseAdmin().from("ai_prompt_versions").select("task, body, created_at, id").order("id", { ascending: false }).limit(300);
  const items = TASK_KINDS.map((k) => {
    const hist = (data ?? []).filter((r) => r.task === k);
    return {
      key: k, label: TASK_ROUTES[k].label, editable: EDITABLE_TASKS.includes(k),
      system: SYSTEMS[k](lang, brand.shortName), // builder ตัวเดียวกับที่ฟีเจอร์ใช้จริง
      current: (hist[0]?.body as string | undefined) ?? "",
      history: hist.slice(0, 5).map((h) => ({ body: h.body as string, at: new Date(h.created_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB") })),
    };
  });
  return (
    <>
      <BackLink pathname="/admin/prompts" t={t} />
      <PageHeader title={t.adm_prompts_title} desc={t.adm_prompts_desc} />
      <PromptsForm t={t} items={items} />
    </>
  );
}
