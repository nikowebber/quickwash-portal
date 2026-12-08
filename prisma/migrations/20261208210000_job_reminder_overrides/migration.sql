-- Per-job "Automatic Deployment" switches for each reminder, like Urable's job Reminders tab.
-- NULL means the job follows the default set in Preferences › Job › Reminders.
ALTER TABLE "Job" ADD COLUMN "autoScheduled" BOOLEAN;
ALTER TABLE "Job" ADD COLUMN "autoReminder" BOOLEAN;
ALTER TABLE "Job" ADD COLUMN "autoCompleted" BOOLEAN;
ALTER TABLE "Job" ADD COLUMN "autoReview" BOOLEAN;
