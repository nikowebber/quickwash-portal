import { getSettings } from "@/lib/settings";
import { db } from "./db";
import { fromLocal } from "./format";

/** Open start times (minutes after midnight, NY time) on a given day for a job of `duration` minutes. */
export async function openSlots(date: string, duration: number) {
  const st = await getSettings();
  const dow = new Date(date + "T12:00:00Z").getUTCDay();
  if (!st.openDays.split(",").map(Number).includes(dow)) return [];

  const dayStart = fromLocal(date, 0);
  const dayEnd = fromLocal(date, 24 * 60);
  const jobs = await db.job.findMany({
    where: { scheduledAt: { gte: dayStart, lt: dayEnd }, status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
    select: { scheduledAt: true, durationMins: true },
  });
  const busy = jobs.map((j) => {
    const start = (j.scheduledAt!.getTime() - dayStart.getTime()) / 60000;
    return [start - st.bufferMins, start + j.durationMins + st.bufferMins] as const;
  });

  const now = Date.now() + 2 * 3600 * 1000; // need 2h notice
  const out: number[] = [];
  for (let m = st.openHour * 60; m + duration <= st.closeHour * 60; m += st.slotMins) {
    if (fromLocal(date, m).getTime() < now) continue;
    if (busy.some(([a, b]) => m < b && m + duration > a)) continue;
    out.push(m);
  }
  return out;
}

