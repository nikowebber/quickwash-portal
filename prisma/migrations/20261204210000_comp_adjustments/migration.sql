-- Comps like Urable: who comped it and a note shown on the invoice.
ALTER TABLE "JobAdjustment" ADD COLUMN "note" TEXT;
ALTER TABLE "JobAdjustment" ADD COLUMN "compById" TEXT;
ALTER TABLE "JobAdjustment" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
