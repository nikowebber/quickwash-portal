-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "address" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "defaultTaxRate" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "depositType" TEXT NOT NULL DEFAULT 'none',
ADD COLUMN     "depositValue" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "invoice" TEXT NOT NULL DEFAULT 'Hi {first}, thanks for choosing {business}! Your total is {total}. You can view and pay here: {link}',
ADD COLUMN     "invoiceTerms" TEXT NOT NULL DEFAULT 'Payment is due when the service is complete. Thank you!',
ADD COLUMN     "onMyWay" TEXT NOT NULL DEFAULT 'Hi {first}, this is {business}! We''re on our way to you now. See you soon!',
ADD COLUMN     "reminder" TEXT NOT NULL DEFAULT 'Hi {first}, reminder from {business}: your detail is scheduled for {date} at {time}. Reply here with any questions!',
ADD COLUMN     "tagline" TEXT NOT NULL DEFAULT 'Your Driveway, Our Service.',
ADD COLUMN     "website" TEXT NOT NULL DEFAULT 'quickwashct.com';
