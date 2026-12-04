import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Customer, Payment } from "@prisma/client";
import { db } from "./db";

/**
 * Square, connected the way Urable does it: the owner signs in to Square once (OAuth),
 * then the portal takes card payments, saves cards on file, sends Square payable invoices
 * (card, Apple Pay, Google Pay, Afterpay, Cash App Pay) and issues refunds.
 * Keys live only in environment variables; tokens are stored encrypted.
 */

const API_VERSION = "2025-01-23";

export function squareConfig() {
  const env = process.env.SQUARE_ENV === "sandbox" ? "sandbox" : "production";
  const appId = process.env.SQUARE_APP_ID ?? "";
  const secret = process.env.SQUARE_APP_SECRET ?? "";
  const secretVal = process.env.SQUARE_APP_SECRET ?? "";
  // Catch copy/paste mix-ups before the owner hits Square's "Unable to find client" page.
  const keyProblem =
    !appId || !secretVal ? null :
    env === "sandbox" && !appId.startsWith("sandbox-sq0idb-") ? "SQUARE_APP_ID should be the Sandbox Application ID (it starts with sandbox-sq0idb-)." :
    env === "production" && !appId.startsWith("sq0idp-") ? "SQUARE_APP_ID should be the Production Application ID from Credentials (it starts with sq0idp-)." :
    null;
  return {
    env,
    keyProblem,
    appId,
    configured: Boolean(appId && secret),
    secret,
    webhookKey: process.env.SQUARE_WEBHOOK_SIGNATURE_KEY ?? "",
    // SQUARE_API_BASE is only for local testing against a mock server.
    base: process.env.SQUARE_API_BASE ?? (env === "sandbox" ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com"),
    sdkUrl: env === "sandbox" ? "https://sandbox.web.squarecdn.com/v1/square.js" : "https://web.squarecdn.com/v1/square.js",
  };
}

export const SCOPES = [
  "MERCHANT_PROFILE_READ",
  "PAYMENTS_READ", "PAYMENTS_WRITE",
  "CUSTOMERS_READ", "CUSTOMERS_WRITE",
  "ORDERS_READ", "ORDERS_WRITE",
  "INVOICES_READ", "INVOICES_WRITE",
];

/* ---------- token encryption ---------- */

const encKey = () => createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:square-tokens`).digest();

export function seal(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

function open(sealed: string) {
  const [iv, tag, data] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

/* ---------- OAuth ---------- */

type TokenResponse = { access_token: string; refresh_token: string; expires_at: string; merchant_id: string };

export async function exchangeToken(body: Record<string, string>) {
  const cfg = squareConfig();
  const res = await fetch(`${cfg.base}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Square-Version": API_VERSION },
    body: JSON.stringify({ client_id: cfg.appId, client_secret: cfg.secret, ...body }),
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok) throw new SquareError(json, res.status);
  return json as TokenResponse;
}

export async function saveTokens(t: TokenResponse) {
  const data = {
    merchantId: t.merchant_id,
    accessToken: seal(t.access_token),
    refreshToken: seal(t.refresh_token),
    expiresAt: new Date(t.expires_at),
  };
  await db.squareConnection.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
}

export const getConnection = () => db.squareConnection.findUnique({ where: { id: 1 } });

async function accessToken() {
  const conn = await getConnection();
  if (!conn) throw new SquareError({ errors: [{ detail: "Square isn't connected yet. Connect it under Integrations." }] }, 400);
  // Square access tokens last 30 days; refresh a week early.
  if (conn.expiresAt.getTime() - Date.now() < 7 * 864e5) {
    const t = await exchangeToken({ grant_type: "refresh_token", refresh_token: open(conn.refreshToken) });
    await saveTokens(t);
    return t.access_token;
  }
  return open(conn.accessToken);
}

export async function revokeAndForget() {
  const cfg = squareConfig();
  const conn = await getConnection();
  if (!conn) return;
  try {
    await fetch(`${cfg.base}/oauth2/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Square-Version": API_VERSION, Authorization: `Client ${cfg.secret}` },
      body: JSON.stringify({ client_id: cfg.appId, access_token: open(conn.accessToken) }),
    });
  } finally {
    await db.squareConnection.delete({ where: { id: 1 } });
  }
}

/* ---------- API ---------- */

type SqErr = { errors?: { code?: string; detail?: string; field?: string }[]; message?: string; type?: string };

export class SquareError extends Error {
  constructor(public body: SqErr, public status: number) {
    super(body.errors?.map((e) => e.detail ?? e.code).join("; ") || body.message || `Square error ${status}`);
  }
}

export async function sq<T = Record<string, unknown>>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${squareConfig().base}${path}`, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", "Square-Version": API_VERSION, Authorization: `Bearer ${await accessToken()}` },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new SquareError(json, res.status);
  return json as T;
}

const money = (cents: number) => ({ amount: cents, currency: "USD" });
const key = () => randomUUID();

export type SqLocation = { id: string; name: string; status: string; business_name?: string };
export async function listLocations() {
  const r = await sq<{ locations?: SqLocation[] }>("/v2/locations");
  return (r.locations ?? []).filter((l) => l.status === "ACTIVE");
}

async function locationId() {
  const conn = await getConnection();
  if (conn?.locationId) return conn.locationId;
  const loc = (await listLocations())[0];
  if (!loc) throw new SquareError({ errors: [{ detail: "Your Square account has no active location." }] }, 400);
  return loc.id;
}

/** Find or create this customer in Square so cards and invoices attach to them. */
export async function ensureSquareCustomer(c: Customer) {
  if (c.squareCustomerId) return c.squareCustomerId;
  const [given, ...rest] = c.name.trim().split(/\s+/);
  const phone = c.phone?.replace(/\D/g, "");
  const r = await sq<{ customer: { id: string } }>("/v2/customers", {
    body: {
      idempotency_key: key(),
      given_name: given,
      family_name: rest.join(" ") || undefined,
      email_address: c.email || undefined,
      phone_number: phone && phone.length === 10 ? `+1${phone}` : undefined,
      reference_id: c.id,
      address: c.address ? { address_line_1: c.address } : undefined,
    },
  });
  await db.customer.update({ where: { id: c.id }, data: { squareCustomerId: r.customer.id } });
  return r.customer.id;
}

export type SqCard = { id: string; card_brand: string; last_4: string; exp_month: number; exp_year: number };
export async function listCards(squareCustomerId: string) {
  const r = await sq<{ cards?: SqCard[] }>(`/v2/cards?customer_id=${encodeURIComponent(squareCustomerId)}`);
  return r.cards ?? [];
}

export const cardLabel = (c?: { card_brand?: string; last_4?: string } | null) =>
  c?.last_4 ? `${(c.card_brand ?? "Card").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase())} ${c.last_4}` : null;

type SqPayment = {
  id: string; status: string; order_id?: string;
  amount_money: { amount: number }; tip_money?: { amount: number }; refunded_money?: { amount: number };
  card_details?: { card?: { card_brand?: string; last_4?: string } };
};

export async function createPayment(opts: { sourceId: string; amount: number; customerId?: string; note?: string; referenceId?: string; verificationToken?: string }) {
  const r = await sq<{ payment: SqPayment }>("/v2/payments", {
    body: {
      idempotency_key: key(),
      source_id: opts.sourceId,
      amount_money: money(opts.amount),
      location_id: await locationId(),
      customer_id: opts.customerId,
      reference_id: opts.referenceId,
      note: opts.note,
      verification_token: opts.verificationToken,
      autocomplete: true,
    },
  });
  return r.payment;
}

export async function saveCardFromPayment(paymentId: string, squareCustomerId: string) {
  const r = await sq<{ card: SqCard }>("/v2/cards", {
    body: { idempotency_key: key(), source_id: paymentId, card: { customer_id: squareCustomerId } },
  });
  return r.card;
}

export async function refundPayment(paymentId: string, amount: number, reason?: string) {
  return sq<{ refund: { id: string; status: string } }>("/v2/refunds", {
    body: { idempotency_key: key(), payment_id: paymentId, amount_money: money(amount), reason },
  });
}

type SqInvoice = {
  id: string; version: number; status: string; public_url?: string; order_id?: string;
  payment_requests?: { total_completed_amount_money?: { amount: number }; due_date?: string }[];
};

/** Create and publish a Square invoice; Square delivers it and hosts the pay page. */
export async function sendInvoice(opts: {
  squareCustomerId: string; amount: number; title: string; description?: string; dueDate: string;
  delivery: "EMAIL" | "SMS" | "SHARE_MANUALLY"; referenceId: string;
}) {
  const location_id = await locationId();
  const order = await sq<{ order: { id: string } }>("/v2/orders", {
    body: {
      idempotency_key: key(),
      order: {
        location_id,
        customer_id: opts.squareCustomerId,
        reference_id: opts.referenceId,
        line_items: [{ name: opts.title, quantity: "1", base_price_money: money(opts.amount) }],
      },
    },
  });
  const draft = await sq<{ invoice: SqInvoice }>("/v2/invoices", {
    body: {
      idempotency_key: key(),
      invoice: {
        location_id,
        order_id: order.order.id,
        primary_recipient: { customer_id: opts.squareCustomerId },
        payment_requests: [{ request_type: "BALANCE", due_date: opts.dueDate, automatic_payment_source: "NONE" }],
        delivery_method: opts.delivery,
        accepted_payment_methods: { card: true, square_gift_card: false, bank_account: false, buy_now_pay_later: true, cash_app_pay: true },
        title: opts.title,
        description: opts.description,
      },
    },
  });
  const pub = await sq<{ invoice: SqInvoice }>(`/v2/invoices/${draft.invoice.id}/publish`, {
    body: { version: draft.invoice.version, idempotency_key: key() },
  });
  return { invoice: pub.invoice, orderId: order.order.id };
}

export async function cancelInvoice(invoiceId: string) {
  const { invoice } = await sq<{ invoice: SqInvoice }>(`/v2/invoices/${invoiceId}`);
  return sq(`/v2/invoices/${invoiceId}/cancel`, { body: { version: invoice.version } });
}

/* ---------- keeping our Payment rows in step with Square ---------- */

function paymentStatus(p: SqPayment) {
  const amount = p.amount_money.amount;
  const refunded = p.refunded_money?.amount ?? 0;
  if (p.status === "FAILED" || p.status === "CANCELED") return { status: "failed", refunded };
  if (p.status !== "COMPLETED") return { status: "pending", refunded };
  if (refunded >= amount) return { status: "refunded", refunded };
  return { status: refunded > 0 ? "partial_refund" : "paid", refunded };
}

const INVOICE_STATUS: Record<string, string> = {
  PAID: "paid", PARTIALLY_REFUNDED: "partial_refund", REFUNDED: "refunded", CANCELED: "canceled", FAILED: "failed",
};

/** Re-read a Square-backed payment and update our copy. Safe to call any time. */
export async function syncPayment(row: Payment) {
  if (row.squareInvoiceId) {
    const { invoice } = await sq<{ invoice: SqInvoice }>(`/v2/invoices/${row.squareInvoiceId}`);
    const data: Partial<Payment> = { status: INVOICE_STATUS[invoice.status] ?? "pending", invoiceUrl: invoice.public_url ?? row.invoiceUrl };
    // Once paid, remember the underlying Square payment so it can be refunded from here.
    if (data.status !== "pending" && data.status !== "canceled" && !row.squarePaymentId && invoice.order_id) {
      const { order } = await sq<{ order: { tenders?: { payment_id?: string }[] } }>(`/v2/orders/${invoice.order_id}`);
      const pid = order.tenders?.find((t) => t.payment_id)?.payment_id;
      if (pid) {
        const { payment } = await sq<{ payment: SqPayment }>(`/v2/payments/${pid}`);
        Object.assign(data, { squarePaymentId: pid, refunded: payment.refunded_money?.amount ?? 0, cardLabel: cardLabel(payment.card_details?.card), paidAt: new Date() });
      }
    } else if (row.squarePaymentId) {
      const { payment } = await sq<{ payment: SqPayment }>(`/v2/payments/${row.squarePaymentId}`);
      data.refunded = payment.refunded_money?.amount ?? 0;
    }
    return db.payment.update({ where: { id: row.id }, data });
  }
  if (row.squarePaymentId) {
    const { payment } = await sq<{ payment: SqPayment }>(`/v2/payments/${row.squarePaymentId}`);
    return db.payment.update({ where: { id: row.id }, data: paymentStatus(payment) });
  }
  return row;
}

export function paymentData(p: SqPayment) {
  return { squarePaymentId: p.id, squareOrderId: p.order_id, cardLabel: cardLabel(p.card_details?.card), ...paymentStatus(p) };
}

/* ---------- webhooks ---------- */

export function verifyWebhook(notificationUrl: string, rawBody: string, signature: string | null) {
  const k = squareConfig().webhookKey;
  if (!k || !signature) return false;
  const expected = createHmac("sha256", k).update(notificationUrl + rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/* ---------- Square app (Point of Sale API) and linking existing Square sales ---------- */

type SqFullPayment = SqPayment & {
  created_at: string; note?: string; receipt_url?: string; source_type?: string; customer_id?: string;
  total_money?: { amount: number };
};

/** Turn a Square payment into the fields of our Payment row (amount without tip, tip, card, status). */
export function linkedPaymentData(p: SqFullPayment) {
  return { ...paymentData(p), amount: p.amount_money.amount, tip: p.tip_money?.amount ?? 0, paidAt: new Date(p.created_at), invoiceUrl: p.receipt_url ?? null };
}

/** A sale rung up in the Square app comes back as an order id; read its payments. */
export async function paymentsForOrder(orderId: string) {
  const { order } = await sq<{ order: { tenders?: { payment_id?: string }[] } }>(`/v2/orders/${orderId}`);
  const ids = (order.tenders ?? []).map((t) => t.payment_id).filter((x): x is string => Boolean(x));
  return Promise.all(ids.map(async (id) => (await sq<{ payment: SqFullPayment }>(`/v2/payments/${id}`)).payment));
}

export async function getSquarePayment(id: string) {
  return (await sq<{ payment: SqFullPayment }>(`/v2/payments/${encodeURIComponent(id)}`)).payment;
}

/** Recent completed Square sales (newest first), for "Link Square sale to job". */
export async function recentSquarePayments(days = 30) {
  const begin = new Date(Date.now() - days * 864e5).toISOString();
  const out: SqFullPayment[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 3; page++) {
    const qs = new URLSearchParams({ begin_time: begin, sort_order: "DESC", limit: "100" });
    if (cursor) qs.set("cursor", cursor);
    const r = await sq<{ payments?: SqFullPayment[]; cursor?: string }>(`/v2/payments?${qs}`);
    out.push(...(r.payments ?? []));
    cursor = r.cursor;
    if (!cursor) break;
  }
  return out.filter((p) => p.status === "COMPLETED");
}
