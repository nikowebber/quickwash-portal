import "server-only";
import { randomBytes } from "node:crypto";
import { addDays, format } from "date-fns";
import { db } from "./db";
import { STATUS_LABEL, money, toLocal } from "./format";
import { jobInclude, jobTotals, vehicleLabel } from "./jobs";

/**
 * Private calendar feed (iCalendar / .ics) that Google Calendar or Apple Calendar subscribes to.
 * Each person has their own secret link: the owner's shows every job, a crew member's shows only the jobs
 * they're on. The token is 128 random bits; making a new link cancels the old one.
 */
export const newCalendarToken = () => randomBytes(16).toString("base64url");

/** The person's feed token, made on first use. */
export async function calendarToken(userId: string) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { calendarToken: true } });
  if (u.calendarToken) return u.calendarToken;
  const token = newCalendarToken();
  await db.user.update({ where: { id: userId }, data: { calendarToken: token } });
  return token;
}

export const calendarPath = (token: string) => `/api/calendar/${token}.ics`;

/** Links for the "Add to calendar" buttons. Google takes the feed as a webcal:// URL in ?cid=. */
export function calendarLinks(origin: string, token: string) {
  const https = `${origin}${calendarPath(token)}`;
  const webcal = https.replace(/^https?:\/\//, "webcal://");
  return { https, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` };
}

/** How far back the feed goes. Future jobs are all included. */
const PAST_DAYS = 90;

type FeedJob = Awaited<ReturnType<typeof feedJobs>>[number];

export async function feedJobs(user: { id: string; role: "OWNER" | "WORKER" }) {
  return db.job.findMany({
    where: {
      scheduledAt: { gte: addDays(new Date(), -PAST_DAYS) },
      status: { not: "CANCELED" },
      ...(user.role === "OWNER" ? {} : { assignments: { some: { userId: user.id } } }),
    },
    include: jobInclude,
    orderBy: { scheduledAt: "asc" },
  });
}

// --- iCalendar text (RFC 5545) ---

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 bytes are folded onto continuation lines that start with a space. */
function fold(line: string) {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const localDate = (d: Date) => format(toLocal(d), "yyyyMMdd");

export function eventFor(j: FeedJob, opts: { origin: string; owner: boolean; now: Date }) {
  const start = j.scheduledAt!;
  const services = j.lineItems.map((l) => l.name);
  const vehicles = [...new Map(j.lineItems.filter((l) => l.vehicle).map((l) => [l.vehicle!.id, vehicleLabel(l.vehicle!)])).values()];
  const crew = j.assignments.map((a) => a.user.name);
  const prefix = j.status === "QUOTE" ? "Quote: " : j.status === "COMPLETED" ? "✓ " : "";
  const summary = `${prefix}${j.customer.name}${services[0] ? ` · ${services[0]}${services.length > 1 ? ` +${services.length - 1}` : ""}` : ""}`;
  const link = `${opts.origin}${opts.owner ? "/admin/jobs/" : "/worker/jobs/"}${j.id}`;

  const desc = [
    `Job #${j.number} · ${STATUS_LABEL[j.status]}`,
    services.length ? `Services: ${services.join(", ")}` : "",
    vehicles.length ? `Vehicle: ${vehicles.join("; ")}` : "",
    j.customer.phone ? `Phone: ${j.customer.phone}` : "",
    crew.length ? `Crew: ${crew.join(", ")}` : "Crew: not assigned",
    opts.owner ? `Total: ${money(jobTotals(j).total)}` : "",
    j.customerNotes ? `Customer notes: ${j.customerNotes}` : "",
    j.internalNotes ? `Office notes: ${j.internalNotes}` : "",
    "",
    `Open in the portal: ${link}`,
  ].filter((l, i, a) => l || (i > 0 && a[i - 1] !== "")).join("\n");

  const lines = [
    "BEGIN:VEVENT",
    `UID:job-${j.id}@quickwashct.com`,
    `DTSTAMP:${utc(opts.now)}`,
    `LAST-MODIFIED:${utc(j.updatedAt)}`,
    ...(j.allDay
      ? [`DTSTART;VALUE=DATE:${localDate(start)}`, `DTEND;VALUE=DATE:${format(addDays(toLocal(start), 1), "yyyyMMdd")}`]
      : [`DTSTART:${utc(start)}`, `DTEND:${utc(new Date(start.getTime() + Math.max(j.durationMins, 15) * 60_000))}`]),
    `SUMMARY:${esc(summary)}`,
    j.address ? `LOCATION:${esc(j.address)}` : "",
    `DESCRIPTION:${esc(desc)}`,
    `URL:${link}`,
    `STATUS:${j.status === "QUOTE" ? "TENTATIVE" : "CONFIRMED"}`,
    "TRANSP:OPAQUE",
    "END:VEVENT",
  ].filter(Boolean);
  return lines.map(fold).join("\r\n");
}

export function buildCalendar(jobs: FeedJob[], opts: { origin: string; owner: boolean; name: string }) {
  const now = new Date();
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Quickwash//Portal//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    fold(`X-WR-CALNAME:${esc(opts.name)}`),
    "X-WR-TIMEZONE:America/New_York",
    // Apple Calendar and Outlook honor these; Google refreshes on its own schedule (every several hours).
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...jobs.filter((j) => j.scheduledAt).map((j) => eventFor(j, { ...opts, now })),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
