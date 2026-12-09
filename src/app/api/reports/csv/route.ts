import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { buildTab, cardCsv, earliestDay, resolveRange, TABS, type Params, type TabKey } from "@/lib/reports";

export const dynamic = "force-dynamic";

/** The "CSV" link on each Reports card: that card's rows with the same filters. Owner only. */
export async function GET(req: NextRequest) {
  if ((await getSession())?.role !== "OWNER") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const p = Object.fromEntries(req.nextUrl.searchParams) as Params;
  const tab: TabKey = TABS.some((x) => x.key === p.tab) ? (p.tab as TabKey) : "jobs";
  const [s, earliest] = await Promise.all([getSettings(), earliestDay()]);
  const range = resolveRange(p, s.weekStartsOn === 0 ? 0 : 1, earliest);
  const cards = await buildTab(tab, range, p);
  const card = cards[Number(p.card) || 0] ?? cards[0];
  const slug = card.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return new NextResponse(cardCsv(card), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="quickwash-${slug}-${range.from}-to-${range.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
