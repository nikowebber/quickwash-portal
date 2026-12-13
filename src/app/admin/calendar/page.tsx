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



// Solid blocks like Urable: green done, yellow in progress, blue booked, grey quote. Booking requests are dashed until approved.
const COLORS = {
  REQUESTED: "bg-white text-black outline-2 -outline-offset-2 outline-dashed outline-[#3a87de]",
  QUOTE: "bg-[#d5d7dc] text-black",
  SCHEDULED: "bg-[#9cc4f5] text-black",
  IN_PROGRESS: "bg-[#ffd84d] text-black",
  COMPLETED: "bg-[#66d76e] text-black",
  CANCELED: "bg-[#f3c1c1] text-black/60 line-through",
} as const;

type CalJob = Awaited<ReturnType<typeof loadJobs>>[number];

function loadJobs(from: Date, to: Date, crew?: string) {
  return db.job.findMany({
    where: { scheduledAt: { gte: from, lt: to }, ...(crew ? { assignments: { some: { userId: crew } } } : {}) },
    include: jobInclude,
    orderBy: { scheduledAt: "asc" },
  });
}

/** "140 - 2019 VW Atlas Black/Black, 2023 Honda CRV Black/Grey", like Urable's block title. */
function blockTitle(j: CalJob) {
  const cars = [...new Set(j.lineItems.map((l) => l.vehicle && [l.vehicle.year, l.vehicle.make, l.vehicle.model, l.vehicle.color].filter(Boolean).join(" ")).filter(Boolean))];
  return `${j.number} - ${cars.join(", ") || j.lineItems[0]?.name || "Job"}`;
}

/** Side-by-side lanes for jobs that overlap, so one block never hides another. */
function lanes(list: CalJob[]) {
  const out = new Map<string, { lane: number; of: number }>();
  const span = (j: CalJob) => { const a = j.scheduledAt!.getTime(); return [a, a + (j.allDay ? 30 : j.durationMins) * 60000]; };
  let group: CalJob[] = [], ends: number[] = [], groupEnd = 0;
  const close = () => { group.forEach((j) => (out.get(j.id)!.of = ends.length)); group = []; ends = []; };
  for (const j of list) {
    const [a, b] = span(j);
    if (a >= groupEnd) close();
    let lane = ends.findIndex((e) => e <= a);
    if (lane < 0) { lane = ends.length; ends.push(b); } else ends[lane] = b;
    out.set(j.id, { lane, of: 1 });
    group.push(j);
    groupEnd = Math.max(a >= groupEnd ? 0 : groupEnd, b);
  }
  close();
  return out;
}

const hm = (d: Date) => format(d, "h:mm a").toLowerCase();

function JobBlock({ j, big, showDue }: { j: CalJob; big: boolean; showDue: boolean }) {
  const t = toLocal(j.scheduledAt!);
  const end = new Date(t.getTime() + j.durationMins * 60000);
  const where = j.address?.split(",")[0];
  const av = big ? "h-7 w-7 text-xs" : "h-5 w-5 text-[10px]";
  return (
    <>
      <div className={`font-bold ${big ? "text-[15px]" : ""}`}>{blockTitle(j)}</div>
      <div className="mt-0.5 flex items-center gap-1"><Icon name="pin" className={`${big ? "h-4 w-4" : "h-3 w-3"} shrink-0`} />{where && <span className="truncate">{where}</span>}</div>
      <div className="mt-0.5 truncate">{j.customer.name}</div>
      {showDue && <div><b>{money(jobTotals(j).due)}</b> due</div>}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {j.assignments.map((a) => <span key={a.userId} title={a.user.name} className={`flex ${av} items-center justify-center rounded-full font-bold text-white ring-1 ring-white/70`} style={{ background: a.user.color }}>{a.user.name.slice(0, 1)}</span>)}
        <Icon name="userplus" className={big ? "h-6 w-6" : "h-4 w-4"} />
      </div>
      <div className="mt-1">{j.allDay ? "All day" : `${hm(t)} - ${hm(end)}`}</div>
    </>
  );
}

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
  const PX = view === "day" ? 96 : 64; // px per hour
  const startH = Math.min(st.openHour, 7), endH = Math.max(st.closeHour + 1, 19);

  const [jobs, workers] = await Promise.all([
    loadJobs(from, to, crew),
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
                    {(() => { const L = lanes(dayJobs); return dayJobs.map((j) => {
                      const { lane, of } = L.get(j.id)!;
                      const t = toLocal(j.scheduledAt!);
                      const top = j.allDay ? 0 : Math.max(0, (t.getHours() + t.getMinutes() / 60 - startH) * PX);
                      const h = j.allDay ? 28 : Math.max(30, (j.durationMins / 60) * PX - 2);
                      return (
                        <Link key={j.id} href={`/admin/jobs/${j.id}`} className={`absolute overflow-hidden rounded-md p-1.5 leading-snug hover:z-10 hover:shadow-md ${view === "day" ? "p-2.5 text-sm" : "text-[11px]"} ${COLORS[j.status]}`} style={{ top, height: h, left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)` }}>
                          <JobBlock j={j} big={view === "day"} showDue={!st.hideRevenue} />
                        </Link>
                      );
                    }); })()}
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
