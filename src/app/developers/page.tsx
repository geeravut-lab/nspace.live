import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { FLAGS } from "@/lib/fengshui/data";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.navDevelopers, description: t.dev_desc };
}

const ANALYZE = `curl -X POST https://nspace.live/api/v1/feng-shui/analyze \\
  -H "Authorization: Bearer nsk_live_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX" \\
  -H "Content-Type: application/json" \\
  -d '{
    "property": { "type": "detached_house", "facing_deg": 135, "build_year": 2018,
                  "land_shape": "square", "flags": ["BACK_SUPPORT", "ROAD_CURVE_HUGGING"] },
    "owner": { "birth_date": "1985-07-14", "gender": "female" }
  }'`;
const RESULT = `{
  "request_id": "5f1c…",
  "data": {
    "schema": "feng-shui-result.v1", "provider": "nspace",
    "score": 82, "grade": "A", "confidence": 0.86,
    "aspects": { "direction": 88, "element": 80, "location": 84, "interior": null },
    "strengths": [ … ], "warnings": [ … ], "remedies": [ … ],
    "disclaimer": { "th": "…", "en": "…" }
  }
}`;
const MATCH = `POST /api/v1/feng-shui/match
{ "property": { … },
  "buyer": { "birth_date": "1985-07-14", "gender": "female" },
  "household": [ { "label": "spouse", "birth_date": "1983-02-02", "gender": "male" } ] }`;
const EMBED = `<iframe src="https://nspace.live/embed/feng-shui?t=<WIDGET_TOKEN>&lang=en"
        title="Feng shui" width="100%" height="780" style="border:0" loading="lazy"></iframe>`;

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-xl bg-navy p-4 text-xs leading-relaxed text-on-navy" tabIndex={0}><code>{children}</code></pre>;
}

export default async function DevelopersPage() {
  const { t } = await getT();
  const ids = FLAGS.map((f) => f.id);
  return (
    <>
      <BackLink pathname="/developers" t={t} />
      <PageHeader title={t.navDevelopers} desc={t.dev_desc} />
      <div className="space-y-6" data-testid="dev-docs">
        <section className="card p-5"><h2 className="font-semibold">{t.dev_auth}</h2><p className="mt-1 text-sm text-muted">{t.dev_auth_desc}</p><Code>{`Authorization: Bearer nsk_live_<32 characters>`}</Code></section>
        <section className="card p-5"><h2 className="font-semibold">POST /api/v1/feng-shui/analyze</h2><p className="mt-1 text-sm text-muted">{t.dev_analyze}</p><Code>{ANALYZE}</Code><Code>{RESULT}</Code></section>
        <section className="card p-5"><h2 className="font-semibold">POST /api/v1/feng-shui/match</h2><p className="mt-1 text-sm text-muted">{t.dev_match}</p><Code>{MATCH}</Code></section>
        <section className="card p-5"><h2 className="font-semibold">GET /api/v1/usage · GET /api/v1/health</h2><p className="mt-1 text-sm text-muted">{t.dev_usage}</p></section>
        <section className="card p-5"><h2 className="font-semibold">{t.dev_errors}</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm"><li>401 unauthorized · 403 partner_suspended</li><li>400 invalid_json · 413 payload_too_large · 415 unsupported_media_type</li><li>422 validation_failed / unknown_flags — {t.dev_not_billed}</li><li>429 rate_limited (Retry-After) · quota_exceeded</li></ul>
          <p className="mt-2 text-sm text-muted">{t.dev_headers}</p></section>
        <section className="card p-5"><h2 className="font-semibold">{t.dev_embed}</h2><p className="mt-1 text-sm text-muted">{t.dev_embed_desc}</p><Code>{EMBED}</Code></section>
        <section className="card p-5"><h2 className="font-semibold">{t.dev_privacy}</h2><p className="mt-1 text-sm text-muted">{t.dev_privacy_desc}</p></section>
        <section className="card p-5"><h2 className="font-semibold">{t.dev_flags} ({ids.length})</h2><p className="mt-2 break-words font-mono text-[11px] leading-relaxed text-muted">{ids.join(" · ")}</p></section>
        <p className="text-xs text-muted">{t.disclaimerFengShui}</p>
      </div>
    </>
  );
}
