import type { LineItem, Payment } from "@prisma/client";

type Adj = { kind: string; mode: string; value: number };

/** Cents an adjustment adds (fee) or takes off (discount, negative), given the line-item subtotal. */
export function adjustmentAmount(a: Adj, subtotal: number) {
  const amt = a.mode === "percent" ? Math.round((subtotal * a.value) / 10000) : a.value;
  return a.kind === "fee" ? amt : -amt;
}

export function jobTotals(job: { lineItems: Pick<LineItem, "qty" | "unitPrice">[]; payments: Pick<Payment, "status" | "amount" | "refunded" | "tip">[]; discount: number; taxRate: number; adjustments?: Adj[]; customer?: { taxExempt?: boolean } }) {
  const subtotal = job.lineItems.reduce((s, li) => s + li.qty * li.unitPrice, 0);
  const adjust = (job.adjustments ?? []).reduce((s, a) => s + adjustmentAmount(a, subtotal), 0);
  const afterDiscount = Math.max(0, subtotal + adjust - job.discount);
  const tax = job.customer?.taxExempt ? 0 : Math.round((afterDiscount * job.taxRate) / 10000);
  const total = afterDiscount + tax;
  const settled = job.payments.filter(isSettled);
  const paid = settled.reduce((s, p) => s + p.amount - p.refunded, 0);
  const tips = settled.reduce((s, p) => s + p.tip, 0);
  return { subtotal, afterDiscount, tax, total, paid, tips, due: Math.max(0, total - paid) };
}

export const jobInclude = {
  customer: true,
  lineItems: { include: { vehicle: true }, orderBy: { sort: "asc" as const } },
  payments: { orderBy: { paidAt: "asc" as const } },
  assignments: { include: { user: true } },
  adjustments: true,
} as const;

/** Just what jobTotals needs, for summing many jobs. */
export const totalsSelect = {
  discount: true,
  taxRate: true,
  customer: { select: { taxExempt: true } },
  lineItems: { select: { qty: true, unitPrice: true } },
  payments: { select: { status: true, amount: true, refunded: true, tip: true } },
  adjustments: { select: { kind: true, mode: true, value: true } },
} as const;

export function vehicleLabel(v: { year?: string | null; make: string; model: string; color?: string | null }) {
  return [v.year, v.make, v.model].filter(Boolean).join(" ") + (v.color ? ` · ${v.color}` : "");
}

/** Deposit owed to book, from the owner's deposit rule. Cents. */
export function depositFor(total: number, s: { depositType: string; depositValue: number }) {
  if (s.depositType === "percent") return Math.round((total * Math.min(100, s.depositValue)) / 100);
  if (s.depositType === "fixed") return Math.min(total, s.depositValue);
  return 0;
}

/** Money actually received (refunds are subtracted via `refunded`). Pending/failed invoices don't count. */
export const isSettled = (p: { status: string }) => ["paid", "partial_refund", "refunded"].includes(p.status);

/** How an adjustment reads on the job and the invoice: "COMP - Niko (Note: scratch on bumper)". */
export const adjustmentLabel = (a: { name: string; mode: string; value: number; note?: string | null }) =>
  `${a.name}${a.mode === "percent" ? ` (${a.value / 100}%)` : ""}${a.note ? ` (Note: ${a.note})` : ""}`;
