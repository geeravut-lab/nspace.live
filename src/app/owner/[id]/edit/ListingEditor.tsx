"use client";

import Link from "next/link";
import { EXTRAS } from "@/lib/listings/offer-extras";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Crosshair, ImagePlus, Link2, Star, Trash2, ArrowLeft, ArrowRight } from "lucide-react";
import { errorText, type Dict, type Lang } from "@/lib/i18n/dict";
import { facingKind } from "@/lib/listings/facing";
import { FengShuiFields } from "./FengShuiFields";
import { AiTextTools, FsSuggestions, type Suggestion } from "./AiTools";
import { lbl } from "@/lib/listings/labels";
import { PROVINCES, provinceByKey } from "@/lib/geo/provinces";
import {
  AMENITIES, FURNISHED, MAX_IMAGES, OFFER_TYPES, PROPERTY_TYPES, SOURCE_TYPES, TENURES, hasField, type FieldKey, type OfferType,
} from "@/lib/listings/constants";
import { cleanOffersForSave, offersToInputs, toPatch, type Form, type OfferForm, type OffersForm } from "@/lib/listings/form";
import { checkOffer, type LegalConfig } from "@/lib/listings/legal";
import { submitProblems } from "@/lib/listings/schema";
import type { MediaRow } from "@/lib/listings/types";
import type { ListingStatus } from "@/lib/listings/constants";
import {
  addLinkMediaAction, deleteMediaAction, reorderMediaAction, saveListingAction, saveOffersAction, setCoverAction, transitionListingAction,
} from "@/app/actions/listings";
import { MapPickerLazy } from "@/components/listings/MapLazy";

const STEPS = ["step_type", "step_location", "step_details", "step_offers", "step_media", "step_text", "step_review"] as const;
const MEDIA_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listing-media/`;

type Props = {
  t: Dict; lang: Lang; listingId: string; slug: string; status: ListingStatus; actor: "owner" | "staff"; reviewNote: string | null; legalFlags: string[];
  initialForm: Form; initialOffers: OffersForm; initialMedia: MediaRow[]; legal: LegalConfig; shortStayEnabled: boolean; aiEnabled: boolean; sectionFlags: { feng_shui: boolean; ai_chat: boolean; avatar_live: boolean }; suggestions: Suggestion[];
};

/** ย่อรูปในเบราว์เซอร์ก่อนส่ง (ด้านยาวสุด 2000px, JPEG) ให้อยู่ใต้เพดานคำขอ ~4 MB และอัปโหลดเร็วบนเน็ตมือถือ */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.86));
    if (blob) return blob;
  } catch {}
  return file;
}

function NumField({ label, value, onChange, testId }: { label: string; value: string; onChange: (v: string) => void; testId: string }) {
  return (
    <Field label={label}>
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="field mt-1" data-testid={testId} />
    </Field>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block text-sm font-medium">{label}{children}{hint && <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>}</label>
  );
}

export function ListingEditor(p: Props) {
  const { t } = p;
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(p.initialForm);
  const [offers, setOffers] = useState<OffersForm>(p.initialOffers);
  const [media, setMedia] = useState<MediaRow[]>(p.initialMedia);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [error, setError] = useState<string | null>(null);
  const [problemsFromServer, setProblemsFromServer] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(p.status);
  const [flags, setFlags] = useState(p.legalFlags);

  const locked = p.actor === "owner" && status === "pending_review";
  const formRef = useRef(form);
  const offersRef = useRef(offers);
  useEffect(() => {
    formRef.current = form;
    offersRef.current = offers;
  });
  const dirtyForm = useRef(false);
  const dirtyOffers = useRef(false);
  const saving = useRef<Promise<void> | null>(null);
  const timer = useRef<number | null>(null);

  const flush = useCallback(async (): Promise<boolean> => {
    if (saving.current) await saving.current;
    if (!dirtyForm.current && !dirtyOffers.current) return true;
    let ok = true;
    const run = (async () => {
      setSaveState("saving");
      if (dirtyForm.current) {
        dirtyForm.current = false;
        const r = await saveListingAction(p.listingId, toPatch(formRef.current));
        if (!r.ok) { ok = false; dirtyForm.current = true; setError(r.code); }
      }
      if (ok && dirtyOffers.current) {
        dirtyOffers.current = false;
        const inputs = cleanOffersForSave(offersToInputs(offersRef.current));
        const r = await saveOffersAction(p.listingId, inputs);
        if (!r.ok) { ok = false; dirtyOffers.current = true; setError(r.code === "err_offer_invalid" ? "err_offer_invalid" : r.code); }
        else setFlags(r.flags);
      }
      if (ok) setError(null);
      setSaveState(ok ? "saved" : "error");
    })();
    saving.current = run;
    await run;
    saving.current = null;
    return ok;
  }, [p.listingId]);

  const schedule = useCallback(() => {
    setSaveState("dirty");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 1500);
  }, [flush]);

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirtyForm.current || dirtyOffers.current) { e.preventDefault(); } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { dirtyForm.current = true; setForm((f) => ({ ...f, [k]: v })); schedule(); };
  const setFs = (patch: Partial<Pick<Form, "facing_deg" | "facing_source" | "land_shape" | "fs_flags" | "fs_flags_remedied">>) => { dirtyForm.current = true; setForm((f) => ({ ...f, ...patch })); schedule(); };
  const setOffer = (type: OfferType, patch: Partial<OfferForm>) => { dirtyOffers.current = true; setOffers((o) => ({ ...o, [type]: { ...o[type], ...patch } })); schedule(); };

  const goto = async (n: number) => {
    await flush();
    setStep(Math.max(0, Math.min(STEPS.length - 1, n)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ───────── ความพร้อมก่อนส่ง (คำนวณสดจากฟอร์ม) ─────────
  const patch = toPatch(form);
  const activeOffers = offersToInputs(offers);
  const imageCount = media.filter((m) => m.kind === "image").length;
  const problems = submitProblems({
    listing: {
      property_type: form.property_type, title_th: patch.title_th ?? null, title_en: patch.title_en ?? null,
      description_th: patch.description_th ?? null, description_en: patch.description_en ?? null,
      province: patch.province ?? null, lat: form.lat, lng: form.lng,
      usable_area_sqm: Number.isFinite(patch.usable_area_sqm as number) ? (patch.usable_area_sqm ?? null) : null,
      land_area_sqw: Number.isFinite(patch.land_area_sqw as number) ? (patch.land_area_sqw ?? null) : null,
    },
    activeOffers, imageCount, legal: p.legal,
  });

  async function transition(to: ListingStatus) {
    setBusy(true);
    setProblemsFromServer([]);
    const ok = await flush();
    if (!ok) { setBusy(false); return; }
    const r = await transitionListingAction(p.listingId, to);
    setBusy(false);
    if (!r.ok) {
      setError(r.code);
      if (r.problems) setProblemsFromServer(r.problems);
      return;
    }
    setStatus(r.status);
    setError(null);
    if (to === "pending_review" || to === "published") router.push(`/owner?submitted=${p.listingId}`);
    router.refresh();
  }

  // ───────── อัปโหลดรูป ─────────
  async function upload(files: FileList | null, kind: "image" | "floorplan" = "image") {
    if (!files?.length) return;
    setError(null);
    const list = [...files].slice(0, MAX_IMAGES);
    setUploading((n) => n + list.length);
    for (const file of list) {
      try {
        const blob = await shrink(file);
        const fd = new FormData();
        fd.set("file", blob, "photo.jpg");
        fd.set("kind", kind);
        const res = await fetch(`/api/listings/${p.listingId}/media`, { method: "POST", body: fd });
        const body = (await res.json().catch(() => ({}))) as { media?: MediaRow; error?: string };
        if (!res.ok || !body.media) setError(body.error ?? "err_upload_failed");
        else setMedia((m) => [...m, body.media!]);
      } catch {
        setError("err_upload_failed");
      }
      setUploading((n) => n - 1);
    }
  }

  async function reorder(from: number, to: number) {
    const imgs = media.filter((m) => m.kind !== "video" && m.kind !== "tour360");
    const others = media.filter((m) => m.kind === "video" || m.kind === "tour360");
    if (to < 0 || to >= imgs.length) return;
    const next = [...imgs];
    const [mv] = next.splice(from, 1);
    next.splice(to, 0, mv);
    setMedia([...next, ...others]);
    const r = await reorderMediaAction(p.listingId, [...next, ...others].map((m) => m.id));
    if (!r.ok) setError(r.code);
  }
  async function makeCover(id: string) {
    const r = await setCoverAction(p.listingId, id);
    if (!r.ok) return setError(r.code);
    setMedia((m) => {
      const cover = m.find((x) => x.id === id)!;
      return [{ ...cover, is_cover: true }, ...m.filter((x) => x.id !== id).map((x) => ({ ...x, is_cover: false }))];
    });
  }
  async function removeMedia(id: string) {
    const r = await deleteMediaAction(p.listingId, id);
    if (!r.ok) return setError(r.code);
    setMedia((m) => {
      const left = m.filter((x) => x.id !== id);
      if (!left.some((x) => x.is_cover)) { const first = left.find((x) => x.kind === "image"); if (first) first.is_cover = true; }
      return [...left];
    });
  }
  const [linkVideo, setLinkVideo] = useState("");
  const [linkTour, setLinkTour] = useState("");
  async function addLink(kind: "video" | "tour360") {
    const url = kind === "video" ? linkVideo : linkTour;
    const r = await addLinkMediaAction(p.listingId, kind, url);
    if (!r.ok) return setError(r.code);
    setMedia((m) => [...m, { id: r.mediaId, listing_id: p.listingId, kind, storage_path: null, thumb_path: null, url, sort_order: m.length, is_cover: false, caption_th: null, caption_en: null, width: null, height: null }]);
    kind === "video" ? setLinkVideo("") : setLinkTour("");
    setError(null);
  }

  const province = provinceByKey(form.province);
  const type = form.property_type;
  const F = (k: FieldKey) => hasField(type, k);

  // ───────── ชิ้นส่วนช่องกรอก ─────────
  const steps = STEPS.map((k, i) => ({ k, i }));
  const hasProblems = problems.length > 0;

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 pt-4 md:px-8">
      {/* ───── ส่วนหัว + ความคืบหน้า ───── */}
      <div className="sticky top-14 z-20 -mx-4 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur md:top-0 md:-mx-8 md:px-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted" data-testid="wiz-progress">{t.wiz_step} {step + 1} {t.wiz_of} {STEPS.length} · <b className="text-ink">{t[STEPS[step]]}</b></p>
          <span className={`text-xs ${saveState === "error" ? "text-danger" : "text-muted"}`} role="status" data-testid="save-state">
            {saveState === "saving" ? t.wiz_saving : saveState === "dirty" ? t.wiz_unsaved : saveState === "error" ? t.err_save_failed : t.wiz_saved}
          </span>
        </div>
        <ol className="mt-2 flex gap-1" aria-label="steps">
          {steps.map(({ k, i }) => (
            <li key={k} className="flex-1">
              <button type="button" data-nobusy="true" onClick={() => void goto(i)} aria-current={i === step ? "step" : undefined} aria-label={t[k]} data-testid={`step-${i + 1}`}
                className={`h-2 w-full rounded-full transition-colors ${i === step ? "bg-primary" : i < step ? "bg-primary/50" : "bg-line"}`} />
            </li>
          ))}
        </ol>
      </div>

      {p.reviewNote && status === "rejected" && (
        <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm" data-testid="review-note">
          <b>{t.wiz_review_note}:</b> {p.reviewNote}
        </div>
      )}
      {locked && (
        <div role="note" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/60 bg-surface-2 p-4 text-sm">
          <span>{t.wiz_locked}</span>
          <button type="button" disabled={busy} onClick={() => void transition("draft")} className="btn btn-ghost min-h-10 px-4 text-sm" data-testid="withdraw">{t.wiz_withdraw}</button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="editor-error">
          {errorText(error, t)}
          {problemsFromServer.length > 0 && <span className="mt-1 block text-xs">{problemsFromServer.map((c) => (t as Record<string, string>)[c] ?? c).join(" · ")}</span>}
        </p>
      )}

      <fieldset disabled={locked} className="mt-6 min-w-0 space-y-6 disabled:opacity-70">
        {/* ───── 1 ประเภท ───── */}
        {step === 0 && (
          <section className="space-y-6" data-testid="step-type">
            <div>
              <h2 className="font-display text-2xl font-semibold">{t.wiz_type_title}</h2>
              <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
                {PROPERTY_TYPES.map((x) => (
                  <button key={x} type="button" data-nobusy="true" aria-pressed={form.property_type === x} onClick={() => set("property_type", x)}
                    className={`min-h-12 rounded-2xl border px-3 text-left text-sm font-medium ${form.property_type === x ? "border-primary bg-primary-soft text-primary" : "border-line hover:border-gold"}`}>
                    {lbl(t, "type_", x)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h2 className="font-display text-2xl font-semibold">{t.wiz_source_title}</h2>
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {SOURCE_TYPES.map((x) => (
                  <button key={x} type="button" data-nobusy="true" aria-pressed={form.source_type === x} onClick={() => set("source_type", x)}
                    className={`rounded-2xl border p-3 text-left ${form.source_type === x ? "border-primary bg-primary-soft" : "border-line hover:border-gold"}`}>
                    <span className="block font-semibold">{lbl(t, "source_", x)}</span>
                    <span className="block text-xs text-muted">{lbl(t, "source_desc_", x)}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ───── 2 ที่ตั้ง ───── */}
        {step === 1 && (
          <section className="space-y-4" data-testid="step-location">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t.f_province}>
                <select value={form.province} onChange={(e) => set("province", e.target.value)} className="field mt-1" data-testid="f-province">
                  <option value="">{t.wiz_none}</option>
                  {PROVINCES.map((x) => <option key={x.key} value={x.key}>{x.th} · {x.en}</option>)}
                </select>
              </Field>
              <Field label={t.f_district}><input value={form.district} onChange={(e) => set("district", e.target.value)} maxLength={80} className="field mt-1" data-testid="f-district" /></Field>
              <Field label={t.f_subdistrict}><input value={form.subdistrict} onChange={(e) => set("subdistrict", e.target.value)} maxLength={80} className="field mt-1" /></Field>
              <Field label={t.f_project}><input value={form.project_name} onChange={(e) => set("project_name", e.target.value)} maxLength={120} className="field mt-1" /></Field>
            </div>
            <p className="text-sm text-muted">{t.wiz_loc_hint}</p>
            <MapPickerLazy lat={form.lat} lng={form.lng} center={province ?? undefined} label={t.step_location}
              onChange={(la, ln) => { dirtyForm.current = true; setForm((f) => ({ ...f, lat: la, lng: ln })); schedule(); }} />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-soft min-h-10 px-4 text-sm" data-testid="use-my-location"
                onClick={() => navigator.geolocation?.getCurrentPosition((pos) => { dirtyForm.current = true; setForm((f) => ({ ...f, lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) })); schedule(); }, () => setError("err_location_denied"), { enableHighAccuracy: true, timeout: 10000 })}>
                <Crosshair aria-hidden className="size-4" />{t.wiz_use_my_location}
              </button>
              <span className="text-xs text-muted" data-testid="coord-text">{form.lat != null && form.lng != null ? `${form.lat.toFixed(5)}, ${form.lng.toFixed(5)}` : "—"}</span>
              <button type="button" className="text-xs text-muted underline" onClick={() => { dirtyForm.current = true; setForm((f) => ({ ...f, lat: null, lng: null })); schedule(); }}>×</button>
            </div>
            <Field label={t.f_precision}>
              <select value={form.location_precision} onChange={(e) => set("location_precision", e.target.value as "exact" | "approx")} className="field mt-1" data-testid="f-precision">
                <option value="approx">{t.f_precision_approx}</option>
                <option value="exact">{t.f_precision_exact}</option>
              </select>
            </Field>
            <div className="rounded-2xl border border-dashed border-line p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gold-ink">{t.wiz_private_note}</p>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label={t.f_address}><input value={form.address_line} onChange={(e) => set("address_line", e.target.value)} maxLength={200} className="field mt-1" /></Field>
                <Field label={t.f_house_no}><input value={form.house_number} onChange={(e) => set("house_number", e.target.value)} maxLength={40} className="field mt-1" /></Field>
              </div>
            </div>
          </section>
        )}

        {/* ───── 3 รายละเอียด ───── */}
        {step === 2 && (
          <section className="space-y-5" data-testid="step-details">
            <div className="grid gap-4 md:grid-cols-2">
              {F("usable_area_sqm") && <NumField key="usable_area_sqm" label={t.f_area_usable} value={form.usable_area_sqm} onChange={(v) => set("usable_area_sqm", v)} testId="f-usable_area_sqm" />}
              {F("land_area_sqw") && <NumField key="land_area_sqw" label={t.f_area_land} value={form.land_area_sqw} onChange={(v) => set("land_area_sqw", v)} testId="f-land_area_sqw" />}
              {F("bedrooms") && <NumField key="bedrooms" label={t.f_bedrooms} value={form.bedrooms} onChange={(v) => set("bedrooms", v)} testId="f-bedrooms" />}
              {F("bathrooms") && <NumField key="bathrooms" label={t.f_bathrooms} value={form.bathrooms} onChange={(v) => set("bathrooms", v)} testId="f-bathrooms" />}
              {F("floors") && <NumField key="floors" label={t.f_floors} value={form.floors} onChange={(v) => set("floors", v)} testId="f-floors" />}
              {F("floor_number") && <NumField key="floor_number" label={t.f_floor_no} value={form.floor_number} onChange={(v) => set("floor_number", v)} testId="f-floor_number" />}
              {F("parking") && <NumField key="parking" label={t.f_parking} value={form.parking} onChange={(v) => set("parking", v)} testId="f-parking" />}
              {F("year_built") && <NumField key="year_built" label={t.f_year_built} value={form.year_built} onChange={(v) => set("year_built", v)} testId="f-year_built" />}
              {<NumField key="year_renovated" label={t.f_year_renovated} value={form.year_renovated} onChange={(v) => set("year_renovated", v)} testId="f-year_renovated" />}
              {F("facing_deg") && <NumField key="facing_deg" label={`${t[`fck_${facingKind(form.property_type)}_fact` as const]} — ${t.f_facing_deg}`} value={form.facing_deg} onChange={(v) => set("facing_deg", v)} testId="f-facing_deg" />}
              {F("furnished") && (
                <Field label={t.f_furnished}>
                  <select value={form.furnished} onChange={(e) => set("furnished", e.target.value)} className="field mt-1"><option value="">{t.wiz_none}</option>{FURNISHED.map((x) => <option key={x} value={x}>{lbl(t, "furnished_", x)}</option>)}</select>
                </Field>
              )}
              <Field label={t.f_tenure}>
                <select value={form.tenure} onChange={(e) => set("tenure", e.target.value)} className="field mt-1"><option value="">{t.wiz_none}</option>{TENURES.map((x) => <option key={x} value={x}>{lbl(t, "tenure_", x)}</option>)}</select>
              </Field>
              {F("foreign_quota") && (
                <Field label={t.f_foreign_quota}>
                  <select value={form.foreign_quota} onChange={(e) => set("foreign_quota", e.target.value as Form["foreign_quota"])} className="field mt-1"><option value="">{t.wiz_none}</option><option value="yes">✓</option><option value="no">✗</option></select>
                </Field>
              )}
            </div>
            <section className="rounded-2xl border border-line p-4" data-testid="living-fields">
              <h3 className="font-serif text-lg font-semibold">{t.pls_title}</h3>
              <p className="mt-1 text-xs text-muted">{t.pls_desc}</p>
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <Field label={t.f_flood}>
                  <select value={form.flood_risk} onChange={(e) => set("flood_risk", e.target.value)} className="field mt-1" data-testid="f-flood"><option value="">{t.wiz_none}</option>{(["none", "minor", "major", "unknown"] as const).map((x) => <option key={x} value={x}>{t[`flood_${x}` as const]}</option>)}</select>
                </Field>
                <Field label={t.f_noise}>
                  <select value={form.noise_level} onChange={(e) => set("noise_level", e.target.value)} className="field mt-1" data-testid="f-noise"><option value="">{t.wiz_none}</option>{(["quiet", "moderate", "loud"] as const).map((x) => <option key={x} value={x}>{t[`noise_${x}` as const]}</option>)}</select>
                </Field>
                <Field label={t.f_condition}>
                  <select value={form.building_condition} onChange={(e) => set("building_condition", e.target.value)} className="field mt-1" data-testid="f-condition"><option value="">{t.wiz_none}</option>{(["new", "good", "fair", "needs_repair"] as const).map((x) => <option key={x} value={x}>{t[`cond_${x}` as const]}</option>)}</select>
                </Field>
                <NumField label={t.f_fee} value={form.monthly_fee_thb} onChange={(v) => set("monthly_fee_thb", v)} testId="f-fee" />
              </div>
            </section>
            <FengShuiFields t={t} lang={p.lang} kind={facingKind(form.property_type)} showShape={form.property_type === "land" || hasField(form.property_type, "land_area_sqw")}
              value={{ facing_deg: form.facing_deg, facing_source: form.facing_source, land_shape: form.land_shape, fs_flags: form.fs_flags, fs_flags_remedied: form.fs_flags_remedied }}
              onChange={setFs} />
            {p.aiEnabled && <FsSuggestions t={t} lang={p.lang} listingId={p.listingId} suggestions={p.suggestions} hasFloorplan={media.some((m) => m.kind === "floorplan")} />}
            <fieldset className="rounded-2xl border border-line p-4" data-testid="section-toggles">
              <legend className="px-1 text-sm font-semibold">{t.sec12_title}</legend>
              <p className="text-xs text-muted">{t.sec12_desc}</p>
              <ul className="mt-3 space-y-3">
                {([
                  ["show_fengshui", t.sec12_fengshui, t.sec12_fengshui_hint, p.sectionFlags.feng_shui],
                  ["show_compass", t.sec12_compass, t.sec12_compass_hint, p.sectionFlags.feng_shui],
                  ["show_ai_analysis", t.sec12_ai, t.sec12_ai_hint, p.sectionFlags.ai_chat],
                  ["show_avatar", t.sec12_avatar, t.sec12_avatar_hint, p.sectionFlags.avatar_live],
                ] as const).map(([k, label, hint, globalOn]) => (
                  <li key={k}>
                    <label className="flex min-h-11 items-start gap-3 text-sm">
                      <input type="checkbox" checked={form[k]} onChange={(e) => set(k, e.target.checked)} className="mt-0.5 size-5 accent-[var(--color-primary)]" data-testid={`f-${k}`} />
                      <span><span className="font-medium">{label}</span><span className="block text-xs text-muted">{hint}{!globalOn ? ` · ${t.sec12_global_off}` : ""}</span></span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <div>
              <p className="text-sm font-medium">{t.f_amenities}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {AMENITIES.map((a) => {
                  const on = form.amenities.includes(a);
                  return (
                    <button key={a} type="button" data-nobusy="true" aria-pressed={on} onClick={() => set("amenities", on ? form.amenities.filter((x) => x !== a) : [...form.amenities, a])}
                      className={`min-h-10 rounded-full border px-3 text-sm ${on ? "border-primary bg-primary-soft text-primary" : "border-line hover:border-gold"}`}>
                      {on && <Check aria-hidden className="mr-1 inline size-4" />}{lbl(t, "amenity_", a)}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* ───── 4 ข้อเสนอ ───── */}
        {step === 3 && (
          <section className="space-y-4" data-testid="step-offers">
            <p className="text-sm text-muted">{t.wiz_offers_hint}</p>
            {OFFER_TYPES.map((type) => {
              const o = offers[type];
              const input = offersToInputs({ ...offers, [type]: { ...o, enabled: true } } as OffersForm).find((x) => x.offer_type === type)!;
              const chk = o.enabled ? checkOffer(input, p.legal) : { errors: [], flags: [] };
              const shortOff = type === "rent_short" && !p.shortStayEnabled;
              const set2 = (patch: Partial<OfferForm>) => setOffer(type, patch);
              const num = (k: keyof OfferForm, label: string, extra?: string) => (
                <Field label={label}><input inputMode="decimal" value={String(o[k])} onChange={(e) => set2({ [k]: e.target.value } as Partial<OfferForm>)} className="field mt-1" data-testid={`o-${type}-${k}`} />{extra}</Field>
              );
              return (
                <div key={type} className={`rounded-2xl border p-4 ${o.enabled ? "border-primary bg-surface" : "border-line"}`} data-testid={`offer-${type}`}>
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" checked={o.enabled} disabled={shortOff} onChange={(e) => set2({ enabled: e.target.checked })} className="mt-1 size-5 shrink-0 accent-[var(--c-primary)]" data-testid={`offer-toggle-${type}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{lbl(t, "offer_", type)}</span>
                      <span className="block text-xs text-muted">{shortOff ? t.wiz_short_locked : lbl(t, "offer_desc_", type)}</span>
                    </span>
                  </label>
                  {o.enabled && (
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      {type === "rent_short" && <p role="note" className="rounded-xl bg-warning/10 p-3 text-xs md:col-span-2" data-testid="short-warning">{t.wiz_short_warn}</p>}
                      {num("price", `${t.f_price}${type === "rent" || type === "rent_to_own" ? ` / ${t.unit_month}` : ""}`)}
                      {type === "rent_short" && (
                        <Field label={t.f_price_unit}>
                          <select value={o.price_unit} onChange={(e) => set2({ price_unit: e.target.value as "week" | "night" })} className="field mt-1"><option value="week">{t.unit_week}</option><option value="night">{t.unit_night}</option></select>
                        </Field>
                      )}
                      {type === "rent" && <>{num("deposit", t.f_deposit)}{num("advance", t.f_advance)}{num("min_term_months", t.f_min_term_months)}</>}
                      {type === "rent_short" && (
                        <>
                          {num("min_term_days", t.f_min_term_days)}
                          <Field label={t.f_license_kind}>
                            <select value={o.license_kind} onChange={(e) => set2({ license_kind: e.target.value as OfferForm["license_kind"] })} className="field mt-1" data-testid="o-license-kind">
                              <option value="">{t.wiz_none}</option><option value="hotel_license">{t.f_license_hotel}</option><option value="notification">{t.f_license_notify}</option>
                            </select>
                          </Field>
                          <Field label={t.f_license_no}><input value={o.license_no} onChange={(e) => set2({ license_no: e.target.value })} maxLength={40} className="field mt-1" data-testid="o-license-no" /></Field>
                          <p className="text-xs text-muted md:col-span-2" data-testid="license-status">{t.f_license_status}: <b>{lbl(t, "license_", o.license_status)}</b></p>
                        </>
                      )}
                      {type === "leasehold" && num("lease_years", t.f_lease_years)}
                      {type === "rent_to_own" && <>{num("option_price", t.f_option_price)}{num("rent_credit", t.f_rent_credit)}{num("option_months", t.f_option_months)}{num("min_term_months", t.f_min_term_months)}</>}
                      {type === "down_transfer" && <>{num("down_paid", t.f_down_paid)}{num("remaining", t.f_remaining)}</>}
                      {type === "space_hourly" && (
                        <Field label={t.f_price_unit}>
                          <select value={o.unit2} onChange={(e) => set2({ unit2: e.target.value as "hour" | "day" })} className="field mt-1" data-testid="o-space-unit"><option value="hour">{t.unit_hour}</option><option value="day">{t.unit_day}</option></select>
                        </Field>
                      )}
                      {type === "land_lease" && num("lease_years", t.f_lease_years)}
                      {(EXTRAS[type] ?? []).map((x) => x.kind === "bool" ? (
                        <label key={x.key} className="flex items-start gap-2 text-sm md:col-span-2"><input type="checkbox" checked={o.x[x.key] === "1"} onChange={(e) => set2({ x: { ...o.x, [x.key]: e.target.checked ? "1" : "" } })} className="mt-0.5 size-5 shrink-0 accent-[var(--c-primary)]" data-testid={`o-${type}-${x.key}`} />{(t as Record<string, string>)[x.label]}</label>
                      ) : x.kind === "select" ? (
                        <Field key={x.key} label={(t as Record<string, string>)[x.label]}>
                          <select value={o.x[x.key] ?? ""} onChange={(e) => set2({ x: { ...o.x, [x.key]: e.target.value } })} className="field mt-1" data-testid={`o-${type}-${x.key}`}><option value="">{t.wiz_none}</option>{(x.options ?? []).map((v) => <option key={v} value={v}>{(t as Record<string, string>)[`x_opt_${v}`] ?? v}</option>)}</select>
                        </Field>
                      ) : (
                        <Field key={x.key} label={(t as Record<string, string>)[x.label]}><input type={x.kind === "date" ? "date" : undefined} inputMode={x.kind === "date" ? undefined : "decimal"} value={o.x[x.key] ?? ""} onChange={(e) => set2({ x: { ...o.x, [x.key]: e.target.value } })} className="field mt-1" data-testid={`o-${type}-${x.key}`} /></Field>
                      ))}
                      <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" checked={o.negotiable} onChange={(e) => set2({ negotiable: e.target.checked })} className="size-5 accent-[var(--c-primary)]" />{t.f_negotiable}</label>
                      {chk.errors.map((c) => <p key={c} role="alert" className="text-sm text-danger md:col-span-2" data-testid={`o-err-${c}`}>{errorText(c, t)}</p>)}
                      {chk.flags.map((c) => <p key={c} role="note" className="flex gap-2 rounded-xl bg-warning/10 p-3 text-xs md:col-span-2" data-testid={`o-flag-${c}`}><AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />{(t as Record<string, string>)[c]}</p>)}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* ───── 5 รูปและสื่อ ───── */}
        {step === 4 && (
          <section className="space-y-5" data-testid="step-media">
            <p className="text-sm text-muted">{t.wiz_media_hint}</p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3" data-testid="media-grid">
              {media.filter((m) => m.kind === "image" || m.kind === "floorplan").map((m, i, arr) => (
                <figure key={m.id} className="relative overflow-hidden rounded-2xl border border-line bg-surface" data-testid="media-item">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={MEDIA_BASE + (m.thumb_path ?? m.storage_path)} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  {m.is_cover && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-gold-light px-2 py-0.5 text-[11px] font-semibold text-navy"><Star aria-hidden className="size-3" />{t.wiz_cover}</span>}
                  {m.kind === "floorplan" && <span className="absolute right-2 top-2 rounded-full bg-navy/85 px-2 py-0.5 text-[11px] text-on-navy">{t.d_floorplan}</span>}
                  <figcaption className="flex items-center justify-between gap-1 p-2">
                    <span className="flex gap-1">
                      <button type="button" data-nobusy="true" onClick={() => void reorder(i, i - 1)} disabled={i === 0} aria-label={t.wiz_move_left} className="grid size-9 place-items-center rounded-full bg-surface-2 disabled:opacity-30"><ArrowLeft aria-hidden className="size-4" /></button>
                      <button type="button" data-nobusy="true" onClick={() => void reorder(i, i + 1)} disabled={i === arr.length - 1} aria-label={t.wiz_move_right} className="grid size-9 place-items-center rounded-full bg-surface-2 disabled:opacity-30"><ArrowRight aria-hidden className="size-4" /></button>
                    </span>
                    <span className="flex gap-1">
                      {m.kind === "image" && !m.is_cover && <button type="button" onClick={() => void makeCover(m.id)} aria-label={t.wiz_set_cover} title={t.wiz_set_cover} data-testid="set-cover" className="grid size-9 place-items-center rounded-full bg-surface-2"><Star aria-hidden className="size-4" /></button>}
                      <button type="button" onClick={() => void removeMedia(m.id)} aria-label={t.wiz_delete_photo} data-testid="delete-media" className="grid size-9 place-items-center rounded-full bg-danger/10 text-danger"><Trash2 aria-hidden className="size-4" /></button>
                    </span>
                  </figcaption>
                </figure>
              ))}
              <label className="grid aspect-[4/3] cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-gold bg-surface-2 text-center text-sm font-medium text-gold-ink hover:bg-primary-soft">
                <span className="flex flex-col items-center gap-1 px-2">
                  {uploading > 0 ? <span className="ns-spinner size-6" aria-hidden /> : <ImagePlus aria-hidden className="size-7" />}
                  {uploading > 0 ? `${t.wiz_uploading} (${uploading})` : t.wiz_add_photos}
                </span>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" data-testid="photo-input" onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
              </label>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {(["video", "tour360"] as const).map((k) => (
                <div key={k}>
                  <Field label={k === "video" ? t.wiz_video_link : t.wiz_tour_link}>
                    <span className="mt-1 flex gap-2">
                      <input type="url" value={k === "video" ? linkVideo : linkTour} onChange={(e) => (k === "video" ? setLinkVideo : setLinkTour)(e.target.value)} placeholder="https://" className="field" data-testid={`link-${k}`} />
                      <button type="button" onClick={() => void addLink(k)} className="btn btn-soft shrink-0 px-3" data-testid={`add-link-${k}`}><Link2 aria-hidden className="size-4" /><span className="sr-only">{t.wiz_add_link}</span></button>
                    </span>
                  </Field>
                  <ul className="mt-2 space-y-1 text-xs">
                    {media.filter((m) => m.kind === k).map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-2 py-1.5"><span className="truncate">{m.url}</span><button type="button" onClick={() => void removeMedia(m.id)} aria-label={t.wiz_delete_photo} className="shrink-0 text-danger"><Trash2 aria-hidden className="size-4" /></button></li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ───── 6 ข้อความ ───── */}
        {step === 5 && (
          <section className="space-y-4" data-testid="step-text">
            <p className="text-sm text-muted">{t.wiz_text_hint}</p>
            {p.aiEnabled && <AiTextTools t={t} listingId={p.listingId} th={form.description_th} en={form.description_en} onFill={(k, v) => set(k, v)} />}
            <Field label={t.f_title_th}><input value={form.title_th} onChange={(e) => set("title_th", e.target.value)} maxLength={140} className="field mt-1" data-testid="f-title_th" /></Field>
            <Field label={t.f_desc_th}><textarea value={form.description_th} onChange={(e) => set("description_th", e.target.value)} rows={7} maxLength={6000} className="field mt-1 min-h-40" data-testid="f-description_th" /></Field>
            <Field label={t.f_title_en}><input value={form.title_en} onChange={(e) => set("title_en", e.target.value)} maxLength={140} className="field mt-1" data-testid="f-title_en" /></Field>
            <Field label={t.f_desc_en}><textarea value={form.description_en} onChange={(e) => set("description_en", e.target.value)} rows={7} maxLength={6000} className="field mt-1 min-h-40" data-testid="f-description_en" /></Field>
            <Field label={t.f_title_zh}><input value={form.title_zh} onChange={(e) => set("title_zh", e.target.value)} maxLength={140} className="field mt-1" data-testid="f-title_zh" lang="zh-Hans" /></Field>
            <Field label={t.f_desc_zh}><textarea value={form.description_zh} onChange={(e) => set("description_zh", e.target.value)} rows={7} maxLength={6000} className="field mt-1 min-h-40" data-testid="f-description_zh" lang="zh-Hans" /></Field>
          </section>
        )}

        {/* ───── 7 ตรวจและส่ง ───── */}
        {step === 6 && (
          <section className="space-y-5" data-testid="step-review">
            {hasProblems ? (
              <div className="rounded-2xl border border-warning/50 bg-warning/10 p-4" data-testid="problems">
                <p className="font-semibold">{t.wiz_todo}</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{problems.map((c) => <li key={c} data-testid={`problem-${c}`}>{(t as Record<string, string>)[c]}</li>)}</ul>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-2xl border border-success/40 bg-success/10 p-4 font-medium text-success" data-testid="ready"><Check aria-hidden className="size-5" />{t.wiz_ready}</div>
            )}
            {flags.length > 0 && (
              <div className="rounded-2xl border border-line p-4">
                <p className="font-semibold">{t.wiz_flags}</p>
                <ul className="mt-2 space-y-2 text-sm">{flags.map((c) => <li key={c} className="flex gap-2"><AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />{(t as Record<string, string>)[c]}</li>)}</ul>
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <Link href={`/p/${p.slug}`} target="_blank" className="btn btn-ghost" data-testid="preview-link">{t.wiz_preview}</Link>
              {!locked && (
                <button type="button" disabled={busy || hasProblems} onClick={() => void transition(p.actor === "staff" ? "published" : "pending_review")} className="btn btn-primary disabled:opacity-50" data-testid="submit-listing">
                  {busy && <span className="ns-spinner" aria-hidden />}
                  {p.actor === "staff" ? t.wiz_publish : t.wiz_submit}
                </button>
              )}
            </div>
          </section>
        )}
      </fieldset>

      {/* ───── ปุ่มเดินหน้า/ย้อนกลับ ───── */}
      <div className="mt-8 flex items-center justify-between gap-3">
        <button type="button" onClick={() => void goto(step - 1)} disabled={step === 0} className="btn btn-ghost" data-testid="wiz-back"><ChevronLeft aria-hidden className="size-4" />{t.wiz_back}</button>
        <button type="button" onClick={() => void flush()} className="text-sm font-medium text-primary underline" data-testid="wiz-save">{t.wiz_save}</button>
        {step < STEPS.length - 1 && <button type="button" onClick={() => void goto(step + 1)} className="btn btn-primary" data-testid="wiz-next">{t.wiz_next}<ChevronRight aria-hidden className="size-4" /></button>}
      </div>
    </div>
  );
}
