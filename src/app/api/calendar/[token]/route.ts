import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { buildCalendar, feedJobs } from "@/lib/calendarFeed";
import { siteOrigin } from "@/lib/loginLinks";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** The private calendar feed Google Calendar subscribes to: /api/calendar/<token>.ics (no login, the token is the key). */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  const user = token.length >= 16 ? await db.user.findUnique({ where: { calendarToken: token } }) : null;
  // Unknown, replaced, or turned-off accounts get nothing.
  if (!user || !user.active) return new NextResponse("This calendar link is no longer active.", { status: 404 });

  const owner = user.role === "OWNER";
  const [jobs, settings, origin] = await Promise.all([feedJobs(user), getSettings(), siteOrigin()]);
  const name = owner ? `${settings.businessName} jobs` : `${settings.businessName}: ${user.name.split(" ")[0]}'s jobs`;
  const body = buildCalendar(jobs, { origin, owner, name });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="quickwash.ics"',
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
