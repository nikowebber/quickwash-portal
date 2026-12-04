"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireOwner } from "./auth";
import { db } from "./db";
import { toCents } from "./format";
import { getSettings } from "./settings";
import {
  SquareError, cancelInvoice, createPayment, ensureSquareCustomer, listLocations, paymentData,
  refundPayment, revokeAndForget, saveCardFromPayment, sendInvoice, syncPayment,
  getSquarePayment, linkedPaymentData, squareConfig,
} from "./square";
import { posLinks, signPosState } from "./squarePos";

const msg = (e: unknown) => (e instanceof SquareError || e instanceof Error ? e.message : "Something went wrong with Square.");
const back = (jobId: string, err?: string) =>
  redirect(`/admin/jobs/${jobId}?tab=payments${err ? `&sqerr=${encodeURIComponent(err)}` : ""}`);

async function loadJob(jobId: string) {
  return db.job.findUniqueOrThrow({ where: { id: jobId }, include: { customer: true } });
}

/** Card typed into the payment form (Square Web Payments SDK token). Called from the client. */
export async function chargeCard(input: { jobId: string; sourceId: string; amount: number; title?: string; saveCard?: boolean; verificationToken?: string }) {
  await requireOwner();
  try {
    if (!(input.amount > 0)) return { error: "Enter an amount." };
    const job = await loadJob(input.jobId);
    const customerId = await ensureSquareCustomer(job.customer);
    const p = await createPayment({
      sourceId: input.sourceId, amount: input.amount, customerId, referenceId: `job-${job.number}`,
      note: input.title || `Job ${job.number}`, verificationToken: input.verificationToken,
    });
    await db.payment.create({
      data: { jobId: job.id, amount: input.amount, method: "square_card", title: input.title || null, ...paymentData(p), paidAt: new Date() },
    });
    let saveError: string | undefined;
    if (input.saveCard) {
      try { await saveCardFromPayment(p.id, customerId); } catch (e) { saveError = `Paid, but the card couldn't be saved: ${msg(e)}`; }
    }
    revalidatePath(`/admin/jobs/${job.id}`);
    return { ok: true, status: paymentData(p).status, warning: saveError };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function chargeCardOnFile(fd: FormData) {
  await requireOwner();
  const jobId = String(fd.get("jobId"));
  let err: string | undefined;
  try {
    const job = await loadJob(jobId);
    const amount = toCents(fd.get("amount"));
    if (!(amount > 0)) throw new Error("Enter an amount.");
    const customerId = await ensureSquareCustomer(job.customer);
    const title = String(fd.get("title") ?? "").trim();
    const p = await createPayment({ sourceId: String(fd.get("cardId")), amount, customerId, referenceId: `job-${job.number}`, note: title || `Job ${job.number}` });
    await db.payment.create({ data: { jobId, amount, method: "square_card", title: title || null, ...paymentData(p), paidAt: new Date() } });
    revalidatePath(`/admin/jobs/${jobId}`);
  } catch (e) { err = msg(e); }
  back(jobId, err);
}

/** "Send Payable Invoice": Square texts or emails a pay link (card, Apple Pay, Google Pay, Afterpay, Cash App Pay). */
export async function sendSquareInvoice(fd: FormData) {
  await requireOwner();
  const jobId = String(fd.get("jobId"));
  let err: string | undefined;
  try {
    const job = await loadJob(jobId);
    const st = await getSettings();
    const amount = toCents(fd.get("amount"));
    if (!(amount > 0)) throw new Error("Enter an amount.");
    const delivery = (["EMAIL", "SMS", "SHARE_MANUALLY"].includes(String(fd.get("delivery"))) ? String(fd.get("delivery")) : "SHARE_MANUALLY") as "EMAIL" | "SMS" | "SHARE_MANUALLY";
    if (delivery === "EMAIL" && !job.customer.email) throw new Error("This customer has no email. Add one or send by text.");
    if (delivery === "SMS" && !job.customer.phone) throw new Error("This customer has no phone number.");
    const title = String(fd.get("title") ?? "").trim() || `${st.businessName} - Job ${job.number}`;
    const dueDate = String(fd.get("dueDate") || new Date().toISOString().slice(0, 10));
    const customerId = await ensureSquareCustomer(job.customer);
    const { invoice, orderId } = await sendInvoice({
      squareCustomerId: customerId, amount, title, dueDate, delivery, referenceId: `job-${job.number}`,
      description: String(fd.get("comment") ?? "").trim() || undefined,
    });
    await db.payment.create({
      data: {
        jobId, amount, method: "square_invoice", title, status: "pending", note: delivery === "SHARE_MANUALLY" ? "Link to share" : `Sent by ${delivery === "SMS" ? "text" : "email"}`,
        dueAt: new Date(`${dueDate}T23:59:00-05:00`), squareInvoiceId: invoice.id, squareOrderId: orderId, invoiceUrl: invoice.public_url ?? null,
      },
    });
    revalidatePath(`/admin/jobs/${jobId}`);
  } catch (e) { err = msg(e); }
  back(jobId, err);
}

export async function refundSquare(fd: FormData) {
  await requireOwner();
  const row = await db.payment.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
  let err: string | undefined;
  try {
    if (!row.squarePaymentId) throw new Error("Only Square payments can be refunded here.");
    const amount = toCents(fd.get("amount"));
    if (!(amount > 0) || amount > row.amount - row.refunded) throw new Error("Refund must be more than $0 and no more than what's left on this payment.");
    await refundPayment(row.squarePaymentId, amount, String(fd.get("reason") ?? "").trim() || undefined);
    const refunded = row.refunded + amount;
    await db.payment.update({ where: { id: row.id }, data: { refunded, status: refunded >= row.amount ? "refunded" : "partial_refund" } });
    revalidatePath(`/admin/jobs/${row.jobId}`);
  } catch (e) { err = msg(e); }
  back(row.jobId, err);
}

export async function refreshSquare(fd: FormData) {
  await requireOwner();
  const row = await db.payment.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
  let err: string | undefined;
  try { await syncPayment(row); revalidatePath(`/admin/jobs/${row.jobId}`); } catch (e) { err = msg(e); }
  back(row.jobId, err);
}

export async function cancelSquareInvoice(fd: FormData) {
  await requireOwner();
  const row = await db.payment.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
  let err: string | undefined;
  try {
    if (row.squareInvoiceId) await cancelInvoice(row.squareInvoiceId);
    await db.payment.update({ where: { id: row.id }, data: { status: "canceled" } });
    revalidatePath(`/admin/jobs/${row.jobId}`);
  } catch (e) { err = msg(e); }
  back(row.jobId, err);
}

/** "Pay with Square > Square app": build the links that open the Square app with this amount filled in. */
export async function squareAppLinks(input: { jobId: string; amount: number; title?: string }) {
  await requireOwner();
  try {
    if (!(input.amount > 0)) return { error: "Enter an amount." };
    const cfg = squareConfig();
    if (!cfg.appId) return { error: "Square isn't set up yet." };
    const job = await loadJob(input.jobId);
    let customerId: string | undefined;
    try { customerId = await ensureSquareCustomer(job.customer); } catch { /* the sale still works without the customer attached */ }
    const h = await headers();
    const origin = process.env.APP_URL?.replace(/\/$/, "") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    const title = input.title?.trim() || undefined;
    const state = await signPosState({ jobId: job.id, title });
    return {
      ok: true as const,
      ...posLinks({ appId: cfg.appId, callbackUrl: `${origin}/api/square/pos`, amount: input.amount, note: `${title ?? "Payment"} - Job ${job.number} (${job.customer.name})`, state, customerId }),
    };
  } catch (e) {
    return { error: msg(e) };
  }
}

/** "Link Square sale to job": attach a sale already taken in Square (app, reader, online) to this job. */
export async function linkSquareSale(fd: FormData) {
  await requireOwner();
  const jobId = String(fd.get("jobId"));
  let err: string | undefined;
  try {
    const ids = fd.getAll("paymentId").map(String).filter(Boolean);
    if (!ids.length) throw new Error("Pick a Square sale to link.");
    const title = String(fd.get("title") ?? "").trim() || null;
    const note = String(fd.get("comment") ?? "").trim() || null;
    for (const id of ids) {
      const existing = await db.payment.findUnique({ where: { squarePaymentId: id } });
      if (existing) throw new Error(existing.jobId === jobId ? "That sale is already on this job." : "That sale is already linked to another job.");
      const p = await getSquarePayment(id);
      await db.payment.create({ data: { jobId, method: "square_sale", title, note, ...linkedPaymentData(p) } });
    }
    revalidatePath(`/admin/jobs/${jobId}`);
  } catch (e) { err = msg(e); }
  back(jobId, err);
}

/* ---------- Integrations page ---------- */

export async function disconnectSquare() {
  await requireOwner();
  await revokeAndForget();
  revalidatePath("/admin/integrations");
  redirect("/admin/integrations?disconnected=1");
}

export async function setSquareLocation(fd: FormData) {
  await requireOwner();
  const id = String(fd.get("locationId"));
  const loc = (await listLocations()).find((l) => l.id === id);
  if (loc) await db.squareConnection.update({ where: { id: 1 }, data: { locationId: loc.id, locationName: loc.name } });
  revalidatePath("/admin/integrations");
}

