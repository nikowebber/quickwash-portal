import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { buildReport, earliestDay, REPORTS, resolveRange, toCsv, type Params, type ReportKey } from "@/lib/reports";

export const dynamic = "force-dynamic";

/** "Export CSV" on the Reports page: the report's table with the same range and filters. Owner only. */
export async function GET(req: NextRequest) {
  if ((await getSession())?.role !== "OWNER") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const p = Object.fromEntries(req.nextUrl.searchParams) as Params;
  const key: ReportKey = REPORTS.some((x) => x.key === p.r) ? (p.r as ReportKey) : "completed";
  const [s, earliest] = await Promise.all([getSettings(), earliestDay()]);
  const w = (s.weekStartsOn === 0 ? 0 : 1) as 0 | 1;
  const range = resolveRange(p, w, earliest);
  const csv = toCsv(await buildReport(key, range, p, w));
  const name = `quickwash-${key}-${range.from}-to-${range.to}.csv`;
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" },
  });
}
