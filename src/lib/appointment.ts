import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { fmtDate, fmtTime } from "./format";
import { firstName } from "./links";

/**
 * The customer's appointment page (/a/<token>), sent as {confirm} in the Job Scheduled and Job Reminder texts.
 * The token is 128 random bits, so the link can't be guessed; anyone with it can see the outline and confirm.
 */
export const newAppointmentToken = () => randomBytes(16).toString("base64url");

/** The job's appointment token, made on first use. */
export async function appointmentToken(job: { id: string; confirmToken?: string | null }) {
  if (job.confirmToken) return job.confirmToken;
  const fresh = await db.job.findUnique({ where: { id: job.id }, select: { confirmToken: true } });
  if (fresh?.confirmToken) return fresh.confirmToken;
  const token = newAppointmentToken();
  await db.job.update({ where: { id: job.id }, data: { confirmToken: token } });
  return token;
}

export const appointmentPath = (token: string) => `/a/${token}`;

/** Fills the Appointment Page wording from Preferences: {first}, {name}, {business}, {date}, {time}, {phone}. */
export function fillPage(text: string, c: { customerName: string; businessName: string; phone: string; scheduledAt: Date | null }) {
  return text
    .replaceAll("{first}", firstName(c.customerName))
    .replaceAll("{name}", c.customerName)
    .replaceAll("{business}", c.businessName)
    .replaceAll("{date}", c.scheduledAt ? fmtDate(c.scheduledAt, "EEEE, MMMM d") : "")
    .replaceAll("{time}", c.scheduledAt ? fmtTime(c.scheduledAt) : "")
    .replaceAll("{phone}", c.phone);
}

export const PAGE_PLACEHOLDERS = "{first}, {name}, {business}, {date}, {time}, {phone}";

/** Used when the owner clears a field in Preferences > Appointment Page. */
export const PAGE_DEFAULTS = {
  confirmTitle: "Confirm your appointment",
  confirmButton: "Confirm appointment",
  confirmThanks: "You're confirmed! We'll see you {date} at {time}.",
};
