import type { LineItem, Payment } from "@prisma/client";

export function jobTotals(job: { lineItems: LineItem[]; payments: Payment[]; discount: number; taxRate: number }) {
  const subtotal = job.lineItems.reduce((s, li) => s + li.qty * li.unitPrice, 0);
  const afterDiscount = Math.max(0, subtotal - job.discount);
  const tax = Math.round((afterDiscount * job.taxRate) / 10000);
  const total = afterDiscount + tax;
  const paid = job.payments.reduce((s, p) => s + p.amount, 0);
  const tips = job.payments.reduce((s, p) => s + p.tip, 0);
  return { subtotal, tax, total, paid, tips, due: Math.max(0, total - paid) };
}

export const jobInclude = {
  customer: true,
  lineItems: { include: { vehicle: true }, orderBy: { sort: "asc" as const } },
  payments: { orderBy: { paidAt: "asc" as const } },
  assignments: { include: { user: true } },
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
