-- AlterTable
ALTER TABLE "CalendarBlock" ADD COLUMN "seriesId" TEXT;

-- CreateIndex
CREATE INDEX "CalendarBlock_seriesId_idx" ON "CalendarBlock"("seriesId");

-- Weekly repeats made before this were saved in one insert, so they share createdAt.
UPDATE "CalendarBlock" b SET "seriesId" = g.sid
FROM (
  SELECT "createdAt", "kind", COALESCE("title", '') AS t, md5("createdAt"::text || "kind"::text || COALESCE("title", '')) AS sid
  FROM "CalendarBlock"
  GROUP BY "createdAt", "kind", COALESCE("title", '')
  HAVING COUNT(*) > 1
) g
WHERE b."createdAt" = g."createdAt" AND b."kind" = g."kind" AND COALESCE(b."title", '') = g.t;
