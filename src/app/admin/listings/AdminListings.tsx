"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import type { CardData } from "@/lib/listings/types";
import { lbl, units } from "@/lib/listings/labels";
import { pickDisplayOffer, priceLabel } from "@/lib/listings/format";
import { provinceName } from "@/lib/geo/provinces";
import { rescreenListingAction } from "@/app/actions/ai";
import { deleteListingAction, purgeListingAction, restoreListingAction, transitionListingAction, verifyLicenseAction } from "@/app/actions/listings";

export type AdminRow = { id: string; card: CardData; owner: string; deletedAt: string | null; submittedAt: string | null; license: { status: string; kind: string | null; no: string | null } | null; screening: { text: { risk: string; findings: { code: string; note: string }[] } | null; vision: { risk: string; findings: { code: string; note: string }[] } | null; code: { code: string; note: string }[]; at: string } | null };

export function AdminListings({ t, lang, rows }: { t: Dict; lang: "th" | "en"; rows: AdminRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const run = (id: string, fn: () => Promise<{ ok: boolean; code?: string }>) => {
    setBusy(id);
    start(async () => {
      const r = await fn();
      setBusy(null);
      setError(r.ok ? null : (r.code ?? "err_unknown"));
      if (r.ok) { setRejecting(null); setReason(""); router.refresh(); }
    });
  };
  if (!rows.length) return <p className="card p-8 text-center text-muted" data-testid="adm-empty">{t.adm_none}</p>;
  const b = "btn btn-ghost min-h-9 px-3 text-xs";
  return (
    <div>
      {error && <p role="alert" className="mb-3 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="adm-error">{errorText(error, t)}</p>}
      <ul className="space-y-3" data-testid="adm-list">
        {rows.map((r) => {
          const c = r.card;
          const offer = pickDisplayOffer(c.offers);
          const off = pending && busy === r.id;
          return (
            <li key={r.id} className="card p-4" data-testid="adm-item" data-slug={c.slug} data-status={c.status}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-primary-soft px-2.5 py-0.5 font-semibold text-primary">{lbl(t, "status_", c.status)}</span><span className="text-muted">{lbl(t, "type_", c.property_type)} · {lbl(t, "source_", c.source_type)}</span></p>
                  <p className="mt-1 truncate font-semibold">{c.title || t.own_unsaved_title}</p>
                  <p className="text-sm text-muted">{[c.district, provinceName(c.province, lang)].filter(Boolean).join(", ")}{offer ? ` · ${priceLabel(offer, lang, units(t))}` : ""}</p>
                  <p className="text-xs text-muted">{t.adm_owner}: {r.owner}{r.submittedAt ? ` · ${t.adm_submitted} ${new Date(r.submittedAt).toLocaleString(lang === "th" ? "th-TH" : "en-GB")}` : ""} · {c.imageCount} {t.d_photos}</p>
                  {(c.legal_flags?.length ?? 0) > 0 && <p className="mt-1 text-xs text-warning">⚠ {c.legal_flags!.map((f) => (t as Record<string, string>)[f]?.slice(0, 60)).join(" · ")}</p>}
                  {c.status === "pending_review" && (
                    <div className="mt-2 rounded-xl border border-line p-2 text-xs" data-testid="adm-screening">
                      <b>{t.scr_title}</b> <span className="text-muted">({t.scr_note})</span>
                      {r.screening ? (
                        <ul className="mt-1 space-y-0.5">
                          {[["scr_code", r.screening.code.length ? (r.screening.code.length > 2 ? "high" : "medium") : "low", r.screening.code], ["scr_text", r.screening.text?.risk ?? null, r.screening.text?.findings ?? []], ["scr_vision", r.screening.vision?.risk ?? null, r.screening.vision?.findings ?? []]].map(([k, risk, f]) => (
                            <li key={String(k)}>{(t as Record<string, string>)[k as string]}: {risk ? <b data-testid={`scr-${String(k)}`}>{(t as Record<string, string>)[`scr_risk_${risk}`]}</b> : "—"}{(f as { code: string }[]).length ? ` · ${(f as { code: string }[]).map((x) => x.code).join(", ")}` : ""}</li>
                          ))}
                        </ul>
                      ) : <p className="mt-1 text-muted">{t.scr_none}</p>}
                      <button type="button" disabled={off} className="mt-1 font-semibold text-primary underline" data-testid="adm-rescreen" onClick={() => run(r.id, () => rescreenListingAction(r.id))}>{t.scr_rescreen}</button>
                    </div>
                  )}
                  {r.license && (
                    <p className="mt-2 rounded-xl bg-surface-2 p-2 text-xs" data-testid="adm-license">
                      <b>{t.adm_license_check}:</b> {r.license.kind === "hotel_license" ? t.f_license_hotel : t.f_license_notify} · <span data-testid="adm-license-no">{r.license.no}</span> · {lbl(t, "license_", r.license.status)}
                      {r.license.status !== "verified" && <button type="button" disabled={off} className="ml-2 font-semibold text-primary underline" data-testid="license-ok" onClick={() => run(r.id, () => verifyLicenseAction(r.id, true))}>{t.adm_license_ok}</button>}
                      {r.license.status === "pending" && <button type="button" disabled={off} className="ml-2 text-danger underline" onClick={() => run(r.id, () => verifyLicenseAction(r.id, false))}>{t.adm_license_bad}</button>}
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/owner/${r.id}/edit`} className={b} data-testid="adm-edit">{t.adm_open_editor}</Link>
                <Link href={`/p/${c.slug}`} className={b}>{t.own_view}</Link>
                {!r.deletedAt && c.status === "pending_review" && (
                  <>
                    <button type="button" disabled={off} className={`${b} !bg-primary !text-on-primary`} data-testid="adm-approve" onClick={() => run(r.id, () => transitionListingAction(r.id, "published"))}>{t.adm_approve}</button>
                    <button type="button" disabled={off} className={b} data-testid="adm-reject" onClick={() => setRejecting(rejecting === r.id ? null : r.id)}>{t.adm_reject}</button>
                  </>
                )}
                {!r.deletedAt && ["published", "reserved", "sold", "rented", "expired"].includes(c.status) && <button type="button" disabled={off} className={b} data-testid="adm-unpublish" onClick={() => run(r.id, () => transitionListingAction(r.id, "archived"))}>{t.adm_unpublish}</button>}
                {!r.deletedAt && ["archived", "expired", "draft"].includes(c.status) && <button type="button" disabled={off} className={b} onClick={() => run(r.id, () => transitionListingAction(r.id, "published"))}>{t.adm_approve}</button>}
                {r.deletedAt ? (
                  <>
                    <button type="button" disabled={off} className={b} data-testid="adm-restore" onClick={() => run(r.id, () => restoreListingAction(r.id))}>{t.own_restore}</button>
                    <button type="button" disabled={off} className={`${b} text-danger`} data-testid="adm-purge" onClick={() => { if (confirm(t.adm_confirm_purge)) run(r.id, () => purgeListingAction(r.id)); }}>{t.adm_purge}</button>
                  </>
                ) : (
                  <button type="button" disabled={off} className={`${b} text-danger`} data-testid="adm-delete" onClick={() => run(r.id, () => deleteListingAction(r.id))}>{t.own_delete}</button>
                )}
                {off && <span className="ns-spinner self-center text-primary" aria-hidden />}
              </div>
              {rejecting === r.id && (
                <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); run(r.id, () => transitionListingAction(r.id, "rejected", reason)); }}>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t.adm_reject_reason} aria-label={t.adm_reject_reason} className="field" data-testid="adm-reason" maxLength={500} />
                  <button className="btn btn-primary shrink-0" data-testid="adm-reject-confirm">{t.adm_reject}</button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
