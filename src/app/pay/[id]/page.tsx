import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { getT } from "@/lib/i18n/server";
import { getUser } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadPaymentTarget } from "@/lib/pay/server";
import { promptpayPayload } from "@/lib/pay/promptpay";
import { isUuid } from "@/lib/engage/server";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/BackLink";
import { formatThb } from "@/lib/listings/format";
import { SlipForm } from "./SlipForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.pay_title, robots: { index: false } };
}

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  if (!user) redirect(`/login?next=/pay/${id}`);
  if (!isUuid(id)) notFound();
  const { data: p } = await supabaseAdmin().from("payments").select("id, user_id, kind, amount_thb, status, ref_code, review_note, slip_path").eq("id", id).maybeSingle();
  if (!p || p.user_id !== user.id) notFound();
  const target = await loadPaymentTarget();
  const payload = target.promptpay ? promptpayPayload(target.promptpay, Number(p.amount_thb)) : null;
  const qr = payload ? await QRCode.toDataURL(payload, { margin: 1, width: 280, errorCorrectionLevel: "M" }) : null;
  return (
    <>
      <BackLink pathname="/pay" t={t} />
      <PageHeader title={t.pay_title} desc={t.pay_desc} />
      <section className="card p-5" data-testid="pay-box" data-status={p.status}>
        <p className="text-sm text-muted">{(t as Record<string, string>)[`pay_kind_${p.kind}`] ?? p.kind}</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums" data-testid="pay-amount">{formatThb(Number(p.amount_thb), lang)}</p>
        <p className="mt-1 text-sm">{t.pay_ref}: <span className="font-mono font-semibold" data-testid="pay-ref">{p.ref_code}</span></p>
        <p className="mt-2 inline-block rounded-full bg-surface-2 px-3 py-1 text-xs" data-testid="pay-status">{(t as Record<string, string>)[`pay_st_${p.status}`] ?? p.status}</p>
        {p.status === "rejected" && p.review_note && <p role="alert" className="mt-2 text-sm text-danger">{t.pay_rejected_note}: {p.review_note}</p>}
        {(p.status === "awaiting_payment" || p.status === "rejected") && (
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            <div>
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} width={280} height={280} alt={t.pay_qr_alt} className="rounded-2xl border border-line bg-white p-2" data-testid="pay-qr" />
              ) : <p className="rounded-xl bg-surface-2 p-3 text-sm" data-testid="pay-no-target">{t.pay_no_target}</p>}
              {target.accountName && <p className="mt-2 text-sm">{t.pay_account}: {target.accountName}</p>}
              <p className="mt-2 text-xs text-muted">{t.pay_note_ref}</p>
            </div>
            <SlipForm t={t} paymentId={p.id} />
          </div>
        )}
        {p.status === "awaiting_review" && <p className="mt-4 text-sm" data-testid="pay-wait">{t.pay_wait}</p>}
        {p.status === "approved" && <p className="mt-4 text-sm text-success" data-testid="pay-done">{t.pay_done}</p>}
        <p className="mt-4 text-xs text-muted">{t.pay_disclaimer}</p>
      </section>
    </>
  );
}
