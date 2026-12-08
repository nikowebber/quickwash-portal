-- AlterTable
ALTER TABLE "JobPhoto" ADD COLUMN     "inspectionId" TEXT,
ADD COLUMN     "markId" TEXT,
ADD COLUMN     "path" TEXT,
ADD COLUMN     "size" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "data" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Inspection" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "vehicleId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'before',
    "notes" TEXT,
    "signedName" TEXT,
    "signature" TEXT,
    "signedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "completedBy" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InspectionMark" (
    "id" TEXT NOT NULL,
    "inspectionId" TEXT NOT NULL,
    "x" DOUBLE PRECISION NOT NULL,
    "y" DOUBLE PRECISION NOT NULL,
    "type" TEXT NOT NULL,
    "note" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InspectionMark_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Inspection_jobId_idx" ON "Inspection"("jobId");

-- CreateIndex
CREATE INDEX "JobPhoto_inspectionId_idx" ON "JobPhoto"("inspectionId");

-- AddForeignKey
ALTER TABLE "JobPhoto" ADD CONSTRAINT "JobPhoto_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPhoto" ADD CONSTRAINT "JobPhoto_markId_fkey" FOREIGN KEY ("markId") REFERENCES "InspectionMark"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InspectionMark" ADD CONSTRAINT "InspectionMark_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing photos are in the database; record their size
UPDATE "JobPhoto" SET "size" = octet_length("data") WHERE "data" IS NOT NULL;
