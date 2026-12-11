-- Online booking requests that need approval
ALTER TYPE "JobStatus" ADD VALUE IF NOT EXISTS 'REQUESTED' BEFORE 'QUOTE';

ALTER TABLE "Settings"
  ADD COLUMN "bookingOn" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "bookingApproval" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "bookingHours" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "minNoticeHours" INTEGER NOT NULL DEFAULT 24,
  ADD COLUMN "maxPerSlot" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "msgRequested" TEXT NOT NULL DEFAULT 'Hi {first}, thanks for your booking request with {business} for {date} at {time}. We''ll text you once it''s approved.',
  ADD COLUMN "msgDeclined" TEXT NOT NULL DEFAULT 'Hi {first}, sorry, {business} can''t make {date} at {time}. Reply here and we''ll find another time.';

CREATE TABLE "BookingBlock" (
  "id" TEXT NOT NULL,
  "start" TEXT NOT NULL,
  "end" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BookingBlock_pkey" PRIMARY KEY ("id")
);
