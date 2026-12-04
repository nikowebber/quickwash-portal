-- Remember where imported customers and jobs came from, so an import can be re-run safely.
ALTER TABLE "Customer" ADD COLUMN "importRef" TEXT;
ALTER TABLE "Job" ADD COLUMN "importRef" TEXT;
CREATE UNIQUE INDEX "Customer_importRef_key" ON "Customer"("importRef");
CREATE UNIQUE INDEX "Job_importRef_key" ON "Job"("importRef");
