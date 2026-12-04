import "server-only";
import { SignJWT, jwtVerify } from "jose";

/**
 * Square's Point of Sale API: the portal opens the Square app on the phone with the amount
 * filled in, the owner taps/inserts/swipes the card there, and Square sends the phone back to
 * /api/square/pos with the sale's id, which we attach to the job.
 * The round trip carries a signed "state" so the callback knows which job it was for,
 * even if the browser it lands in isn't logged in (iPhone home-screen apps don't share cookies with Safari).
 */

const key = () => new TextEncoder().encode(`${process.env.AUTH_SECRET ?? ""}:square-pos`);

export type PosState = { jobId: string; title?: string };

export const signPosState = (s: PosState) =>
  new SignJWT(s).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("6h").sign(key());

export async function readPosState(token?: string | null): Promise<PosState | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return { jobId: String(payload.jobId), title: payload.title ? String(payload.title) : undefined };
  } catch {
    return null;
  }
}

export function posLinks(o: { appId: string; callbackUrl: string; amount: number; note: string; state: string; customerId?: string; locationId?: string }) {
  const ios = `square-commerce-v1://payment/create?data=${encodeURIComponent(JSON.stringify({
    amount_money: { amount: o.amount, currency_code: "USD" },
    callback_url: o.callbackUrl,
    client_id: o.appId,
    version: "1.3",
    notes: o.note,
    state: o.state,
    ...(o.customerId ? { customer_id: o.customerId } : {}),
    ...(o.locationId ? { location_id: o.locationId } : {}),
    options: { supported_tender_types: ["CREDIT_CARD", "CASH", "OTHER", "SQUARE_GIFT_CARD", "CARD_ON_FILE"], auto_return: true },
  }))}`;
  const extra = (k: string, v: string) => `S.${k}=${encodeURIComponent(v)};`;
  const android =
    "intent:#Intent;action=com.squareup.pos.action.CHARGE;package=com.squareup;" +
    extra("com.squareup.pos.WEB_CALLBACK_URI", o.callbackUrl) +
    extra("com.squareup.pos.CLIENT_ID", o.appId) +
    extra("com.squareup.pos.API_VERSION", "v2.0") +
    `i.com.squareup.pos.TOTAL_AMOUNT=${o.amount};` +
    extra("com.squareup.pos.CURRENCY_CODE", "USD") +
    extra("com.squareup.pos.TENDER_TYPES", "com.squareup.pos.TENDER_CARD,com.squareup.pos.TENDER_CARD_ON_FILE,com.squareup.pos.TENDER_CASH,com.squareup.pos.TENDER_OTHER") +
    extra("com.squareup.pos.NOTE", o.note) +
    extra("com.squareup.pos.REQUEST_METADATA", o.state) +
    (o.customerId ? extra("com.squareup.pos.CUSTOMER_ID", o.customerId) : "") +
    (o.locationId ? extra("com.squareup.pos.LOCATION_ID", o.locationId) : "") +
    "end";
  return { ios, android };
}
