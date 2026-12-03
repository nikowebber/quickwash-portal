import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Service photos are public: they can show on the booking page. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await db.service.findUnique({ where: { id }, select: { photo: true, photoMime: true } });
  if (!s?.photo) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(Buffer.from(s.photo), { headers: { "Content-Type": s.photoMime ?? "image/jpeg", "Cache-Control": "public, max-age=300" } });
}
