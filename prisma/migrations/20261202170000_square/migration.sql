-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "squareCustomerId" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "cardLabel" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "dueAt" TIMESTAMP(3),
ADD COLUMN     "invoiceUrl" TEXT,
ADD COLUMN     "refunded" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "squareInvoiceId" TEXT,
ADD COLUMN     "squareOrderId" TEXT,
ADD COLUMN     "squarePaymentId" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'paid',
ADD COLUMN     "title" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "SquareConnection" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "merchantId" TEXT NOT NULL,
    "merchantName" TEXT,
    "locationId" TEXT,
    "locationName" TEXT,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SquareConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_squarePaymentId_key" ON "Payment"("squarePaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_squareInvoiceId_key" ON "Payment"("squareInvoiceId");

-- CreateIndex
CREATE INDEX "Payment_jobId_idx" ON "Payment"("jobId");

