import type { TemplateKey } from "./messages";

/**
 * Urable's four automatic reminders. Each has a default "Automatic Deployment" switch in
 * Preferences › Job › Reminders, and every job can override it from its Messages card.
 */
export const REMINDERS = [
  { key: "msgScheduled", label: "Job Scheduled", kind: "scheduled", setting: "msgScheduledOn", jobField: "autoScheduled", info: "Sent when the job is booked or given a time, and again if the time moves." },
  { key: "reminder", label: "Job Reminder", kind: "reminder", setting: "reminderOn", jobField: "autoReminder", info: "Sent the day before the appointment (around 10 AM)." },
  { key: "msgCompleted", label: "Job Completed", kind: "completed", setting: "msgCompletedOn", jobField: "autoCompleted", info: "Sent when the job is marked Completed." },
  { key: "msgReview", label: "Rate/Review", kind: "review", setting: "msgReviewOn", jobField: "autoReview", info: "Sent when the job is marked Completed, with your review link. Skipped for customers with review requests off." },
] as const satisfies readonly { key: TemplateKey; label: string; kind: string; setting: string; jobField: string; info: string }[];

export type Reminder = (typeof REMINDERS)[number];
export type ReminderKey = Reminder["key"];
type ReminderSettings = Record<Reminder["setting"], boolean>;
type ReminderJob = Partial<Record<Reminder["jobField"], boolean | null>>;

export const reminderFor = (key: string) => REMINDERS.find((r) => r.key === key);

/** Is automatic deployment on for this reminder on this job? The job's own switch wins over the default. */
export function autoOn(r: Reminder, settings: ReminderSettings, job: ReminderJob) {
  return job[r.jobField] ?? settings[r.setting];
}
