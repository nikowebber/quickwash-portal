import Link from "next/link";
import { addDays, format } from "date-fns";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { fromLocal, localDay, money, toLocal } from "@/lib/format";
import { jobInclude, jobTotals } from "@/lib/jobs";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { StatusChip } from "@/components/StatusChip";
import { jobTitle } from "@/components/JobCard";
import { blockedSet, loadBlocks, openSpans, spanOn, weekHours, type Span } from "@/lib/availability";
import { AddButton, BlockButton, CalendarEditor, HoursButton, TimeGrid, type BlockDraft } from "./CalendarEditor";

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

/** Side-by-side lanes for blocks that overlap, so one never hides another. Items are [id, start, end] sorted by start. */
function lanes(list: [string, number, number][]) {
  const out = new Map<string, { lane: number; of: number }>();
  let group: string[] = [], ends: number[] = [], groupEnd = 0;
  const close = () => { group.forEach((id) => (out.get(id)!.of = ends.length)); group = []; ends = []; };
  for (const [id, a, b] of list) {
    if (a >= groupEnd) close();
    let lane = ends.findIndex((e) => e <= a);
    if (lane < 0) { lane = ends.length; ends.push(b); } else ends[lane] = b;
    out.set(id, { lane, of: 1 });
    group.push(id);
    groupEnd = Math.max(a >= groupEnd ? 0 : groupEnd, b);
  }
  close();
  return out;
}

const mins = (d: Date) => { const t = toLocal(d); return t.getHours() * 60 + t.getMinutes(); };
const hmm = (m: number) => format(new Date(2000, 0, 1, 0, m), "h:mm a").toLowerCase();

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
        {j.assignments.map((a) => <Avatar key={a.userId} user={a.user} className={`${av} ring-1 ring-white/70`} />)}
        <Icon name="userplus" className={big ? "h-6 w-6" : "h-4 w-4"} />
      </div>
      <div className="mt-1">{j.allDay ? "All day" : `${hm(t)} - ${hm(end)}`}</div>
    </>
  );
}

const BLOCK_DOT = { EVENT: "bg-[#b9a6f2]", OPEN: "bg-[#dff5e1] ring-1 ring-[#66d76e]", CLOSED: "bg-slate-300" } as const;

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

  const [jobs, workers, blocks, blocked] = await Promise.all([
    loadJobs(from, to, crew),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    loadBlocks(iso(days[0]), iso(days[days.length - 1])),
    blockedSet(iso(days[0]), iso(days[days.length - 1])),
  ]);
  const hours = weekHours(st);
  const open = new Map(days.map((x) => [iso(x), openSpans(iso(x), hours, blocked(iso(x)), blocks)]));
  // Grid runs 7am-7pm at least, stretched to fit open hours and anything on the calendar.
  const edges = [...[...open.values()].flat(), ...blocks.filter((b) => !b.allDay).flatMap((b) => days.map((x) => spanOn(iso(x), b)).filter((v): v is Span => Boolean(v)))];
  const startH = Math.max(0, Math.min(st.openHour, 7, ...edges.map(([a]) => Math.floor(a / 60))));
  const endH = Math.min(24, Math.max(st.closeHour + 1, 19, ...edges.map(([, z]) => Math.ceil(z / 60))));
  const draft = (b: (typeof blocks)[number]): BlockDraft => {
    const date = localDay(b.start);
    const [a, z] = spanOn(date, b) ?? [0, 0];
    return { id: b.id, kind: b.kind, title: b.title ?? undefined, note: b.note ?? undefined, date, from: a, to: z, allDay: b.allDay, series: Boolean(b.seriesId) };
  };
  const label = (b: (typeof blocks)[number]) => (b.kind === "EVENT" ? b.title || "Event" : b.kind === "OPEN" ? "Bookable" : "Closed");
  const timeRange = (b: (typeof blocks)[number]) => (b.allDay ? "All day" : `${hmm(mins(b.start))} - ${hmm(mins(b.end))}`);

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
    <CalendarEditor hours={hours} weekStartsOn={st.weekStartsOn}>
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3 sm:px-4">
        <h1 className="mr-auto text-xl font-bold text-ink sm:text-2xl">{format(days[0], "MMMM yyyy")}</h1>
        <HoursButton />
        <AddButton date={days.some((x) => iso(x) === today) ? today : iso(view === "day" ? anchor : days[0])} />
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
            const day = iso(x);
            const dayJobs = jobs.filter((j) => localDay(j.scheduledAt!) === day);
            const dayBlocks = blocks.filter((b) => spanOn(day, b));
            const spans = open.get(day)!;
            const rows = [
              ...dayJobs.map((j) => ({ at: j.allDay ? -1 : mins(j.scheduledAt!), el: (
                <Link key={j.id} href={`/admin/jobs/${j.id}`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 hover:bg-slate-50">
                  <span className="w-16 shrink-0 text-sm text-[#92949c]">{j.allDay ? "All day" : format(toLocal(j.scheduledAt!), "h:mm a")}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px]">{jobTitle(j)}</span><span className="block truncate text-sm text-[#92949c]">{j.customer.name}{j.assignments.length ? ` · ${j.assignments.map((a) => a.user.name.split(" ")[0]).join(", ")}` : ""}</span></span>
                  <StatusChip status={j.status} />
                </Link>
              ) })),
              ...dayBlocks.map((b) => ({ at: b.allDay ? -1 : spanOn(day, b)![0], el: (
                <BlockButton key={b.id} b={draft(b)} className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="w-16 shrink-0 text-sm text-[#92949c]">{b.allDay ? "All day" : format(toLocal(b.start), "h:mm a")}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px]">{label(b)}</span><span className="block truncate text-sm text-[#92949c]">{timeRange(b)}{b.note ? ` · ${b.note}` : ""}</span></span>
                  <span className={`h-3 w-3 shrink-0 rounded-sm ${BLOCK_DOT[b.kind]}`} />
                </BlockButton>
              ) })),
            ].sort((a, b) => a.at - b.at);
            return (
              <div key={day}>
                <div className={`flex justify-between gap-2 border-b border-slate-200 px-4 py-2 text-sm font-medium ${day === today ? "bg-brand text-white" : "bg-[#f4f5f8] text-ink"}`}>
                  <span>{format(x, "EEEE, MMMM d")}</span>
                  <span className={`font-normal ${day === today ? "text-white/80" : "text-[#92949c]"}`}>{spans.length ? spans.map(([a, z]) => `${hmm(a)} - ${hmm(z)}`).join(", ") : "Closed"}</span>
                </div>
                {rows.map((r) => r.el)}
                {!rows.length && <div className="border-b border-slate-100 px-4 py-2.5 text-sm text-[#92949c]">No jobs</div>}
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
            <TimeGrid startH={startH} px={PX} className="grid" style={{ gridTemplateColumns: `52px repeat(${days.length}, 1fr)`, height: (endH - startH) * PX }}>
              <div className="relative">
                {Array.from({ length: endH - startH }, (_, i) => (
                  <div key={i} className="absolute right-2 -translate-y-1/2 text-[11px] text-[#92949c]" style={{ top: i * PX }}>{i === 0 ? "" : format(new Date(2000, 0, 1, startH + i), "h a").toLowerCase()}</div>
                ))}
              </div>
              {days.map((x) => {
                const day = iso(x);
                const dayJobs = jobs.filter((j) => localDay(j.scheduledAt!) === day);
                const dayBlocks = blocks.filter((b) => spanOn(day, b));
                const events = dayBlocks.filter((b) => b.kind === "EVENT");
                const overrides = dayBlocks.filter((b) => b.kind !== "EVENT");
                const y = (m: number) => (m / 60 - startH) * PX;
                // Grey out the hours customers can't book.
                const closed: Span[] = [];
                let cur = startH * 60;
                for (const [a, z] of open.get(day)!) { if (a > cur) closed.push([cur, a]); cur = Math.max(cur, z); }
                if (cur < endH * 60) closed.push([cur, endH * 60]);
                const items: [string, number, number][] = [
                  ...dayJobs.map((j): [string, number, number] => { const a = j.allDay ? startH * 60 : mins(j.scheduledAt!); return [j.id, a, a + (j.allDay ? 30 : j.durationMins)]; }),
                  ...events.map((b): [string, number, number] => { const [a, z] = b.allDay ? [startH * 60, startH * 60 + 30] : spanOn(day, b)!; return [b.id, a, z]; }),
                ].sort((a, b) => a[1] - b[1]);
                const L = lanes(items);
                const pos = (id: string, top: number, h: number) => { const { lane, of } = L.get(id)!; return { top, height: h, left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)` }; };
                return (
                  <div key={day} data-day={day} className="relative overflow-hidden border-l border-slate-200" style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${PX - 1}px, #e5e7eb ${PX - 1}px, #e5e7eb ${PX}px)` }}>
                    {closed.map(([a, z]) => <div key={a} className="pointer-events-none absolute inset-x-0 bg-[repeating-linear-gradient(135deg,#eef0f3_0,#eef0f3_6px,#f7f8fa_6px,#f7f8fa_12px)]" style={{ top: y(a), height: y(z) - y(a) }} />)}
                    {overrides.map((b) => {
                      const [a, z] = spanOn(day, b)!;
                      const top = Math.max(0, y(a)), h = Math.max(20, y(Math.min(z, endH * 60)) - top);
                      const isOpen = b.kind === "OPEN";
                      const data = JSON.stringify(draft(b));
                      return (
                        <div key={b.id} data-shape className={`pointer-events-none absolute inset-x-0 border-l-4 ${isOpen ? "border-[#66d76e] bg-[#66d76e]/15" : "border-slate-500 bg-[repeating-linear-gradient(135deg,#e2e5ea_0,#e2e5ea_6px,#f1f3f6_6px,#f1f3f6_12px)]"}`} style={{ top, height: h }}>
                          <div data-block={data} role="button" tabIndex={0} className={`pointer-events-auto flex cursor-pointer items-baseline gap-1 truncate px-1.5 py-0.5 font-semibold leading-4 ${view === "day" ? "text-xs" : "text-[10px]"} ${isOpen ? "bg-[#66d76e] text-black" : "bg-slate-500 text-white"}`}>
                            {label(b)}<span className="truncate font-normal opacity-80">{b.allDay ? "" : timeRange(b)}</span>
                          </div>
                          {!b.allDay && <div data-block={data} data-resize className="pointer-events-auto absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" />}
                        </div>
                      );
                    })}
                    {events.map((b) => {
                      const [a, z] = b.allDay ? [startH * 60, startH * 60 + 28 * 60 / PX] : spanOn(day, b)!;
                      const top = Math.max(0, y(a)), h = Math.max(22, y(z) - top - 2);
                      return (
                        <div key={b.id} data-shape data-block={JSON.stringify(draft(b))} role="button" tabIndex={0} className={`group absolute cursor-pointer overflow-hidden rounded-md bg-[#b9a6f2] text-left leading-snug text-black hover:z-10 hover:shadow-md ${view === "day" ? "p-2 text-sm" : "px-1.5 py-1 text-[11px]"}`} style={pos(b.id, top, h)}>
                          <div className="truncate font-bold">{label(b)}</div>
                          <div className="truncate">{timeRange(b)}</div>
                          {b.note && <div className="truncate">{b.note}</div>}
                          {!b.allDay && <div data-block={JSON.stringify(draft(b))} data-resize className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" />}
                        </div>
                      );
                    })}
                    {dayJobs.map((j) => {
                      const t = toLocal(j.scheduledAt!);
                      const top = j.allDay ? 0 : Math.max(0, (t.getHours() + t.getMinutes() / 60 - startH) * PX);
                      const h = j.allDay ? 28 : Math.max(30, (j.durationMins / 60) * PX - 2);
                      return (
                        <Link key={j.id} href={`/admin/jobs/${j.id}`} className={`absolute overflow-hidden rounded-md p-1.5 leading-snug hover:z-10 hover:shadow-md ${view === "day" ? "p-2.5 text-sm" : "text-[11px]"} ${COLORS[j.status]}`} style={pos(j.id, top, h)}>
                          <JobBlock j={j} big={view === "day"} showDue={!st.hideRevenue} />
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
            </TimeGrid>
          </div>
        </div>
      )}
    </div>
    </CalendarEditor>
  );
}
