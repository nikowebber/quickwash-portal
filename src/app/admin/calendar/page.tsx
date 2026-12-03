import Link from "next/link";
import { addDays, format } from "date-fns";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { fromLocal, localDay, money, toLocal } from "@/lib/format";
import { jobInclude, jobTotals } from "@/lib/jobs";
import { Icon } from "@/components/Icon";
import { StatusChip } from "@/components/StatusChip";
import { jobTitle } from "@/components/JobCard";

export const dynamic = "force-dynamic";

const PX = 56; // px per hour

const COLORS = {
  QUOTE: "bg-slate-100 border-[#92949c] text-ink",
  SCHEDULED: "bg-[#e3edfb] border-brand text-ink",
  IN_PROGRESS: "bg-[#fff6d6] border-[#ffc409] text-ink",
  COMPLETED: "bg-[#e3f9ec] border-[#2dd36f] text-ink",
  CANCELED: "bg-rose-50 border-rose-400 text-rose-700 line-through",
} as const;

const VIEWS = [["agenda", "Agenda"], ["week", "Week"], ["day", "Day"]] as const;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ d?: string; crew?: string; v?: string }> }) {
  const sp = await searchParams;
  const st = await getSettings();
  const view = (["agenda", "week", "day"].includes(sp.v ?? "") ? sp.v : st.calDefaultView) as "agenda" | "week" | "day";
  const crew = sp.crew;
  const anchor = new Date((sp.d ?? localDay()) + "T12:00:00");
  const weekStart = addDays(anchor, -((anchor.getDay() - st.weekStartsOn + 7) % 7));
  const days = view === "day" ? [anchor] : Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const iso = (x: Date) => format(x, "yyyy-MM-dd");
  const from = fromLocal(iso(days[0]), 0);
  const to = fromLocal(iso(addDays(days[days.length - 1], 1)), 0);
  const startH = Math.min(st.openHour, 7), endH = Math.max(st.closeHour + 1, 19);

  const [jobs, workers] = await Promise.all([
    db.job.findMany({
      where: { scheduledAt: { gte: from, lt: to }, ...(crew ? { assignments: { some: { userId: crew } } } : {}) },
      include: jobInclude,
      orderBy: { scheduledAt: "asc" },
    }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const total = jobs.filter((j) => j.status !== "CANCELED").reduce((s, j) => s + jobTotals(j).total, 0);
  const today = localDay();
  const step = view === "day" ? 1 : 7;
  const q = (o: { d?: Date; v?: string }) => {
    const p = new URLSearchParams();
    p.set("d", iso(o.d ?? anchor));
    p.set("v", o.v ?? view);
    if (crew) p.set("crew", crew);
    return `/admin/calendar?${p}`;
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3 sm:px-4">
        <h1 className="mr-auto text-xl font-bold text-ink sm:text-2xl">{format(days[0], "MMMM yyyy")}</h1>
        <div className="flex overflow-hidden rounded bg-[#f4f5f8] p-0.5 text-sm">
          {VIEWS.map(([k, l]) => <Link key={k} href={q({ v: k })} className={`rounded px-3 py-1.5 ${view === k ? "bg-white font-medium shadow" : "text-slate-600"}`}>{l}</Link>)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
        <Link href={q({ d: addDays(anchor, -step) })} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Previous"><Icon name="back" /></Link>
        <Link href={`/admin/calendar?v=${view}${crew ? `&crew=${crew}` : ""}`} className="px-1 text-sm font-bold uppercase tracking-wide">Today</Link>
        <Link href={q({ d: addDays(anchor, step) })} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Next"><Icon name="chevron" /></Link>
        <details className="relative">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded px-3 py-1.5 text-sm shadow-[0_1px_3px_rgba(0,0,0,0.2)]">Assigned: {workers.find((w) => w.id === crew)?.name.split(" ")[0] ?? "All"} <Icon name="caret" className="h-4 w-4" /></summary>
          <div className="absolute left-0 top-10 z-30 w-52 overflow-hidden rounded-md bg-white shadow-xl ring-1 ring-black/5">
            <Link href={`/admin/calendar?d=${iso(anchor)}&v=${view}`} className="block border-b border-slate-100 px-4 py-2.5 text-sm hover:bg-slate-50">All</Link>
            {workers.map((w) => <Link key={w.id} href={`/admin/calendar?d=${iso(anchor)}&v=${view}&crew=${w.id}`} className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-sm last:border-0 hover:bg-slate-50"><span className="h-2.5 w-2.5 rounded-full" style={{ background: w.color }} />{w.name}</Link>)}
          </div>
        </details>
        {!st.hideRevenue && (
          <div className="ml-auto text-right text-xs text-[#92949c]">
            {format(days[0], "MMM d")}{days.length > 1 && ` - ${format(days[days.length - 1], "MMM d")}`}
            <div className="text-base font-bold text-[#2dd36f]">{money(total)}</div>
          </div>
        )}
      </div>

      {view === "agenda" ? (
        <div className="border-t border-slate-200">
          {days.map((x) => {
            const dayJobs = jobs.filter((j) => localDay(j.scheduledAt!) === iso(x));
            return (
              <div key={iso(x)}>
                <div className={`border-b border-slate-200 px-4 py-2 text-sm font-medium ${iso(x) === today ? "bg-brand text-white" : "bg-[#f4f5f8] text-ink"}`}>{format(x, "EEEE, MMMM d")}</div>
                {dayJobs.map((j) => (
                  <Link key={j.id} href={`/admin/jobs/${j.id}`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 hover:bg-slate-50">
                    <span className="w-16 shrink-0 text-sm text-[#92949c]">{j.allDay ? "All day" : format(toLocal(j.scheduledAt!), "h:mm a")}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-[15px]">{jobTitle(j)}</span><span className="block truncate text-sm text-[#92949c]">{j.customer.name}{j.assignments.length ? ` · ${j.assignments.map((a) => a.user.name.split(" ")[0]).join(", ")}` : ""}</span></span>
                    <StatusChip status={j.status} />
                  </Link>
                ))}
                {!dayJobs.length && <div className="border-b border-slate-100 px-4 py-2.5 text-sm text-[#92949c]">No jobs</div>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto border-t border-slate-200">
          <div style={{ minWidth: days.length > 1 ? 640 : undefined }}>
            <div className="sticky top-0 z-10 grid border-b border-slate-200 bg-white" style={{ gridTemplateColumns: `52px repeat(${days.length}, 1fr)` }}>
              <div />
              {days.map((x) => (
                <Link key={iso(x)} href={q({ d: x, v: "day" })} className="py-2 text-center">
                  <div className="text-[11px] font-medium uppercase text-[#92949c]">{format(x, "EEE")}</div>
                  <div className={`mx-auto mt-0.5 flex h-9 w-9 items-center justify-center rounded-full text-xl ${iso(x) === today ? "bg-brand text-white" : "text-ink"}`}>{format(x, "d")}</div>
                </Link>
              ))}
            </div>
            <div className="grid" style={{ gridTemplateColumns: `52px repeat(${days.length}, 1fr)`, height: (endH - startH) * PX }}>
              <div className="relative">
                {Array.from({ length: endH - startH }, (_, i) => (
                  <div key={i} className="absolute right-2 -translate-y-1/2 text-[11px] text-[#92949c]" style={{ top: i * PX }}>{i === 0 ? "" : format(new Date(2000, 0, 1, startH + i), "h a").toLowerCase()}</div>
                ))}
              </div>
              {days.map((x) => {
                const dayJobs = jobs.filter((j) => localDay(j.scheduledAt!) === iso(x));
                return (
                  <div key={iso(x)} className="relative overflow-hidden border-l border-slate-200" style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${PX - 1}px, #e5e7eb ${PX - 1}px, #e5e7eb ${PX}px)` }}>
                    {dayJobs.map((j) => {
                      const t = toLocal(j.scheduledAt!);
                      const top = j.allDay ? 0 : Math.max(0, (t.getHours() + t.getMinutes() / 60 - startH) * PX);
                      const h = j.allDay ? 28 : Math.max(30, (j.durationMins / 60) * PX - 2);
                      return (
                        <Link key={j.id} href={`/admin/jobs/${j.id}`} className={`absolute inset-x-0.5 overflow-hidden rounded border-l-4 px-1.5 py-1 text-[11px] leading-tight shadow-sm hover:z-10 hover:shadow-md ${COLORS[j.status]}`} style={{ top, height: h }}>
                          {j.tags.length > 0 && <div className="absolute inset-x-0 top-0 flex h-1">{j.tags.map((tg) => <span key={tg.id} className="flex-1" style={{ background: tg.color }} />)}</div>}
                          <div className="font-bold">{j.allDay ? "All day" : format(t, "h:mm")} {jobTitle(j)}</div>
                          <div className="truncate">{j.customer.name}</div>
                          <div className="truncate opacity-70">{j.assignments.map((a) => a.user.name.split(" ")[0]).join(", ")}</div>
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
