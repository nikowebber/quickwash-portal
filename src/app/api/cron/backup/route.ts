import { NextResponse, type NextRequest } from "next/server";
import { storeReady, saveBackup } from "@/lib/backupStore";
import { movePhotosToStorage } from "@/lib/photoStore";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vercel Cron runs this every night (see vercel.json) to save a backup; the last 30 are kept.
 * It also moves up to 100 older photos out of the database into photo storage each night.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return NextResponse.json({ skipped: "not production" });
  if (!storeReady()) return NextResponse.json({ skipped: "SUPABASE_SERVICE_ROLE_KEY not set" });
  const backup = await saveBackup();
  const photos = await movePhotosToStorage(100).catch((e) => ({ error: String(e) }));
  return NextResponse.json({ ...backup, photos });
}
