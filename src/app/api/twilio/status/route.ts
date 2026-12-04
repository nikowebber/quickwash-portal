import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { verifyTwilio, webhookUrl } from "@/lib/sms";

const ERR: Record<string, string> = {
  "30003": "The customer's phone is off or out of service.",
  "30004": "The customer has blocked texts from this number.",
  "30005": "That number doesn't exist.",
  "30006": "That number is a landline and can't get texts.",
  "30007": "The carrier filtered this text as spam.",
  "30034": "Blocked by carriers: the A2P 10DLC registration isn't approved yet.",
};

/** Twilio tells us when a text is delivered or fails. */
export async function POST(req: NextRequest) {
  const params = new URLSearchParams(await req.text());
  if (!verifyTwilio(webhookUrl(req), params, req.headers.get("x-twilio-signature"))) {
    return NextResponse.json({ error: "bad signature" }, { status: 403 });
  }
  const sid = params.get("MessageSid");
  const status = params.get("MessageStatus") ?? "";
  if (sid && status) {
    const code = params.get("ErrorCode");
    const mapped = status === "undelivered" ? "failed" : ["queued", "accepted", "sending"].includes(status) ? "queued" : status;
    await db.textMessage.updateMany({
      where: { twilioSid: sid },
      data: { status: mapped, ...(code ? { error: ERR[code] ?? `Twilio error ${code}` } : {}) },
    });
  }
  return new NextResponse(null, { status: 204 });
}
