import "server-only";
import { db } from "./db";

/**
 * Texts to customers, independent of who delivers them. Quo (the business number) plugs in as the
 * provider once the number has finished porting. Until a provider is connected, `textsLive()` is false
 * and every text button keeps opening the phone's Messages app (sms: links).
 */

export type ProviderSend = { ok: true; providerId: string | null; status: string } | { ok: false; error: string };
export type TextProvider = { name: string; problem: string | null; send(to: string, body: string): Promise<ProviderSend> };

/** The connected text provider, or null. Quo gets added here when the number is ready. */
function activeProvider(): TextProvider | null {
  return null;
}

export function smsConfig() {
  const provider = activeProvider();
  // Preview deployments share the real customer list, so they never text anyone.
  const blocked = process.env.VERCEL_ENV === "preview" && process.env.TEXTS_IN_PREVIEW !== "1";
  const configured = Boolean(provider && !provider.problem);
  return { configured, live: configured && !blocked, blocked, provider: provider?.name ?? null, problem: provider?.problem ?? null };
}

export const textsLive = () => smsConfig().live;

/** "(203) 536-0543" -> "+12035360543". US numbers only unless already in + form. */
export function toE164(p?: string | null) {
  if (!p) return null;
  const plus = p.trim().startsWith("+");
  const d = p.replace(/\D/g, "");
  if (plus && d.length >= 10 && d.length <= 15) return `+${d}`;
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return null;
}

export function appOrigin() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

type SendInput = { to: string | null | undefined; body: string; kind: string; customerId?: string | null; jobId?: string | null; sentById?: string | null };
export type SendResult = { ok: true; id: string } | { ok: false; error: string };

/** Send one text and log it. Never throws. */
export async function sendText(input: SendInput): Promise<SendResult> {
  const cfg = smsConfig();
  const provider = activeProvider();
  if (!cfg.live || !provider) return { ok: false, error: cfg.blocked ? "Texts are switched off on preview sites." : "Texting isn't connected yet." };
  const to = toE164(input.to);
  if (!to) return { ok: false, error: "That phone number doesn't look right." };
  const body = input.body.trim();
  if (!body) return { ok: false, error: "The message is empty." };
  // Never text customers who opted out (replied STOP or were switched off on their profile).
  if (input.customerId) {
    const c = await db.customer.findUnique({ where: { id: input.customerId }, select: { smsConsent: true } });
    if (!c?.smsConsent) return { ok: false, error: "Texts are off for this customer (they replied STOP or were turned off on their profile)." };
  }

  const row = await db.textMessage.create({
    data: { direction: "out", kind: input.kind, phone: to, body, customerId: input.customerId ?? null, jobId: input.jobId ?? null, sentById: input.sentById ?? null },
  });
  try {
    const r = await provider.send(to, body);
    if (!r.ok) {
      await db.textMessage.update({ where: { id: row.id }, data: { status: "failed", error: r.error } });
      return { ok: false, error: r.error };
    }
    await db.textMessage.update({ where: { id: row.id }, data: { providerId: r.providerId, status: r.status } });
    return { ok: true, id: row.id };
  } catch (e) {
    const error = e instanceof Error ? e.message : `Couldn't reach ${provider.name}.`;
    await db.textMessage.update({ where: { id: row.id }, data: { status: "failed", error } }).catch(() => {});
    return { ok: false, error };
  }
}

const STOP = ["stop", "stopall", "unsubscribe", "cancel", "end", "quit", "revoke", "optout"];
const START = ["start", "unstop"];

/**
 * A customer texted the business number (called by the provider's webhook).
 * Logs it on their profile and mirrors STOP / START onto their "Gets texts" switch. Returns the message id,
 * or null if this provider message was already recorded (webhook retry).
 */
export async function recordInbound(input: { from: string; body: string; providerId?: string | null }) {
  if (input.providerId && (await db.textMessage.findUnique({ where: { providerId: input.providerId } }))) return null;
  const from = toE164(input.from) ?? input.from;
  const digits = from.replace(/\D/g, "").slice(-10);
  const customer = digits
    ? (await db.customer.findMany({ where: { phone: { not: null } }, select: { id: true, phone: true } })).find((c) => c.phone!.replace(/\D/g, "").slice(-10) === digits)
    : undefined;
  const body = input.body.trim();
  const word = body.toLowerCase().replace(/[^a-z]/g, "");
  if (customer && STOP.includes(word)) await db.customer.update({ where: { id: customer.id }, data: { smsConsent: false, smsConsentAt: new Date(), smsConsentSource: "texted STOP" } });
  if (customer && START.includes(word)) await db.customer.update({ where: { id: customer.id }, data: { smsConsent: true, smsConsentAt: new Date(), smsConsentSource: "texted START" } });
  const lastJob = customer ? await db.textMessage.findFirst({ where: { customerId: customer.id, direction: "out", jobId: { not: null } }, orderBy: { createdAt: "desc" } }) : null;
  const m = await db.textMessage.create({
    data: { direction: "in", kind: "reply", status: "received", phone: from, body: body || "(picture or empty message)", providerId: input.providerId ?? null, customerId: customer?.id ?? null, jobId: lastJob?.jobId ?? null },
  });
  return { id: m.id, customerId: customer?.id ?? null };
}

/** Delivery update from the provider (delivered / failed). */
export async function recordStatus(providerId: string, status: "queued" | "sent" | "delivered" | "failed", error?: string | null) {
  await db.textMessage.updateMany({ where: { providerId }, data: { status, ...(error ? { error } : {}) } });
}
