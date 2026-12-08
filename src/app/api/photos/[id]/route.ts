import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { photoBytes } from "@/lib/photoStore";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  const p = await db.jobPhoto.findUnique({ where: { id }, include: { job: { include: { assignments: true } } } });
  if (!p) return new NextResponse("Not found", { status: 404 });
  if (s.role !== "OWNER" && !p.job.assignments.some((a) => a.userId === s.uid)) return new NextResponse("Forbidden", { status: 403 });
  const bytes = await photoBytes(p);
  if (!bytes) return new NextResponse("Photo file is missing", { status: 404 });
  // Cached by the phone/browser for a year so each photo is only fetched from storage once.
  return new NextResponse(new Uint8Array(bytes), { headers: { "Content-Type": p.mime, "Cache-Control": "private, max-age=31536000, immutable" } });
}
