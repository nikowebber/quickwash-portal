import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  const p = await db.jobPhoto.findUnique({ where: { id }, include: { job: { include: { assignments: true } } } });
  if (!p) return new NextResponse("Not found", { status: 404 });
  if (s.role !== "OWNER" && !p.job.assignments.some((a) => a.userId === s.uid)) return new NextResponse("Forbidden", { status: 403 });
  return new NextResponse(Buffer.from(p.data), { headers: { "Content-Type": p.mime, "Cache-Control": "private, max-age=31536000, immutable" } });
}
