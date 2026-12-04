import { after, NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { onTextReceived } from "@/lib/notify";
import { toE164, verifyTwilio, webhookUrl } from "@/lib/sms";

const STOP = ["stop", "stopall", "unsubscribe", "cancel", "end", "quit", "revoke", "optout"];
const START = ["start", "unstop"];

const twiml = () => new NextResponse("<?xml version=\"1.0\" encoding=\"UTF-8\"?><Response></Response>", { headers: { "Content-Type": "text/xml" } });

/** A customer texted the Twilio number. Logged on their profile and pushed to the owner. */
export async function POST(req: NextRequest) {
  const params = new URLSearchParams(await req.text());
  if (!verifyTwilio(webhookUrl(req), params, req.headers.get("x-twilio-signature"))) {
    return NextResponse.json({ error: "bad signature" }, { status: 403 });
  }
  const from = toE164(params.get("From")) ?? params.get("From") ?? "";
  const body = (params.get("Body") ?? "").trim();
  const sid = params.get("MessageSid") ?? params.get("SmsSid");
  const digits = from.replace(/\D/g, "").slice(-10);
  const customer = digits
    ? (await db.customer.findMany({ where: { phone: { not: null } }, select: { id: true, phone: true } })).find((c) => c.phone!.replace(/\D/g, "").slice(-10) === digits)
    : undefined;
  if (sid && (await db.textMessage.findUnique({ where: { twilioSid: sid } }))) return twiml(); // Twilio retry

  const word = body.toLowerCase().replace(/[^a-z]/g, "");
  // Twilio itself blocks texts after STOP and sends the STOP/START/HELP auto-replies; we mirror the opt-in on the customer.
  if (customer && STOP.includes(word)) await db.customer.update({ where: { id: customer.id }, data: { smsConsent: false, smsConsentAt: new Date(), smsConsentSource: "texted STOP" } });
  if (customer && START.includes(word)) await db.customer.update({ where: { id: customer.id }, data: { smsConsent: true, smsConsentAt: new Date(), smsConsentSource: "texted START" } });

  const lastJob = customer ? await db.textMessage.findFirst({ where: { customerId: customer.id, direction: "out", jobId: { not: null } }, orderBy: { createdAt: "desc" } }) : null;
  const m = await db.textMessage.create({
    data: { direction: "in", kind: "reply", status: "received", phone: from, body: body || "(picture or empty message)", twilioSid: sid, customerId: customer?.id ?? null, jobId: lastJob?.jobId ?? null },
  });
  after(() => onTextReceived(m.id));
  if (customer) revalidatePath(`/admin/customers/${customer.id}`);
  return twiml();
}
