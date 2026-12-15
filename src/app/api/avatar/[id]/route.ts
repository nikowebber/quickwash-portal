import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

/** A team member's profile picture. URLs carry ?v=<time it changed>, so browsers can keep it for a long time. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse(null, { status: 401 });
  const { id } = await params;
  const a = await db.userAvatar.findUnique({ where: { userId: id } });
  if (!a) return new NextResponse(null, { status: 404 });
  return new NextResponse(Buffer.from(a.data), { headers: { "Content-Type": a.mime, "Cache-Control": "private, max-age=31536000, immutable" } });
}
