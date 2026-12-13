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

async function blockedSet(from: string, to: string) {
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
  const blocked = await blockedSet(all[0], all[all.length - 1]);
  const earliest = Date.now() + st.minNoticeHours * 3600 * 1000;
  return all.filter((d) => {
    const h = hours[dow(d)];
    return h && !blocked(d) && fromLocal(d, h[1]).getTime() > earliest;
  });
}

/** Open start times (minutes after midnight, NY time) on a given day for a job of `duration` minutes. */
export async function openSlots(date: string, duration: number) {
  const st = await getSettings();
  if (!st.bookingOn) return [];
  const h = weekHours(st)[dow(date)];
  if (!h) return [];
  const today = localDay();
  const last = format(addDays(new Date(today + "T12:00:00"), st.bookingDaysOut), "yyyy-MM-dd");
  if (date < today || date > last) return [];
  if ((await blockedSet(date, date))(date)) return [];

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

  const earliest = Date.now() + st.minNoticeHours * 3600 * 1000;
  const max = Math.max(1, st.maxPerSlot);
  const out: number[] = [];
  for (let m = h[0]; m + duration <= h[1]; m += Math.max(5, st.slotMins)) {
    if (fromLocal(date, m).getTime() < earliest) continue;
    if (busy.filter(([a, b]) => m < b && m + duration > a).length >= max) continue;
    out.push(m);
  }
  return out;
}
