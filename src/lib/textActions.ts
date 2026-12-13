"use server";
import { revalidatePath } from "next/cache";
import { requireOwner, requireUser } from "./auth";
import { db } from "./db";
import { jobInclude } from "./jobs";
import type { TemplateKey } from "./messages";
import { jobText } from "./notify";
import { reminderFor } from "./reminders";
import { sendText } from "./sms";

const KIND: Partial<Record<TemplateKey, string>> = {
  onMyWay: "onMyWay", reminder: "reminder", invoice: "invoice", msgScheduled: "scheduled",
  msgCompleted: "completed", msgReview: "review", msgCanceled: "canceled", msgReady: "ready", msgRequested: "requested", msgDeclined: "declined",
};

/** Send one of the job's template texts from the business number (the Send buttons on a job). */
export async function sendJobText(jobId: string, key: TemplateKey) {
  const s = await requireUser();
  const j = await db.job.findUniqueOrThrow({ where: { id: jobId }, include: jobInclude });
  if (s.role !== "OWNER" && !j.assignments.some((a) => a.userId === s.uid)) return { ok: false, error: "Not your job." };
  const r = await sendText({
    to: j.customer.phone, body: await jobText(j, key), kind: KIND[key] ?? "custom",
    customerId: j.customerId, jobId, sentById: s.uid,
  });
  if (key === "onMyWay" && r.ok) await db.job.update({ where: { id: jobId }, data: { onMyWayAt: new Date() } });
  revalidatePath(`/admin/jobs/${jobId}`);
  revalidatePath(`/admin/customers/${j.customerId}`);
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** Free-typed text from the customer's Texts tab. */
export async function sendCustomerText(fd: FormData) {
  const s = await requireOwner();
  const customerId = String(fd.get("customerId"));
  const c = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  const r = await sendText({ to: c.phone, body: String(fd.get("body") ?? ""), kind: "custom", customerId, sentById: s.uid });
  revalidatePath(`/admin/customers/${customerId}`);
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** Owner's "Send me a test text" on Integrations. */
export async function sendTestText(fd: FormData) {
  const s = await requireOwner();
  const to = String(fd.get("to") ?? "");
  const r = await sendText({ to, body: "Test from your Quickwash portal. Texts are working!", kind: "test", sentById: s.uid });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** Preferences › Job › Reminders: the default Automatic Deployment switch for one reminder. */
export async function setReminderDefault(key: string, on: boolean) {
  await requireOwner();
  const r = reminderFor(key);
  if (!r) return { ok: false };
  await db.settings.update({ where: { id: 1 }, data: { [r.setting]: on } });
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** A job's own Automatic Deployment switch. `null` goes back to following the default. */
export async function setJobReminder(jobId: string, key: string, on: boolean | null) {
  await requireOwner();
  const r = reminderFor(key);
  if (!r) return { ok: false };
  await db.job.update({ where: { id: jobId }, data: { [r.jobField]: on } });
  revalidatePath(`/admin/jobs/${jobId}`);
  return { ok: true };
}
