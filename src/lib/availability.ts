import { addDays, format } from "date-fns";
import { getSettings } from "@/lib/settings";
import { db } from "./db";
import { fromLocal, localDay } from "./format";

type St = { bookingHours: string; openDays: string; openHour: number; closeHour: number };
/** Open/close minutes for one weekday, or null when closed. */
export type DayHours = [number, number] | null;

/** Online booking hours for Sun..Sat. Falls back to the old single range when never set. */
export function weekHours(st: St): DayHours[] {
  if (st.bookingHours) {
    try {
      const h = JSON.parse(st.bookingHours) as Record<string, [number, number]>;
      return Array.from({ length: 7 }, (_, d) => (h[d] && h[d][1] > h[d][0] ? [h[d][0], h[d][1]] : null));
    } catch { /* fall through */ }
  }
  const open = st.openDays.split(",").filter(Boolean).map(Number);
  return Array.from({ length: 7 }, (_, d) => (open.includes(d) ? [st.openHour * 60, st.closeHour * 60] : null));
}

const dow = (date: string) => new Date(date + "T12:00:00Z").getUTCDay();

export type Span = [number, number];
type Block = { kind: "EVENT" | "OPEN" | "CLOSED"; start: Date; end: Date };

/** Minutes after local midnight that a block covers on `date`, clamped to the day; null when it misses the day. */
export function spanOn(date: string, b: { start: Date; end: Date }): Span | null {
  const d0 = fromLocal(date, 0).getTime();
  const a = Math.max(0, (b.start.getTime() - d0) / 60000), z = Math.min(24 * 60, (b.end.getTime() - d0) / 60000);
  return z > a ? [a, z] : null;
}

function merge(list: Span[]): Span[] {
  const out: Span[] = [];
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

function minus(list: Span[], cut: Span[]): Span[] {
  let out = list;
  for (const [ca, cb] of cut) out = out.flatMap(([a, b]): Span[] => (cb <= a || ca >= b ? [[a, b]] : [...(ca > a ? [[a, ca] as Span] : []), ...(cb < b ? [[cb, b] as Span] : [])]));
  return out;
}

/** Bookable spans for one day: weekly hours (unless the whole day is blocked), plus Open times from the calendar, minus Closed times. */
export function openSpans(date: string, hours: DayHours[], dayBlocked: boolean, blocks: Block[]): Span[] {
  const on = (k: Block["kind"]) => blocks.filter((b) => b.kind === k).map((b) => spanOn(date, b)).filter((x): x is Span => Boolean(x));
  const base: Span[] = !dayBlocked && hours[dow(date)] ? [hours[dow(date)]!] : [];
  return minus(merge([...base, ...on("OPEN")]), on("CLOSED"));
}

/** Calendar blocks touching the local dates from..to (inclusive). */
export function loadBlocks(from: string, to: string) {
  return db.calendarBlock.findMany({ where: { start: { lt: fromLocal(to, 24 * 60) }, end: { gt: fromLocal(from, 0) } }, orderBy: { start: "asc" } });
}

export async function blockedSet(from: string, to: string) {
  const blocks = await db.bookingBlock.findMany({ where: { end: { gte: from }, start: { lte: to } } });
  return (date: string) => blocks.some((b) => b.start <= date && date <= b.end);
}

/** Days customers can pick: open, not blocked, inside the booking window, and not past the notice cutoff. */
export async function bookableDays() {
  const st = await getSettings();
  if (!st.bookingOn) return [];
  const hours = weekHours(st);
  const today = localDay();
  const base = new Date(today + "T12:00:00");
  const all = Array.from({ length: st.bookingDaysOut + 1 }, (_, i) => format(addDays(base, i), "yyyy-MM-dd"));
  const [blocked, blocks] = await Promise.all([blockedSet(all[0], all[all.length - 1]), loadBlocks(all[0], all[all.length - 1])]);
  const earliest = Date.now() + st.minNoticeHours * 3600 * 1000;
  return all.filter((d) => openSpans(d, hours, blocked(d), blocks).some(([, z]) => fromLocal(d, z).getTime() > earliest));
}

/** Open start times (minutes after midnight, NY time) on a given day for a job of `duration` minutes. */
export async function openSlots(date: string, duration: number) {
  const st = await getSettings();
  if (!st.bookingOn) return [];
  const today = localDay();
  const last = format(addDays(new Date(today + "T12:00:00"), st.bookingDaysOut), "yyyy-MM-dd");
  if (date < today || date > last) return [];
  const [blocked, blocks] = await Promise.all([blockedSet(date, date), loadBlocks(date, date)]);
  const spans = openSpans(date, weekHours(st), blocked(date), blocks);
  if (!spans.length) return [];

  const dayStart = fromLocal(date, 0);
  const dayEnd = fromLocal(date, 24 * 60);
  // Requests hold their time too, so two people can't ask for the same slot.
  const jobs = await db.job.findMany({
    where: { scheduledAt: { gte: dayStart, lt: dayEnd }, status: { in: ["REQUESTED", "SCHEDULED", "IN_PROGRESS"] } },
    select: { scheduledAt: true, durationMins: true },
  });
  const busy = jobs.map((j) => {
    const start = (j.scheduledAt!.getTime() - dayStart.getTime()) / 60000;
    return [start - st.bufferMins, start + j.durationMins + st.bufferMins] as const;
  });
  // Events on the calendar take the crew away, so nothing books over them.
  const events = blocks.filter((b) => b.kind === "EVENT").map((b) => spanOn(date, b)).filter((x): x is Span => Boolean(x));

  const earliest = Date.now() + st.minNoticeHours * 3600 * 1000;
  const max = Math.max(1, st.maxPerSlot);
  const out: number[] = [];
  for (const [a, z] of spans) {
    for (let m = Math.ceil(a / 5) * 5; m + duration <= z; m += Math.max(5, st.slotMins)) {
      if (fromLocal(date, m).getTime() < earliest) continue;
      if (events.some(([ea, eb]) => m < eb && m + duration > ea)) continue;
      if (busy.filter(([x, y]) => m < y && m + duration > x).length >= max) continue;
      out.push(m);
    }
  }
  return [...new Set(out)].sort((x, y) => x - y);
}
