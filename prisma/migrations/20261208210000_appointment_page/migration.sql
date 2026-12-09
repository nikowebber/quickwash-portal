-- Public appointment page with a Confirm button
ALTER TABLE "Job" ADD COLUMN "confirmToken" TEXT,
ADD COLUMN "confirmViewedAt" TIMESTAMP(3),
ADD COLUMN "confirmedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Job_confirmToken_key" ON "Job"("confirmToken");

ALTER TABLE "User" ADD COLUMN "pushConfirms" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Settings" ADD COLUMN "confirmOn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "confirmTitle" TEXT NOT NULL DEFAULT 'Confirm your appointment',
ADD COLUMN "confirmIntro" TEXT NOT NULL DEFAULT 'Hi {first}! Please look over your appointment below and tap Confirm so we know you''re all set.',
ADD COLUMN "confirmButton" TEXT NOT NULL DEFAULT 'Confirm appointment',
ADD COLUMN "confirmThanks" TEXT NOT NULL DEFAULT 'You''re confirmed! We''ll see you {date} at {time}.',
ADD COLUMN "confirmFooter" TEXT NOT NULL DEFAULT 'Need to change something? Call or text us at {phone}.',
ADD COLUMN "confirmShowPrices" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "confirmShowCrew" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "confirmShowNotes" BOOLEAN NOT NULL DEFAULT true;

-- The "Appointment scheduled" text now carries the link. Only update it if the owner never changed it.
ALTER TABLE "Settings" ALTER COLUMN "msgScheduled" SET DEFAULT 'Hi {first}, {business} has scheduled your appointment for {date} at {time}. Please confirm here: {confirm}';
UPDATE "Settings" SET "msgScheduled" = 'Hi {first}, {business} has scheduled your appointment for {date} at {time}. Please confirm here: {confirm}'
WHERE "msgScheduled" IN ('', 'Hi {first}, {business} has scheduled your appointment for {date} at {time}.');
