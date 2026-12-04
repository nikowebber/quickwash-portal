import { NextResponse, type NextRequest } from "next/server";
import { sendDueReminders } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Vercel Cron runs this every morning (see vercel.json) to text tomorrow's customers their reminder. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return NextResponse.json({ skipped: "not production" });
  return NextResponse.json(await sendDueReminders());
}
