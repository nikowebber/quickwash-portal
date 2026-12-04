import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "./db";

/**
 * Texts to customers through Twilio. Turns on by itself once these are set in Vercel:
 * TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and either TWILIO_MESSAGING_SERVICE_SID (preferred, used for A2P 10DLC)
 * or TWILIO_FROM (+12035550123). Until then the app keeps opening the phone's Messages app (sms: links).
 */
export function smsConfig() {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim() || "";
  const token = process.env.TWILIO_AUTH_TOKEN?.trim() || "";
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim() || "";
  const from = process.env.TWILIO_FROM?.trim() || "";
  let problem: string | null = null;
  if (sid && !sid.startsWith("AC")) problem = "TWILIO_ACCOUNT_SID should start with AC.";
  else if (service && !service.startsWith("MG")) problem = "TWILIO_MESSAGING_SERVICE_SID should start with MG.";
  else if (from && !toE164(from)) problem = "TWILIO_FROM should be a phone number like +12035550123.";
  // Preview deployments share the real customer list, so they never text anyone.
  const blocked = process.env.VERCEL_ENV === "preview" && process.env.TEXTS_IN_PREVIEW !== "1";
  const configured = Boolean(sid && token && (service || from) && !problem);
  return { configured, live: configured && !blocked, blocked, sid, token, service, from: toE164(from) ?? from, problem };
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
  if (!cfg.live) return { ok: false, error: cfg.blocked ? "Texts are switched off on preview sites." : "Texting isn't set up yet." };
  const to = toE164(input.to);
  if (!to) return { ok: false, error: "That phone number doesn't look right." };
  const body = input.body.trim();
  if (!body) return { ok: false, error: "The message is empty." };
  // Carrier rules (A2P 10DLC): only text customers who opted in.
  if (input.customerId) {
    const c = await db.customer.findUnique({ where: { id: input.customerId }, select: { smsConsent: true } });
    if (!c?.smsConsent) return { ok: false, error: "This customer hasn't agreed to texts yet. Turn on \"Agreed to texts\" on their profile once they say yes." };
  }

  const row = await db.textMessage.create({
    data: { direction: "out", kind: input.kind, phone: to, body, customerId: input.customerId ?? null, jobId: input.jobId ?? null, sentById: input.sentById ?? null },
  });
  const form = new URLSearchParams({ To: to, Body: body, StatusCallback: `${appOrigin()}/api/twilio/status` });
  if (cfg.service) form.set("MessagingServiceSid", cfg.service);
  else form.set("From", cfg.from);
  try {
    const res = await fetch(`${process.env.TWILIO_API_BASE ?? "https://api.twilio.com"}/2010-04-01/Accounts/${cfg.sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${cfg.sid}:${cfg.token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as { sid?: string; status?: string; message?: string; code?: number };
    if (!res.ok) {
      const error = twilioError(json.code, json.message);
      await db.textMessage.update({ where: { id: row.id }, data: { status: "failed", error } });
      return { ok: false, error };
    }
    await db.textMessage.update({ where: { id: row.id }, data: { twilioSid: json.sid, status: json.status === "queued" || json.status === "accepted" ? "queued" : json.status ?? "queued" } });
    return { ok: true, id: row.id };
  } catch (e) {
    const error = e instanceof Error ? e.message : "Couldn't reach Twilio.";
    await db.textMessage.update({ where: { id: row.id }, data: { status: "failed", error } }).catch(() => {});
    return { ok: false, error };
  }
}

function twilioError(code?: number, message?: string) {
  const plain: Record<number, string> = {
    21211: "That phone number isn't valid.",
    21610: "This customer replied STOP, so texts to them are blocked until they reply START.",
    21614: "That number can't receive texts (it may be a landline).",
    20003: "Twilio rejected the account SID or auth token in Vercel.",
    21606: "The Twilio number in TWILIO_FROM can't send texts.",
    30034: "Your A2P 10DLC registration isn't approved yet, so US carriers are blocking texts.",
  };
  return (code && plain[code]) || message || "Twilio couldn't send the text.";
}

/** Checks X-Twilio-Signature on Twilio's webhooks (inbound texts, delivery updates). */
export function verifyTwilio(url: string, params: URLSearchParams, signature: string | null) {
  const token = smsConfig().token;
  if (!token || !signature) return false;
  const keys = [...new Set(params.keys())].sort();
  const data = url + keys.map((k) => k + params.getAll(k).join("")).join("");
  const expected = createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The exact public URL Twilio called, needed to check its signature. */
export function webhookUrl(req: { headers: Headers; nextUrl: { pathname: string } }) {
  const base = process.env.APP_URL?.replace(/\/$/, "") ?? `https://${req.headers.get("x-forwarded-host") ?? req.headers.get("host")}`;
  return base + req.nextUrl.pathname;
}
