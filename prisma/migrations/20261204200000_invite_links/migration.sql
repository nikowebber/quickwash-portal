-- Employees set their own password from an invite link; "Forgot password" uses the same links.
ALTER TABLE "User" ADD COLUMN "passwordSetAt" TIMESTAMP(3);
-- Everyone who exists today already has a working password.
UPDATE "User" SET "passwordSetAt" = "createdAt";

CREATE TABLE "LoginLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'invite',
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LoginLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LoginLink_tokenHash_key" ON "LoginLink"("tokenHash");
CREATE INDEX "LoginLink_userId_idx" ON "LoginLink"("userId");
ALTER TABLE "LoginLink" ADD CONSTRAINT "LoginLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
