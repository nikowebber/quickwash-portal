"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { onAppointmentConfirmed } from "@/lib/notify";
import { getSettings } from "@/lib/settings";

/** The customer's Confirm button. No login: the hard-to-guess token in the link is the key. */
export async function confirmAppointment(fd: FormData) {
  const token = String(fd.get("token") ?? "");
  if (!/^[\w-]{16,64}$/.test(token)) return;
  const st = await getSettings();
  if (!st.confirmOn) return;
  // Only an upcoming, still-scheduled appointment that isn't confirmed yet (so a double tap alerts once).
  const r = await db.job.updateMany({
    where: { confirmToken: token, status: "SCHEDULED", confirmedAt: null, scheduledAt: { not: null } },
    data: { confirmedAt: new Date() },
  });
  if (r.count) {
    const job = await db.job.findUnique({ where: { confirmToken: token }, select: { id: true } });
    if (job) {
      after(() => onAppointmentConfirmed(job.id));
      revalidatePath(`/admin/jobs/${job.id}`);
    }
  }
  revalidatePath(`/a/${token}`);
}
