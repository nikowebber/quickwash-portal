-- Equipment checklist (Niko's wall list) on every job, like Urable's checklists:
-- sub-items, a Required switch per job, and who checked each item and when.
ALTER TABLE "ChecklistItem" ADD COLUMN "indent" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ChecklistItem" ADD COLUMN "doneAt" TIMESTAMP(3);
ALTER TABLE "ChecklistItem" ADD COLUMN "doneById" TEXT;
ALTER TABLE "ChecklistItem" ADD CONSTRAINT "ChecklistItem_doneById_fkey" FOREIGN KEY ("doneById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "ChecklistItem_jobId_idx" ON "ChecklistItem"("jobId");

ALTER TABLE "Job" ADD COLUMN "checklistRequired" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Settings" ADD COLUMN "checklistRequired" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Settings" ALTER COLUMN "defaultChecklist" SET DEFAULT E'Extension cords\n- 50’ orange striped\n- 10’ yellow (for vacuum)\n- 15’ yellow w/ 3 outlet split\nAir Hose\nWater Hose (2)\nTool Box\n- Fresh rags (5 kirkland)\n- Drill & charged battery w/ brushes\n- Tornador\n- Air gun\n- Paint brushes\n- Scrub pads (1-2)\n- Picks\n- Biz Cards & Loyalty Cards\nAdvanced Auto Parts bucket\n- Gritgard\n- White hand mit\n- Green extended mit w/ pole\nAir Tools Air Compressor\nPressure washer w/ nozzle tip (attached to pressure washer)\nChemical Caddy\n- Xpress interior\n- Bug & tar remover\n- Wheel & Tire cleaner (Adam’s or Dark Fury)\n- Iron Remover\n- All purpose cleaner (APC)\n- GUF (floor mat dressing)\n- P&S Carpet Bomber & P&S Terminator\n- Tire shine (paint sprayer)\n- PH neutral contact wash w/ foam cannon (Adam’s Mega Foam)\n- Sprayway Glass Cleaner\n- Pre-wash (APC) foam cannon\n- Sealant foam cannon (Koch Chemie SO03)\nDrying towels (2-3)\nLeaf blower & charged battery\nLadder\nQuickwash Sign';
-- Swap the old placeholder steps for the equipment list, unless the default was already changed by hand.
UPDATE "Settings" SET "defaultChecklist" = E'Extension cords\n- 50’ orange striped\n- 10’ yellow (for vacuum)\n- 15’ yellow w/ 3 outlet split\nAir Hose\nWater Hose (2)\nTool Box\n- Fresh rags (5 kirkland)\n- Drill & charged battery w/ brushes\n- Tornador\n- Air gun\n- Paint brushes\n- Scrub pads (1-2)\n- Picks\n- Biz Cards & Loyalty Cards\nAdvanced Auto Parts bucket\n- Gritgard\n- White hand mit\n- Green extended mit w/ pole\nAir Tools Air Compressor\nPressure washer w/ nozzle tip (attached to pressure washer)\nChemical Caddy\n- Xpress interior\n- Bug & tar remover\n- Wheel & Tire cleaner (Adam’s or Dark Fury)\n- Iron Remover\n- All purpose cleaner (APC)\n- GUF (floor mat dressing)\n- P&S Carpet Bomber & P&S Terminator\n- Tire shine (paint sprayer)\n- PH neutral contact wash w/ foam cannon (Adam’s Mega Foam)\n- Sprayway Glass Cleaner\n- Pre-wash (APC) foam cannon\n- Sealant foam cannon (Koch Chemie SO03)\nDrying towels (2-3)\nLeaf blower & charged battery\nLadder\nQuickwash Sign'
  WHERE "defaultChecklist" = E'Walkaround photos (before)\nPre-rinse & wheels\nFoam & contact wash\nDry & protect\nInterior vacuum & wipe\nGlass inside & out\nWalkaround photos (after)\nCustomer walkthrough';

-- Open jobs that still carry the untouched placeholder steps get the equipment list instead.
CREATE TEMP TABLE "_ck_jobs" AS
  SELECT j."id" FROM "Job" j
  WHERE j."status" IN ('QUOTE', 'SCHEDULED', 'IN_PROGRESS')
    AND (SELECT COUNT(*) FROM "ChecklistItem" c WHERE c."jobId" = j."id") = 8
    AND NOT EXISTS (SELECT 1 FROM "ChecklistItem" c WHERE c."jobId" = j."id" AND (c."done" OR c."label" NOT IN ('Walkaround photos (before)', 'Pre-rinse & wheels', 'Foam & contact wash', 'Dry & protect', 'Interior vacuum & wipe', 'Glass inside & out', 'Walkaround photos (after)', 'Customer walkthrough')));
DELETE FROM "ChecklistItem" WHERE "jobId" IN (SELECT "id" FROM "_ck_jobs");
INSERT INTO "ChecklistItem" ("id", "jobId", "label", "indent", "sort")
SELECT 'ck' || replace(gen_random_uuid()::text, '-', ''), j."id", v.label, v.indent, v.sort
FROM "_ck_jobs" j CROSS JOIN (VALUES
  ('Extension cords', 0, 0),
  ('50’ orange striped', 1, 1),
  ('10’ yellow (for vacuum)', 1, 2),
  ('15’ yellow w/ 3 outlet split', 1, 3),
  ('Air Hose', 0, 4),
  ('Water Hose (2)', 0, 5),
  ('Tool Box', 0, 6),
  ('Fresh rags (5 kirkland)', 1, 7),
  ('Drill & charged battery w/ brushes', 1, 8),
  ('Tornador', 1, 9),
  ('Air gun', 1, 10),
  ('Paint brushes', 1, 11),
  ('Scrub pads (1-2)', 1, 12),
  ('Picks', 1, 13),
  ('Biz Cards & Loyalty Cards', 1, 14),
  ('Advanced Auto Parts bucket', 0, 15),
  ('Gritgard', 1, 16),
  ('White hand mit', 1, 17),
  ('Green extended mit w/ pole', 1, 18),
  ('Air Tools Air Compressor', 0, 19),
  ('Pressure washer w/ nozzle tip (attached to pressure washer)', 0, 20),
  ('Chemical Caddy', 0, 21),
  ('Xpress interior', 1, 22),
  ('Bug & tar remover', 1, 23),
  ('Wheel & Tire cleaner (Adam’s or Dark Fury)', 1, 24),
  ('Iron Remover', 1, 25),
  ('All purpose cleaner (APC)', 1, 26),
  ('GUF (floor mat dressing)', 1, 27),
  ('P&S Carpet Bomber & P&S Terminator', 1, 28),
  ('Tire shine (paint sprayer)', 1, 29),
  ('PH neutral contact wash w/ foam cannon (Adam’s Mega Foam)', 1, 30),
  ('Sprayway Glass Cleaner', 1, 31),
  ('Pre-wash (APC) foam cannon', 1, 32),
  ('Sealant foam cannon (Koch Chemie SO03)', 1, 33),
  ('Drying towels (2-3)', 0, 34),
  ('Leaf blower & charged battery', 0, 35),
  ('Ladder', 0, 36),
  ('Quickwash Sign', 0, 37)
) AS v(label, indent, sort);
DROP TABLE "_ck_jobs";
