import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { photoBytes } from "@/lib/photoStore";
import { zipStream } from "@/lib/zipStream";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "-").trim().slice(0, 60);

/** "Download all photos" on the Backups page: every job and inspection photo in one .zip, a folder per job. ?year=2026 for one year. Owner only. */
export async function GET(req: NextRequest) {
  if ((await getSession())?.role !== "OWNER") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const year = Number(req.nextUrl.searchParams.get("year")) || null;
  const rows = await db.jobPhoto.findMany({
    where: year ? { createdAt: { gte: new Date(`${year}-01-01T05:00:00Z`), lt: new Date(`${year + 1}-01-01T05:00:00Z`) } } : {},
    select: { id: true, path: true, kind: true, createdAt: true, mark: { select: { type: true } }, job: { select: { number: true, customer: { select: { name: true } } } } },
    orderBy: [{ jobId: "asc" }, { createdAt: "asc" }],
  });
  const used = new Map<string, number>();
  async function* files() {
    // fetch a few at a time so a big download finishes inside the time limit
    for (let i = 0; i < rows.length; i += 8) {
      const batch = rows.slice(i, i + 8);
      const datas = await Promise.all(batch.map(async (r) => {
        const withData = r.path ? null : await db.jobPhoto.findUnique({ where: { id: r.id }, select: { data: true } });
        return photoBytes({ path: r.path, data: withData?.data });
      }));
      for (const [j, r] of batch.entries()) {
        const data = datas[j];
        if (!data) continue;
        const folder = safe(`Job ${r.job.number} - ${r.job.customer.name}`);
        const base = `${folder}/${r.kind}${r.mark ? `-${r.mark.type}` : ""} ${fmtDate(r.createdAt, "yyyy-MM-dd HH.mm")}`;
        const n = (used.get(base) ?? 0) + 1;
        used.set(base, n);
        yield { name: `${base}${n > 1 ? ` (${n})` : ""}.jpg`, data };
      }
    }
  }
  return new NextResponse(zipStream(files()), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="quickwash-photos-${year ?? "all"}-${fmtDate(new Date(), "yyyy-MM-dd")}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
