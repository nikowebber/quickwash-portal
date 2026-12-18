-- Add-ons/fees locked to main services ("Only with")
ALTER TABLE "Service" ADD COLUMN "requiresIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
