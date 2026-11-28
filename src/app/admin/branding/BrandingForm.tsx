"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw, Upload } from "lucide-react";
import { errorText, type Dict } from "@/lib/i18n/dict";
import { resetBrandImageAction, saveBrandNamesAction, uploadBrandImageAction, type ActionResult } from "@/app/actions/admin";

type Names = { nameTh: string; nameEn: string; shortName: string; tagline: string };
type Img = { url: string; custom: boolean };

function Status({ r, t }: { r: ActionResult | null; t: Dict }) {
  if (!r) return null;
  return r.ok ? (
    <p role="status" className="flex items-center gap-1.5 text-sm text-success"><CheckCircle2 aria-hidden className="size-4" />{t.saved}</p>
  ) : (
    <p role="alert" className="text-sm text-danger">{errorText(r.code, t)}</p>
  );
}

export function BrandingForm({ t, names, logo, favicon }: { t: Dict; names: Names; logo: Img; favicon: Img }) {
  const router = useRouter();
  const [namesRes, setNamesRes] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  function saveNames(fd: FormData) {
    start(async () => {
      const r = await saveBrandNamesAction(fd);
      setNamesRes(r);
      if (r.ok) router.refresh();
    });
  }

  const fields: [keyof Names, string][] = [
    ["nameTh", t.brandNameTh],
    ["nameEn", t.brandNameEn],
    ["shortName", t.brandShortName],
    ["tagline", t.brandTagline],
  ];

  return (
    <div className="space-y-6">
      <form onSubmit={(e) => { e.preventDefault(); saveNames(new FormData(e.currentTarget)); }} className="card space-y-4 p-5 md:p-6" data-testid="brand-names-form">
        <div className="grid gap-4 md:grid-cols-2">
          {fields.map(([k, label]) => (
            <label key={k} className="block text-sm font-medium">
              {label}
              <input name={k} defaultValue={names[k]} maxLength={40} required className="field mt-1" data-testid={`brand-${k}`} />
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">{t.brandNameHint}</p>
        <div className="flex flex-wrap items-center gap-4">
          <button disabled={pending} className="btn btn-primary" data-testid="brand-names-save">
            {pending && <span className="ns-spinner" aria-hidden />}
            {t.save}
          </button>
          <Status r={namesRes} t={t} />
        </div>
      </form>

      <div className="grid gap-6 md:grid-cols-2">
        <ImageCard kind="logo" title={t.brandLogo} hint={t.brandLogoHint} img={logo} t={t} accept="image/png,image/jpeg,image/webp" />
        <ImageCard kind="favicon" title={t.brandFavicon} hint={t.brandFaviconHint} img={favicon} t={t} accept="image/png" />
      </div>
    </div>
  );
}

function ImageCard({ kind, title, hint, img, t, accept }: { kind: "logo" | "favicon"; title: string; hint: string; img: Img; t: Dict; accept: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [res, setRes] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  function upload(fd: FormData) {
    fd.set("kind", kind);
    start(async () => {
      const r = await uploadBrandImageAction(fd);
      setRes(r);
      if (r.ok) {
        if (input.current) input.current.value = "";
        router.refresh();
      }
    });
  }

  function reset() {
    start(async () => {
      const r = await resetBrandImageAction(kind);
      setRes(r);
      if (r.ok) router.refresh();
    });
  }

  return (
    <section className="card flex flex-col p-5 md:p-6" data-testid={`brand-${kind}-card`}>
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-xs text-muted">{hint}</p>
      <div className="navy-hero mt-4 grid h-40 place-items-center rounded-2xl p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img.url} alt={t.brandPreview} className={kind === "logo" ? "max-h-32 w-auto object-contain" : "size-24 rounded-[22px]"} data-testid={`brand-${kind}-preview`} />
      </div>
      <p className="mt-2 text-xs text-muted" data-testid={`brand-${kind}-state`}>{img.custom ? t.brandCurrentCustom : t.brandCurrentDefault}</p>
      <form onSubmit={(e) => { e.preventDefault(); upload(new FormData(e.currentTarget)); }} className="mt-4 space-y-3">
        <input ref={input} name="file" type="file" accept={accept} required className="block w-full text-sm file:mr-3 file:min-h-10 file:rounded-full file:border-0 file:bg-primary-soft file:px-4 file:font-semibold file:text-primary" data-testid={`brand-${kind}-file`} />
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={pending} className="btn btn-primary" data-testid={`brand-${kind}-upload`}>
            {pending ? <span className="ns-spinner" aria-hidden /> : <Upload aria-hidden className="size-4" />}
            {t.brandUpload}
          </button>
          {img.custom && (
            <button type="button" disabled={pending} onClick={reset} className="btn btn-ghost" data-testid={`brand-${kind}-reset`}>
              <RotateCcw aria-hidden className="size-4" />
              {t.brandReset}
            </button>
          )}
        </div>
        <Status r={res} t={t} />
      </form>
    </section>
  );
}
