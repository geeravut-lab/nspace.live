import { getT } from "@/lib/i18n/server";
import { BackLink } from "./BackLink";
import type { LegalDoc } from "@/lib/legal/content";

export async function LegalPage({ doc, version, pathname }: { doc: LegalDoc; version: string; pathname: string }) {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <BackLink pathname={pathname} t={t} />
      <article className="card mt-3 p-6 md:p-10">
        <h1 className="gold-rule font-display text-3xl font-semibold md:text-4xl">{doc.title}</h1>
        <p className="mt-3 text-xs text-muted">{t.legalUpdated}: {version} · {t.legalDraft}</p>
        {doc.sections.map((s) => (
          <section key={s.h} className="mt-6">
            <h2 className="font-semibold">{s.h}</h2>
            {s.p.map((p) => (
              <p key={p} className="mt-2 text-muted [font-family:var(--font-sans)] leading-[1.8]">{p}</p>
            ))}
          </section>
        ))}
      </article>
    </div>
  );
}
