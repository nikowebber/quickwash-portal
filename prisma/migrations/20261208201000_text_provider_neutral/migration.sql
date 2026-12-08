-- Texts are no longer tied to Twilio: keep any stored message ids under a provider-neutral name.
ALTER TABLE "TextMessage" RENAME COLUMN "twilioSid" TO "providerId";
ALTER INDEX "TextMessage_twilioSid_key" RENAME TO "TextMessage_providerId_key";
