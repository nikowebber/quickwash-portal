import "server-only";
import { db } from "./db";
import { fmtDate, fmtTime, money } from "./format";
import { jobInclude, jobTotals } from "./jobs";
import { firstName } from "./links";
import { fill, templates, type TemplateKey } from "./messages";
import { autoOn, reminderFor, type ReminderKey } from "./reminders";
import { pushToUsers, type PushMessage } from "./push";
import { getSettings } from "./settings";
import { appOrigin, sendText, textsLive } from "./sms";
import { appointmentPath, appointmentToken } from "./appointment";

/**
 * Everything that pings someone when something happens in the portal:
 * push alerts to the owner and crew, and (once texting is connected) automatic texts to customers.
 * Call these from `after(() => ...)` so the screen doesn't wait on them. None of them throw.
 */

type Pref = "pushBookings" | "pushSchedule" | "pushPayments" | "pushCrew" | "pushTexts" | "pushConfirms";

async function ownersWith(pref: Pref, except?: string | null) {
  const owners = await db.user.findMany({ where: { role: "OWNER", active: true, [pref]: true }, select: { id: true } });
  return owners.map((o) => o.id).filter((id) => id !== except);
}

async function usersWith(ids: string[], pref: Pref, except?: string | null) {
  if (!ids.length) return [];
  const users = await db.user.findMany({ where: { id: { in: ids }, active: true, [pref]: true }, select: { id: true } });
  return users.map((u) => u.id).filter((id) => id !== except);
}

const when = (d: Date | null | undefined) => (d ? `${fmtDate(d, "EEE M/d")} at ${fmtTime(d)}` : "unscheduled");
const safe = (label: string, fn: () => Promise<unknown>) =>
  fn().catch((e) => console.error(`notify ${label} failed`, e instanceof Error ? e.message : e));

async function loadJob(jobId: string) {
  return db.job.findUnique({ where: { id: jobId }, include: jobInclude });
}
type LoadedJob = NonNullable<Awaited<ReturnType<typeof loadJob>>>;

const what = (j: LoadedJob) => j.lineItems[0]?.name ?? "Detail";
const adminUrl = (j: { id: string }) => `/admin/jobs/${j.id}`;
const crewUrl = (j: { id: string }) => `/worker/jobs/${j.id}`;

/* ---------- customer texts ---------- */

/** The filled-in text for a job, using the owner's templates. */
export async function jobText(job: LoadedJob, key: TemplateKey) {
  const st = await getSettings();
  const t = jobTotals(job);
  const template = templates(st)[key];
  // Only make the appointment link when the message uses it.
  const confirm = template.includes("{confirm}") ? `${appOrigin()}${appointmentPath(await appointmentToken(job))}` : "";
  return fill(template, {
    businessName: st.businessName, customerName: job.customer.name, scheduledAt: job.scheduledAt,
    total: money(t.due || t.total), link: `${appOrigin()}/i/${job.id}`, review: st.reviewUrl, confirm,
  });
}

/**
 * Automatic texts only go out when texting is live, the owner left automatic sending on, the reminder's
 * Automatic Deployment is on (the job's own switch, else the default in Preferences), and the customer didn't opt out.
 */
async function autoText(job: LoadedJob, key: ReminderKey, kind: string) {
  if (!textsLive() || !job.customer.phone) return;
  const st = await getSettings();
  if (!st.autoTexts || !willAutoSend(job, key, st)) return;
  await sendText({ to: job.customer.phone, body: await jobText(job, key), kind, customerId: job.customerId, jobId: job.id });
}

type Settings = Awaited<ReturnType<typeof getSettings>>;
function willAutoSend(job: LoadedJob, key: ReminderKey, st: Settings) {
  const r = reminderFor(key);
  if (!r || !autoOn(r, st, job) || !job.customer.remindersOn) return false;
  return key !== "msgReview" || job.customer.reviewsOn;
}

/* ---------- events ---------- */

/** Someone booked on the website. */
export function onNewBooking(jobId: string) {
  return safe("booking", async () => {
    const j = await loadJob(jobId);
    if (!j) return;
    const request = j.status === "REQUESTED";
    await pushToUsers(await ownersWith("pushBookings"), {
      title: `${request ? "Booking request" : "New booking"}: ${j.customer.name}`, body: `${what(j)} · ${when(j.scheduledAt)}`, url: adminUrl(j), tag: `job-${j.id}`,
    });
    if (request) await bookingText(j, "msgRequested", "requested");
    else await autoText(j, "msgScheduled", "scheduled");
  });
}

/** Request received / declined texts for online booking requests. They follow the "Customer texts" switch and the customer's own text switches. */
async function bookingText(job: LoadedJob, key: "msgRequested" | "msgDeclined", kind: string) {
  if (!textsLive() || !job.customer.phone || !job.customer.remindersOn) return;
  const st = await getSettings();
  if (!st.autoTexts) return;
  await sendText({ to: job.customer.phone, body: await jobText(job, key), kind, customerId: job.customerId, jobId: job.id });
}

/** The owner approved an online booking request. */
export function onBookingApproved(jobId: string) {
  return safe("approved", async () => {
    const j = await loadJob(jobId);
    if (j) await autoText(j, "msgScheduled", "scheduled");
  });
}

/** The owner declined an online booking request. */
export function onBookingDeclined(jobId: string) {
  return safe("declined", async () => {
    const j = await loadJob(jobId);
    if (j) await bookingText(j, "msgDeclined", "declined");
  });
}

/** The owner made a job with a time and/or crew. */
export function onJobCreated(jobId: string, actorId: string) {
  return safe("created", async () => {
    const j = await loadJob(jobId);
    if (!j) return;
    const crew = j.assignments.map((a) => a.userId);
    await pushToUsers(await usersWith(crew, "pushSchedule", actorId), {
      title: "New job for you", body: `${j.customer.name} · ${what(j)} · ${when(j.scheduledAt)}`, url: crewUrl(j), tag: `job-${j.id}`,
    });
    if (j.scheduledAt) await autoText(j, "msgScheduled", "scheduled");
  });
}

/** Time, crew or address changed on the job's Schedule card. */
export function onScheduleChanged(jobId: string, before: { scheduledAt: Date | null; crew: string[] }, actorId: string) {
  return safe("schedule", async () => {
    const j = await loadJob(jobId);
    if (!j) return;
    const crew = j.assignments.map((a) => a.userId);
    const added = crew.filter((id) => !before.crew.includes(id));
    const removed = before.crew.filter((id) => !crew.includes(id));
    const moved = (before.scheduledAt?.getTime() ?? null) !== (j.scheduledAt?.getTime() ?? null);
    const kept = crew.filter((id) => before.crew.includes(id));
    const label = `${j.customer.name} · ${what(j)}`;
    await pushToUsers(await usersWith(added, "pushSchedule", actorId), { title: "New job for you", body: `${label} · ${when(j.scheduledAt)}`, url: crewUrl(j), tag: `job-${j.id}` });
    await pushToUsers(await usersWith(removed, "pushSchedule", actorId), { title: "Job taken off your schedule", body: `${label} · ${when(before.scheduledAt)}`, url: "/worker", tag: `job-${j.id}` });
    if (moved) {
      await pushToUsers(await usersWith(kept, "pushSchedule", actorId), { title: "Job moved", body: `${label} is now ${when(j.scheduledAt)}`, url: crewUrl(j), tag: `job-${j.id}` });
      if (j.scheduledAt && j.status === "SCHEDULED") await autoText(j, "msgScheduled", "scheduled");
    }
  });
}

/** Status changed from the job page (owner) or the crew app. */
export function onStatusChanged(jobId: string, status: string, actorId: string, step?: "omw" | "start" | "complete") {
  return safe("status", async () => {
    const j = await loadJob(jobId);
    if (!j) return;
    const actor = await db.user.findUnique({ where: { id: actorId }, select: { name: true, role: true } });
    const who = actor ? firstName(actor.name) : "Crew";
    const crew = j.assignments.map((a) => a.userId);
    if (status === "CANCELED") {
      await pushToUsers(await usersWith(crew, "pushSchedule", actorId), { title: "Job canceled", body: `${j.customer.name} · ${when(j.scheduledAt)}`, url: "/worker", tag: `job-${j.id}` });
    }
    // Let the owner know what the crew is doing.
    if (actor?.role === "WORKER" && step) {
      const text = step === "omw" ? `${who} is on the way to ${j.customer.name}` : step === "start" ? `${who} started ${j.customer.name}'s job` : `${who} finished ${j.customer.name}'s job`;
      await pushToUsers(await ownersWith("pushCrew", actorId), { title: text, body: `${what(j)}${j.address ? ` · ${j.address}` : ""}`, url: adminUrl(j), tag: `job-${j.id}` });
    }
    if (status === "COMPLETED") {
      await autoText(j, "msgCompleted", "completed");
      await autoText(j, "msgReview", "review");
    }
  });
}

/** The customer tapped Confirm on their appointment page. */
export function onAppointmentConfirmed(jobId: string) {
  return safe("confirmed", async () => {
    const j = await loadJob(jobId);
    if (!j) return;
    await pushToUsers(await ownersWith("pushConfirms"), {
      title: `Appointment confirmed: ${j.customer.name}`, body: `${what(j)} · ${when(j.scheduledAt)}`, url: adminUrl(j), tag: `job-${j.id}`,
    });
  });
}

/** A payment went through (Square card, invoice paid online, etc.). */
export function onPaymentReceived(paymentId: string, actorId?: string | null) {
  return safe("payment", async () => {
    const p = await db.payment.findUnique({ where: { id: paymentId }, include: { job: { include: { customer: true } } } });
    if (!p) return;
    await pushToUsers(await ownersWith("pushPayments", actorId), {
      title: `Payment received: ${money(p.amount + p.tip)}`, body: `${p.job.customer.name} · Job #${p.job.number}${p.cardLabel ? ` · ${p.cardLabel}` : ""}`,
      url: `/admin/jobs/${p.jobId}?tab=payments`, tag: `pay-${p.id}`,
    });
  });
}

/** A customer texted back. */
export function onTextReceived(messageId: string) {
  return safe("inbound", async () => {
    const m = await db.textMessage.findUnique({ where: { id: messageId }, include: { customer: true } });
    if (!m) return;
    await pushToUsers(await ownersWith("pushTexts"), {
      title: `Text from ${m.customer?.name ?? m.phone}`, body: m.body.slice(0, 180),
      url: m.customerId ? `/admin/customers/${m.customerId}?tab=texts` : "/admin/customers", tag: `text-${m.customerId ?? m.phone}`,
    });
  });
}

/** Day-before reminders. Run once a day by the cron job; safe to run more than once. */
export async function sendDueReminders(now = new Date()) {
  if (!textsLive()) return { sent: 0, skipped: "texts not set up" };
  const st = await getSettings();
  if (!st.autoTexts) return { sent: 0, skipped: "automatic texts switched off" };
  const { fromLocal, localDay } = await import("./format");
  const tomorrow = localDay(new Date(now.getTime() + 24 * 3600 * 1000));
  const jobs = await db.job.findMany({
    where: { status: "SCHEDULED", scheduledAt: { gte: fromLocal(tomorrow, 0), lt: fromLocal(tomorrow, 1440) } },
    include: jobInclude,
  });
  let sent = 0;
  for (const j of jobs) {
    // Each job follows its own Automatic Deployment switch, or the default when it has none.
    if (!j.customer.phone || !willAutoSend(j, "reminder", st)) continue;
    const already = await db.textMessage.findFirst({ where: { jobId: j.id, kind: "reminder", status: { not: "failed" }, createdAt: { gte: new Date(now.getTime() - 36 * 3600 * 1000) } } });
    if (already) continue;
    const r = await sendText({ to: j.customer.phone, body: await jobText(j, "reminder"), kind: "reminder", customerId: j.customerId, jobId: j.id });
    if (r.ok) sent++;
  }
  return { sent, jobs: jobs.length };
}

export type { PushMessage };
