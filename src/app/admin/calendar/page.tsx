import Link from "next/link";
import { addDays, format } from "date-fns";
import { db } from "@/lib/db";
import { fromLocal, localDay, money, toLocal } from "@/lib/format";
import { jobInclude, jobTotals } from "@/lib/jobs";

export const dynamic = "force-dynamic";

const START_H = 7, END_H = 20, PX = 52; // px per hour

const COLORS = {
  QUOTE: "bg-slate-100 border-slate-400 text-slate-700",
  SCHEDULED: "bg-brand/15 border-brand text-ink",
  IN_PROGRESS: "bg-gold/30 border-gold-600 text-ink",
  COMPLETED: "bg-emerald-50 border-emerald-500 text-emerald-900",
  CANCELED: "bg-rose-50 border-rose-400 text-rose-700 line-through",
} as const;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ d?: string; crew?: string }> }) {
  const { d, crew } = await searchParams;
  const anchor = new Date((d ?? localDay()) + "T12:00:00");
  const monday = addDays(anchor, -((anchor.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const iso = (x: Date) => format(x, "yyyy-MM-dd");
  const from = fromLocal(iso(days[0]), 0);
  const to = fromLocal(iso(addDays(days[6], 1)), 0);

  const [jobs, workers] = await Promise.all([
    db.job.findMany({
      where: { scheduledAt: { gte: from, lt: to }, ...(crew ? { assignments: { some: { userId: crew } } } : {}) },
      include: jobInclude,
      orderBy: { scheduledAt: "asc" },
    }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const weekTotal = jobs.filter((j) => j.status !== "CANCELED").reduce((s, j) => s + jobTotals(j).total, 0);
  const today = localDay();
  const q = (dd: Date) => `/admin/calendar?d=${iso(dd)}${crew ? `&crew=${crew}` : ""}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-bold text-ink md:text-2xl">{format(monday, "MMMM yyyy")}</h1>
        <Link href={q(addDays(monday, -7))} className="btn-ghost px-3">‹</Link>
        <Link href={`/admin/calendar${crew ? `?crew=${crew}` : ""}`} className="btn-ghost">Today</Link>
        <Link href={q(addDays(monday, 7))} className="btn-ghost px-3">›</Link>
        <form className="flex gap-2">
          <input type="hidden" name="d" value={iso(monday)} />
          <select name="crew" defaultValue={crew ?? ""} className="input w-auto">
            <option value="">Assigned: All</option>
            {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <button className="btn-ghost">Filter</button>
        </form>
        <div className="ml-auto text-right text-sm">
          <div className="text-slate-500">{format(days[0], "MMM d")} – {format(days[6], "MMM d")}</div>
          <div className="font-semibold text-emerald-600">{money(weekTotal)}</div>
        </div>
      </div>

      {/* Desktop week grid */}
      <div className="card hidden overflow-hidden md:block">
        <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-slate-200">
          <div />
          {days.map((x) => (
            <div key={iso(x)} className="py-2 text-center">
              <div className="text-xs font-semibold uppercase text-slate-500">{format(x, "EEE")}</div>
              <div className={`mx-auto mt-0.5 flex h-9 w-9 items-center justify-center rounded-full font-display text-lg font-bold ${iso(x) === today ? "bg-navy text-white" : "text-ink"}`}>{format(x, "d")}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-[56px_repeat(7,1fr)]" style={{ height: (END_H - START_H) * PX }}>
          <div className="relative">
            {Array.from({ length: END_H - START_H }, (_, i) => (
              <div key={i} className="absolute right-2 -translate-y-1/2 text-[11px] text-slate-400" style={{ top: i * PX }}>{i === 0 ? "" : format(new Date(2000, 0, 1, START_H + i), "h a")}</div>
            ))}
          </div>
          {days.map((x) => {
            const dayJobs = jobs.filter((j) => localDay(j.scheduledAt!) === iso(x));
            return (
              <div key={iso(x)} className="relative overflow-hidden border-l border-slate-100" style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${PX - 1}px, #eef2f7 ${PX - 1}px, #eef2f7 ${PX}px)` }}>
                {dayJobs.map((j) => {
                  const t = toLocal(j.scheduledAt!);
                  const top = Math.max(0, (t.getHours() + t.getMinutes() / 60 - START_H) * PX);
                  const h = Math.max(28, (j.durationMins / 60) * PX - 2);
                  const v = j.lineItems.find((l) => l.vehicle)?.vehicle;
                  return (
                    <Link key={j.id} href={`/admin/jobs/${j.id}`} className={`absolute inset-x-1 overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-[11px] leading-tight shadow-sm hover:z-10 hover:shadow ${COLORS[j.status]}`} style={{ top, height: h }}>
                      <div className="font-semibold">{format(t, "h:mm")} {j.customer.name}</div>
                      <div className="truncate opacity-80">{v ? `${v.make} ${v.model}` : j.lineItems[0]?.name}</div>
                      <div className="truncate opacity-70">{j.assignments.map((a) => a.user.name.split(" ")[0]).join(", ")}</div>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile agenda */}
      <div className="space-y-3 md:hidden">
        {days.map((x) => {
          const dayJobs = jobs.filter((j) => localDay(j.scheduledAt!) === iso(x));
          return (
            <div key={iso(x)} className="card overflow-hidden">
              <div className={`px-4 py-2 text-sm font-semibold ${iso(x) === today ? "bg-navy text-white" : "bg-slate-50 text-ink"}`}>{format(x, "EEEE, MMM d")}</div>
              {dayJobs.length ? dayJobs.map((j) => (
                <Link key={j.id} href={`/admin/jobs/${j.id}`} className="flex gap-3 border-t border-slate-100 px-4 py-2 text-sm">
                  <span className="w-16 text-slate-500">{format(toLocal(j.scheduledAt!), "h:mm a")}</span>
                  <span className="flex-1 font-medium">{j.customer.name}<span className="block text-xs font-normal text-slate-500">{j.lineItems[0]?.name}</span></span>
                </Link>
              )) : <div className="px-4 py-2 text-sm text-slate-400">Open</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
