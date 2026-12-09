-- The Job Reminder text now asks the customer to confirm, with the appointment page link.
ALTER TABLE "Settings" ALTER COLUMN "reminder" SET DEFAULT 'Hi {first}, reminder from {business}: your detail is scheduled for {date} at {time}. Please confirm your appointment here: {confirm}';
-- Only update it if the owner never changed it.
UPDATE "Settings" SET "reminder" = 'Hi {first}, reminder from {business}: your detail is scheduled for {date} at {time}. Please confirm your appointment here: {confirm}'
WHERE "reminder" IN ('', 'Hi {first}, reminder from {business}: your detail is scheduled for {date} at {time}. Reply here with any questions!');
