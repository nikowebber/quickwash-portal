import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const s = await db.settings.findUnique({ where: { id: 1 }, select: { logo: true, logoMime: true } });
  if (!s?.logo) return NextResponse.redirect(new URL("/brand/badge-192.png", req.url));
  return new NextResponse(Buffer.from(s.logo), { headers: { "Content-Type": s.logoMime ?? "image/png", "Cache-Control": "public, max-age=300" } });
}
