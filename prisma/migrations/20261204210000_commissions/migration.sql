-- Commissions per job, tips split evenly, payouts ledger

ALTER TABLE "Job" ADD COLUMN "businessRate" INTEGER NOT NULL DEFAULT 10;

ALTER TABLE "JobAssignment" ADD COLUMN "rate" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "rateCustom" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Settings" ADD COLUMN "businessCut" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN "payoutsStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "Payout" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'cash',
    "note" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Payout_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Payout_userId_paidAt_idx" ON "Payout"("userId", "paidAt");
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Fill in rates for jobs that already have a crew: alone on a job = everything but Quickwash's 10%,
-- otherwise the person's default rate from their profile.
UPDATE "JobAssignment" a SET "rate" = 90
WHERE (SELECT COUNT(*) FROM "JobAssignment" b WHERE b."jobId" = a."jobId") = 1;
UPDATE "JobAssignment" a SET "rate" = u."payRate"
FROM "User" u
WHERE u."id" = a."userId" AND (SELECT COUNT(*) FROM "JobAssignment" b WHERE b."jobId" = a."jobId") > 1;
