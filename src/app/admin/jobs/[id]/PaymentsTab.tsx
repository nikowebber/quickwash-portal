import Link from "next/link";
import type { Customer, Job, Payment } from "@prisma/client";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { smsHref } from "@/lib/links";
import { fill } from "@/lib/messages";
import { db } from "@/lib/db";
import { getConnection, listCards, recentSquarePayments, squareConfig, type SqCard } from "@/lib/square";
import { cancelSquareInvoice, chargeCardOnFile, linkSquareSale, refreshSquare, refundSquare, sendSquareInvoice } from "@/lib/squareActions";
import { AmountPicker } from "@/components/AmountPicker";
import { SquareAppButton } from "@/components/SquareAppButton";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Icon } from "@/components/Icon";
import { SquareCardForm } from "@/components/SquareCardForm";
import { addPayment, removePayment } from "../../actions";

type Totals = { total: number; paid: number; due: number };
type Props = {
  job: Job & { customer: Customer; payments: Payment[] };
  t: Totals;
  add?: string;
  filter?: string;
  err?: string;
  ok?: string;
  invoiceTemplate: string;
  methods?: string;
  ctx: { businessName: string; customerName: string };
};

const STATUS: Record<string, { label: string; chip: string; bar: string }> = {
  paid: { label: "Paid", chip: "bg-ok text-white", bar: "border-ok" },
  pending: { label: "Pending", chip: "bg-warn text-ink", bar: "border-warn" },
  past_due: { label: "Past due", chip: "bg-rose-500 text-white", bar: "border-rose-500" },
  failed: { label: "Failed", chip: "bg-rose-100 text-rose-700", bar: "border-rose-300" },
  refunded: { label: "Refunded", chip: "bg-slate-400 text-white", bar: "border-slate-400" },
  partial_refund: { label: "Partial refund", chip: "bg-slate-200 text-slate-700", bar: "border-slate-400" },
  canceled: { label: "Canceled", chip: "bg-slate-100 text-slate-500", bar: "border-slate-200" },
};
const FILTERS = [["all", "All"], ["pending", "Pending"], ["paid", "Paid"], ["past_due", "Past due"], ["failed", "Failed"], ["refunded", "Refunded"]] as const;
type SqSale = Awaited<ReturnType<typeof recentSquarePayments>>[number];
const saleLabel = (p: SqSale) => {
  const c = p.card_details?.card;
  if (c?.last_4) return `${(c.card_brand ?? "Card").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase())} ${c.last_4}`;
  return p.source_type === "CASH" ? "Cash" : (p.source_type ?? "Square").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
};

export const METHOD: Record<string, string> = { urable: "Paid in Urable", square_app: "Square app", square_sale: "Square sale", square_card: "Card (Square)", square_invoice: "Square invoice", cash: "Cash", check: "Check", card: "Card", square: "Square", venmo: "Venmo", zelle: "Zelle", other: "Other" };

const viewStatus = (p: Payment) => (p.status === "pending" && p.dueAt && p.dueAt < new Date() ? "past_due" : p.status);

export async function PaymentsTab({ job, t, add, filter = "all", err, ok, invoiceTemplate, methods = "", ctx }: Props) {
  const custom = methods.split("\n").map((m) => m.trim()).filter(Boolean);
  const cfg = squareConfig();
  const conn = cfg.configured ? await getConnection() : null;
  const square = Boolean(conn?.locationId);
  let cards: SqCard[] = [];
  if (square && job.customer.squareCustomerId) cards = await listCards(job.customer.squareCustomerId).catch(() => []);
  const mode = add ?? "";
  const base = `/admin/jobs/${job.id}?tab=payments`;
  const shown = job.payments.filter((p) => filter === "all" || viewStatus(p) === filter || (filter === "refunded" && p.status === "partial_refund"));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  // Urable's "+ Add payment" method list.
  const manualMethods: [string, string][] = [["cash", "Cash"], ["check", "Check"], ...custom.map((m): [string, string] => [METHOD[m.toLowerCase()] ? m.toLowerCase() : m, m]), ["other", "Other"]];
  const manualPick = manualMethods.find(([v]) => mode === `m:${v}`);
  const manual = manualPick ? { value: manualPick[0], label: manualPick[1] } : null;
  const methodTiles: [string, string, string, string?][] = [
    ...manualMethods.map(([v, label]): [string, string, string] => [`m:${v}`, label, v === "check" ? "check" : "money"]),
    ...(square ? [
      ["square", "Pay with Square", "card", "Square app reader, type in a card, or card on file"],
      ["link", "Link Square sale to job", "link", "Attach a sale you already took in Square"],
      ["invoice", "Send payable invoice", "send", "Square texts or emails a pay link"],
    ] as [string, string, string, string][] : []),
  ];

  let sales: SqSale[] = [];
  let saleError: string | null = null;
  if (mode === "link" && square) {
    try {
      const all = await recentSquarePayments(30);
      const linked = new Set((await db.payment.findMany({ where: { squarePaymentId: { in: all.map((p) => p.id) } }, select: { squarePaymentId: true } })).map((r) => r.squarePaymentId));
      sales = all.filter((p) => !linked.has(p.id));
    } catch (e) { saleError = e instanceof Error ? e.message : "Couldn't load Square sales."; }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {err && <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{err}</div>}
      {ok && <div className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{ok}</div>}

      <section className="card">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="h-card">Payments</h2>
          <div className="text-right text-sm"><span className="text-slate-500">Due </span><span className={`font-semibold ${t.due ? "text-rose-600" : "text-ok"}`}>{money(t.due)}</span><span className="text-slate-400"> of {money(t.total)}</span></div>
        </div>
        {job.payments.length > 0 && (
          <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-3 py-2">
            {FILTERS.map(([k, label]) => (
              <Link key={k} href={k === "all" ? base : `${base}&pf=${k}`} scroll={false} className={`chip shrink-0 ${filter === k ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>{label}</Link>
            ))}
          </div>
        )}
        {shown.map((p) => {
          const vs = viewStatus(p);
          const st = STATUS[vs] ?? STATUS.paid;
          const remaining = p.amount - p.refunded;
          const isSquare = Boolean(p.squarePaymentId || p.squareInvoiceId);
          return (
            <details key={p.id} className="group border-b border-slate-100 last:border-0">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <div className="w-14 shrink-0 text-xs text-slate-500">{fmtDate(p.paidAt, "M/d/yy")}<br />{fmtTime(p.paidAt)}</div>
                <div className={`min-w-0 flex-1 border-l-4 pl-3 ${st.bar}`}>
                  <div className="truncate font-medium">{p.title || `Payment - Job ${job.number}`}</div>
                  <div className="truncate text-sm text-slate-500">{METHOD[p.method] ?? p.method}{p.cardLabel ? ` · ${p.cardLabel}` : ""}{p.note ? ` · ${p.note}` : ""}</div>
                  <div className="text-sm font-semibold text-ink">{money(p.amount)}{p.tip > 0 && <span className="font-normal text-slate-500"> + {money(p.tip)} tip</span>}{p.refunded > 0 && <span className="font-normal text-slate-500"> · {money(p.refunded)} refunded</span>}</div>
                  {p.status === "pending" && p.dueAt && <div className="text-xs text-slate-400">Due {fmtDate(p.dueAt, "MMM d")}</div>}
                </div>
                <span className={`chip shrink-0 ${st.chip}`}>{st.label}</span>
                <Icon name="chevron" className="h-4 w-4 shrink-0 text-slate-300 transition group-open:rotate-90" />
              </summary>
              <div className="space-y-3 bg-slate-50 px-4 py-3 text-sm">
                {p.invoiceUrl && p.status === "pending" && (
                  <div className="flex flex-wrap gap-2">
                    <a href={p.invoiceUrl} target="_blank" className="btn-ghost"><Icon name="link" className="h-4 w-4" /> Open pay page</a>
                    {job.customer.phone && <a href={smsHref(job.customer.phone, fill(invoiceTemplate, { ...ctx, total: money(p.amount), link: p.invoiceUrl }))} className="btn-ghost"><Icon name="chat" className="h-4 w-4" /> Text pay link</a>}
                    <form action={cancelSquareInvoice}><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Cancel this Square invoice? The customer's pay link will stop working." className="btn-ghost text-rose-600">Cancel invoice</ConfirmButton></form>
                  </div>
                )}
                {p.squarePaymentId && remaining > 0 && ["paid", "partial_refund"].includes(p.status) && (
                  <form action={refundSquare} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <label className="label">Refund amount<input name="amount" inputMode="decimal" defaultValue={(remaining / 100).toFixed(2)} className="input mt-1 w-28" /></label>
                    <label className="label flex-1">Reason<input name="reason" className="input mt-1 normal-case" /></label>
                    <ConfirmButton message="Refund this amount to the customer's card through Square?" className="btn-ghost text-rose-600">Refund</ConfirmButton>
                  </form>
                )}
                <div className="flex flex-wrap gap-2">
                  {isSquare && <form action={refreshSquare}><input type="hidden" name="id" value={p.id} /><button className="btn-ghost">Refresh status</button></form>}
                  {(!isSquare || ["failed", "canceled"].includes(p.status)) && (
                    <form action={removePayment}><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Remove this payment record?" className="btn-ghost text-rose-600"><Icon name="trash" className="h-4 w-4" /> Remove</ConfirmButton></form>
                  )}
                </div>
              </div>
            </details>
          );
        })}
        {!shown.length && <p className="px-4 py-8 text-center text-sm text-slate-400">{job.payments.length ? "Nothing here." : "No payments yet."}</p>}
      </section>

      <section className="card" id="add-payment">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3"><Icon name="plus" className="h-4 w-4 text-brand" /><h2 className="h-card">Add payment</h2></div>
        <div className="p-4">
          <div className="label mb-2">Payment method</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {methodTiles.map(([k, label, icon, sub]) => (
              <Link key={k} href={`${base}&add=${encodeURIComponent(k)}#add-payment`} scroll={false}
                className={`flex items-center gap-3 rounded-md border px-3 py-2.5 text-sm ${mode === k || (k === "square" && mode.startsWith("square")) ? "border-brand bg-brand/10 font-semibold" : "border-slate-200 hover:bg-slate-50"}`}>
                <Icon name={icon} className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="min-w-0 flex-1"><span className="block">{label}</span>{sub && <span className="block text-xs font-normal text-slate-500">{sub}</span>}</span>
                <Icon name="chevron" className="h-4 w-4 shrink-0 text-slate-300" />
              </Link>
            ))}
          </div>
          {!square && (
            <p className="mt-3 rounded-md bg-brand/10 px-3 py-2 text-sm text-ink">
              <Link href="/admin/integrations" className="font-semibold text-brand underline">Connect Square</Link> to pay with Square, link Square sales and send payable invoices.
            </p>
          )}

          {mode && <div className="mt-4 border-t border-slate-100 pt-4">
          {manual && (
            <form action={addPayment} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="jobId" value={job.id} />
              <input type="hidden" name="method" value={manual.value} />
              <h3 className="font-semibold sm:col-span-2">{manual.label}</h3>
              <AmountPicker due={t.due} />
              <label className="label">Title<input name="title" placeholder="Payment" className="input mt-1 normal-case" /></label>
              <label className="label">Tip<input name="tip" inputMode="decimal" placeholder="0.00" className="input mt-1" /></label>
              <label className="label sm:col-span-2">Comment<textarea name="note" rows={2} className="input mt-1 normal-case" /></label>
              <button className="btn-primary sm:col-span-2">Add {manual.label.toLowerCase()} payment</button>
            </form>
          )}

          {mode.startsWith("square") && square && (
            <div className="space-y-4">
              <div className="flex gap-1 overflow-x-auto">
                {([["square-app", "Square app (tap, insert, swipe)"], ["square-form", "Type in a card"], ["square-onfile", `Card on file${cards.length ? ` (${cards.length})` : ""}`]] as const).map(([k, label]) => (
                  <Link key={k} href={`${base}&add=${k}#add-payment`} scroll={false} className={`chip shrink-0 ${mode === k || (k === "square-app" && mode === "square") ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>{label}</Link>
                ))}
              </div>
              {(mode === "square" || mode === "square-app") && <SquareAppButton jobId={job.id} due={t.due} />}
              {mode === "square-form" && conn?.locationId && <SquareCardForm appId={cfg.appId} locationId={conn.locationId} sdkUrl={cfg.sdkUrl} jobId={job.id} defaultAmount={t.due} />}
              {mode === "square-onfile" && (cards.length ? (
                <form action={chargeCardOnFile} className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="jobId" value={job.id} />
                  <label className="label sm:col-span-2">Card
                    <select name="cardId" className="input mt-1 normal-case">{cards.map((c) => <option key={c.id} value={c.id}>{c.card_brand.replace(/_/g, " ")} ending {c.last_4} (exp {c.exp_month}/{String(c.exp_year).slice(-2)})</option>)}</select>
                  </label>
                  <AmountPicker due={t.due} />
                  <label className="label sm:col-span-2">Title<input name="title" placeholder="Payment" className="input mt-1 normal-case" /></label>
                  <ConfirmButton message="Charge this card now?" className="btn-primary sm:col-span-2">Charge card on file</ConfirmButton>
                </form>
              ) : <p className="text-sm text-slate-500">No saved cards for {job.customer.name} yet. Tick &quot;Save card on file&quot; on the card form next time they pay.</p>)}
            </div>
          )}

          {mode === "link" && square && (
            <form action={linkSquareSale} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="jobId" value={job.id} />
              <h3 className="font-semibold sm:col-span-2">Link Square sale to job</h3>
              {saleError && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700 sm:col-span-2">{saleError}</p>}
              {sales.length ? (
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200 sm:col-span-2">
                  {sales.map((p) => (
                    <label key={p.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm has-[:checked]:bg-brand/10">
                      <input type="checkbox" name="paymentId" value={p.id} />
                      <span className="w-20 shrink-0 text-xs text-slate-500">{fmtDate(new Date(p.created_at), "M/d/yy")}<br />{fmtTime(new Date(p.created_at))}</span>
                      <span className="min-w-0 flex-1 truncate">{saleLabel(p)}{p.note ? ` · ${p.note}` : ""}</span>
                      <b className="shrink-0">{money(p.amount_money.amount + (p.tip_money?.amount ?? 0))}</b>
                    </label>
                  ))}
                </div>
              ) : !saleError && <p className="text-sm text-slate-500 sm:col-span-2">No unlinked Square sales in the last 30 days.</p>}
              <label className="label sm:col-span-2">Title<input name="title" placeholder="Payment" className="input mt-1 normal-case" /></label>
              <label className="label sm:col-span-2">Comment<textarea name="comment" rows={2} className="input mt-1 normal-case" /></label>
              <button className="btn-primary sm:col-span-2" disabled={!sales.length}>Link to job {job.number}</button>
            </form>
          )}

          {mode === "invoice" && square && (
            <form action={sendSquareInvoice} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="jobId" value={job.id} />
              <h3 className="font-semibold sm:col-span-2">Send payable invoice</h3>
              <AmountPicker due={t.due} />
              <label className="label">Title<input name="title" placeholder={`Job ${job.number}`} className="input mt-1 normal-case" /></label>
              <label className="label">Due by<input name="dueDate" type="date" defaultValue={today} className="input mt-1" /></label>
              <label className="label sm:col-span-2">Comment (shown on the invoice)<textarea name="comment" rows={2} className="input mt-1 normal-case" /></label>
              <fieldset className="sm:col-span-2">
                <legend className="label">Send it</legend>
                <div className="mt-1 grid gap-2 sm:grid-cols-3">
                  {([["SMS", "Square texts it", Boolean(job.customer.phone)], ["EMAIL", "Square emails it", Boolean(job.customer.email)], ["SHARE_MANUALLY", "I'll text the link", true]] as const).map(([v, label, ok], i) => (
                    <label key={v} className={`flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/10 ${ok ? "" : "opacity-40"}`}>
                      <input type="radio" name="delivery" value={v} disabled={!ok} defaultChecked={i === (job.customer.phone ? 0 : job.customer.email ? 1 : 2)} /> {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="text-xs text-slate-500 sm:col-span-2">Your customer can pay with card, Apple Pay, Google Pay, Afterpay or Cash App Pay. It marks itself paid here when they do.</p>
              <button className="btn-primary sm:col-span-2"><Icon name="send" className="h-4 w-4" /> Send payable invoice</button>
            </form>
          )}
          </div>}
        </div>
      </section>
    </div>
  );
}
