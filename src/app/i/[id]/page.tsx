import { getSettings } from "@/lib/settings";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { adjustmentAmount, adjustmentLabel, depositFor, jobTotals, vehicleLabel } from "@/lib/jobs";
import { Logo } from "@/components/Logo";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice", robots: { index: false } };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await db.job.findUnique({
    where: { id },
    include: { customer: true, lineItems: { include: { vehicle: true, service: { select: { description: true } } }, orderBy: { sort: "asc" } }, payments: true, adjustments: true },
  });
  if (!job) notFound();
  const st = await getSettings();
  const t = jobTotals(job);
  const isQuote = job.status === "QUOTE";
  const deposit = isQuote ? depositFor(t.total, st) : 0;
  const payLink = job.payments.find((p) => p.status === "pending" && p.invoiceUrl)?.invoiceUrl;

  return (
    <div className="min-h-dvh bg-canvas py-8 print:bg-white print:py-0">
      <div className="card mx-auto max-w-2xl p-8 print:shadow-none print:ring-0">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3"><img src="/api/media/logo" alt="" className="h-14 w-14 rounded-full object-cover" /><Logo className="h-7" /></div>
            <div className="mt-1 text-sm text-slate-500">{[st.phone, st.email, st.website].filter(Boolean).join(" · ")}</div>
            {st.address && !st.pdfHideAddress && <div className="text-sm text-slate-500">{st.address}</div>}
          </div>
          <div className="text-right">
            <div className="font-display text-xl font-bold uppercase text-navy">{isQuote ? "Quote" : "Invoice"}</div>
            <div className="text-sm text-slate-500">#{job.number}</div>
            <div className="text-sm text-slate-500">{fmtDate(job.completedAt ?? job.scheduledAt ?? job.createdAt, "MMM d, yyyy")}</div>
          </div>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 text-sm">
          {!st.pdfHideCustomer && <div>
            <div className="label">Bill to</div>
            <div className="font-semibold">{job.customer.name}</div>
            <div className="text-slate-500">{job.customer.phone}</div>
            <div className="text-slate-500">{job.customer.email}</div>
          </div>}
          <div>
            <div className="label">Service</div>
            <div className="text-slate-600">{job.address}</div>
            {job.scheduledAt && <div className="text-slate-500">{fmtDate(job.scheduledAt, "EEE, MMM d")} · {fmtTime(job.scheduledAt)}</div>}
          </div>
        </div>
        <table className="mt-8 w-full text-sm">
          <thead className="border-b-2 border-navy text-left text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="py-2">Description</th>{!st.pdfHideQty && !st.pdfHidePricing && <><th className="w-12 text-center">Qty</th><th className="w-24 text-right">Price</th></>}{!st.pdfHidePricing && <th className="w-24 text-right">Amount</th>}</tr>
          </thead>
          <tbody>
            {job.lineItems.map((li) => (
              <tr key={li.id} className="border-b border-slate-100">
                <td className="py-2"><div className="font-medium">{li.name}</div>{li.vehicle && <div className="text-xs text-slate-500">{vehicleLabel(li.vehicle)}</div>}{!st.pdfHideDescription && li.service?.description && <div className="mt-1 whitespace-pre-line text-xs text-slate-500">{li.service.description}</div>}</td>
                {!st.pdfHideQty && !st.pdfHidePricing && <><td className="text-center align-top pt-2">{li.qty}</td><td className="text-right align-top pt-2">{money(li.unitPrice)}</td></>}
                {!st.pdfHidePricing && <td className="text-right align-top pt-2">{money(li.qty * li.unitPrice)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto mt-4 w-64 space-y-1 text-sm">
          <R l="Subtotal" v={money(t.subtotal)} />
          {job.adjustments.map((a) => { const amt = adjustmentAmount(a, t.subtotal); return <R key={a.id} l={adjustmentLabel(a)} v={`${amt < 0 ? "−" : "+"}${money(Math.abs(amt))}`} />; })}
          {job.discount > 0 && <R l="Discount" v={`−${money(job.discount)}`} />}
          {t.tax > 0 && <R l="Tax" v={money(t.tax)} />}
          <R l="Total" v={money(t.total)} b />
          {!isQuote && <R l="Paid" v={money(t.paid)} />}
          {!isQuote && <R l="Balance due" v={money(t.due)} b />}
          {deposit > 0 && <R l="Deposit to book" v={money(deposit)} b />}
        </div>
        {payLink && t.due > 0 && (
          <div className="mt-6 text-center print:hidden">
            <a href={payLink} className="btn-primary px-8 py-3 text-base">Pay {money(t.due)} now</a>
            <p className="mt-2 text-xs text-slate-400">Secure checkout by Square: card, Apple Pay, Google Pay, Afterpay or Cash App Pay.</p>
          </div>
        )}
        {(isQuote ? st.quoteComment : st.paymentComment) && <p className="mt-6 whitespace-pre-line rounded bg-slate-50 p-3 text-sm text-slate-600">{isQuote ? st.quoteComment : st.paymentComment}</p>}
        {st.pdfMemo && <p className="mt-4 whitespace-pre-line text-sm text-slate-600"><b>Memo:</b> {st.pdfMemo}</p>}
        {st.invoiceTerms && <p className="mt-8 whitespace-pre-line border-t border-slate-100 pt-4 text-sm text-slate-500">{st.invoiceTerms}</p>}
        {(st.termsUrl || st.privacyUrl || st.reviewUrl) && (
          <p className="mt-4 flex flex-wrap justify-center gap-4 text-xs print:hidden">
            {st.termsUrl && <a href={st.termsUrl} target="_blank" className="text-brand underline">Terms &amp; Conditions</a>}
            {st.privacyUrl && <a href={st.privacyUrl} target="_blank" className="text-brand underline">Privacy Policy</a>}
            {st.reviewUrl && !isQuote && <a href={st.reviewUrl} target="_blank" className="text-brand underline">Leave us a review</a>}
          </p>
        )}
        <p className="mt-6 text-center text-sm text-slate-500">Thank you for choosing {st.businessName}!{st.tagline && <> <span className="text-gold-600">{st.tagline}</span></>}</p>
        <div className="mt-6 text-center print:hidden"><PrintButton /></div>
      </div>
    </div>
  );
}

function R({ l, v, b }: { l: string; v: string; b?: boolean }) {
  return <div className={`flex justify-between ${b ? "border-t border-slate-200 pt-1 font-bold text-navy" : ""}`}><span>{l}</span><span>{v}</span></div>;
}
