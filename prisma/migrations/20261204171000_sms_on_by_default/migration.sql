-- Texts are on by default (like Urable); customers opt out by replying STOP or being switched off.
ALTER TABLE "Customer" ALTER COLUMN "smsConsent" SET DEFAULT true;
UPDATE "Customer" SET "smsConsent" = true WHERE "smsConsentSource" IS NULL;
