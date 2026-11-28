"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { PROPERTY_TYPES, SOURCE_TYPES, type PropertyType, type SourceType } from "@/lib/listings/constants";
import { lbl } from "@/lib/listings/labels";
import { createListingDraftAction } from "@/app/actions/listings";

export function NewListingForm({ t }: { t: Dict }) {
  const router = useRouter();
  const [type, setType] = useState<PropertyType>("condo");
  const [source, setSource] = useState<SourceType>("resale");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function create() {
    start(async () => {
      const r = await createListingDraftAction({ propertyType: type, sourceType: source });
      if (!r.ok) return setError(r.code);
      router.push(`/owner/${r.id}/edit`);
    });
  }

  return (
    <div className="card mt-4 space-y-6 p-5 md:p-8" data-testid="new-listing-form">
      <div>
        <h1 className="gold-rule font-display text-3xl font-semibold">{t.wiz_type_title}</h1>
        <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-3">
          {PROPERTY_TYPES.map((x) => (
            <button key={x} type="button" data-nobusy="true" aria-pressed={type === x} data-testid={`new-type-${x}`} onClick={() => setType(x)}
              className={`min-h-12 rounded-2xl border px-3 text-left text-sm font-medium ${type === x ? "border-primary bg-primary-soft text-primary" : "border-line hover:border-gold"}`}>
              {lbl(t, "type_", x)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h2 className="font-display text-2xl font-semibold">{t.wiz_source_title}</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {SOURCE_TYPES.map((x) => (
            <button key={x} type="button" data-nobusy="true" aria-pressed={source === x} data-testid={`new-source-${x}`} onClick={() => setSource(x)}
              className={`rounded-2xl border p-3 text-left ${source === x ? "border-primary bg-primary-soft" : "border-line hover:border-gold"}`}>
              <span className="block font-semibold">{lbl(t, "source_", x)}</span>
              <span className="block text-xs text-muted">{lbl(t, "source_desc_", x)}</span>
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="new-error">{errorText(error, t)}</p>}
      <button type="button" disabled={pending} onClick={create} className="btn btn-primary w-full md:w-auto" data-testid="create-listing">
        {pending && <span className="ns-spinner" aria-hidden />}
        {t.wiz_start}
      </button>
    </div>
  );
}
