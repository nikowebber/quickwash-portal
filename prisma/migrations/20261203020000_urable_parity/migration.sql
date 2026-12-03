-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "company" TEXT,
ADD COLUMN     "creditBalance" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'person',
ADD COLUMN     "offersOn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "remindersOn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "reviewsOn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "stage" TEXT NOT NULL DEFAULT 'NEW',
ADD COLUMN     "taxExempt" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "allDay" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "commissionRate" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "jobType" TEXT NOT NULL DEFAULT 'field',
ADD COLUMN     "photo" BYTEA,
ADD COLUMN     "photoMime" TEXT,
ADD COLUMN     "showPhoto" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "taxable" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "autoReceipt" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "calDefaultView" TEXT NOT NULL DEFAULT 'week',
ADD COLUMN     "customMethods" TEXT NOT NULL DEFAULT 'Venmo
Zelle',
ADD COLUMN     "facebookUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "googleUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "hideRevenue" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "instagramUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "logo" BYTEA,
ADD COLUMN     "logoMime" TEXT,
ADD COLUMN     "msgCanceled" TEXT NOT NULL DEFAULT 'Hi {first}, your appointment with {business} on {date} has been canceled. Reply here to reschedule.',
ADD COLUMN     "msgCompleted" TEXT NOT NULL DEFAULT 'Hi {first}, your vehicle is all done! Thanks for choosing {business}.',
ADD COLUMN     "msgCompletedOn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "msgReady" TEXT NOT NULL DEFAULT 'Hi {first}, your vehicle is ready for pickup!',
ADD COLUMN     "msgReview" TEXT NOT NULL DEFAULT 'Hi {first}, thanks again for choosing {business}! Would you mind leaving us a quick review? {review}',
ADD COLUMN     "msgReviewOn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "msgScheduled" TEXT NOT NULL DEFAULT 'Hi {first}, {business} has scheduled your appointment for {date} at {time}.',
ADD COLUMN     "msgScheduledOn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "paymentComment" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "pdfHideAddress" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pdfHideCustomer" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pdfHideDescription" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pdfHidePricing" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pdfHideQty" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pdfMemo" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "primaryColor" TEXT NOT NULL DEFAULT '#3a87de',
ADD COLUMN     "privacyUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "quoteComment" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "reminderOn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "reviewUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "termsUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "tiktokUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "tipPercents" TEXT NOT NULL DEFAULT '15,20,25',
ADD COLUMN     "tipsOn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "weekStartsOn" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "yelpUrl" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "youtubeUrl" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "hourlyRate" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "staffNotes" TEXT;

-- CreateTable
CREATE TABLE "Tag" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#3a87de',
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaxRate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rate" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TaxRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeDiscount" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'discount',
    "mode" TEXT NOT NULL DEFAULT 'fixed',
    "value" INTEGER NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FeeDiscount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobAdjustment" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'discount',
    "mode" TEXT NOT NULL DEFAULT 'fixed',
    "value" INTEGER NOT NULL,
    "couponId" TEXT,

    CONSTRAINT "JobAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Coupon" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'fixed',
    "value" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3),
    "maxUses" INTEGER,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_CustomerToTag" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CustomerToTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ServiceToTag" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ServiceToTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_JobToTag" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_JobToTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Tag_name_key" ON "Tag"("name");

-- CreateIndex
CREATE INDEX "JobAdjustment_jobId_idx" ON "JobAdjustment"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");

-- CreateIndex
CREATE INDEX "_CustomerToTag_B_index" ON "_CustomerToTag"("B");

-- CreateIndex
CREATE INDEX "_ServiceToTag_B_index" ON "_ServiceToTag"("B");

-- CreateIndex
CREATE INDEX "_JobToTag_B_index" ON "_JobToTag"("B");

-- AddForeignKey
ALTER TABLE "JobAdjustment" ADD CONSTRAINT "JobAdjustment_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CustomerToTag" ADD CONSTRAINT "_CustomerToTag_A_fkey" FOREIGN KEY ("A") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CustomerToTag" ADD CONSTRAINT "_CustomerToTag_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ServiceToTag" ADD CONSTRAINT "_ServiceToTag_A_fkey" FOREIGN KEY ("A") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ServiceToTag" ADD CONSTRAINT "_ServiceToTag_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_JobToTag" ADD CONSTRAINT "_JobToTag_A_fkey" FOREIGN KEY ("A") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_JobToTag" ADD CONSTRAINT "_JobToTag_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Customers who already have a completed job are "Existing"
UPDATE "Customer" SET "stage" = 'EXISTING' WHERE "id" IN (SELECT "customerId" FROM "Job" WHERE "status" = 'COMPLETED');
-- Carry the current default tax rate into the new tax-rate list
INSERT INTO "TaxRate" ("id","name","rate","active","isDefault") SELECT 'default-tax', 'Sales tax', "defaultTaxRate", true, true FROM "Settings" WHERE "id" = 1 AND "defaultTaxRate" > 0;
-- Starter tags, like Urable's origins
INSERT INTO "Tag" ("id","name","color","sort") VALUES
 ('tag-facebook','Facebook','#1877f2',1),('tag-instagram','Instagram','#c13584',2),('tag-google','Google','#34a853',3),
 ('tag-yelp','Yelp','#d32323',4),('tag-referral','Referral','#eecc60',5),('tag-website','Website','#3a87de',6),('tag-vip','VIP','#7c3aed',7)
ON CONFLICT DO NOTHING;
