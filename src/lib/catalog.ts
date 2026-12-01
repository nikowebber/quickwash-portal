import type { PrismaClient } from "@prisma/client";

const $ = (d: number) => Math.round(d * 100);

/** Load the starting Quickwash catalog (from Urable, Dec 2026) if the database has no services yet. */
export async function seedCatalog(db: PrismaClient) {
  if ((await db.service.count()) > 0) return;
  const pkgs = await db.serviceCategory.create({ data: { name: "Quickwash Services", sort: 0 } });
  const extras = await db.serviceCategory.create({ data: { name: "Fees & Additional Services", sort: 1 } });

  await db.service.createMany({
    data: [
      {
        categoryId: pkgs.id, sort: 0, isPackage: true, name: "Quick Wash",
        priceStandard: $(100), priceLarge: $(110), durationMins: 75,
        description: "Quick exterior wash and dry, with a light wipe and vac of the interior. Perfect for busy schedules and maintenance between full details.",
      },
      {
        categoryId: pkgs.id, sort: 1, isPackage: true, name: "The Complete Detail",
        priceStandard: $(160), priceLarge: $(170), durationMins: 135,
        description: "Thorough exterior wash and dry with optional wet wax, intensive wheel care, and a rigorous interior procedure that leaves your cabin spotless.",
      },
      {
        categoryId: pkgs.id, sort: 2, isPackage: true, name: "The Restoration Detail",
        priceStandard: $(320), priceLarge: $(330), durationMins: 135,
        description: "Everything in the Complete Detail, plus iron decontamination and clay bar, and a deep interior restoration with stain treatment and a full-cabin reset.",
      },
      {
        categoryId: extras.id, sort: 0, name: "Wheel Reset Service", priceStandard: $(50), durationMins: 60,
        description: "Intensive wheel cleaning for rims, calipers and wheel walls, finished with wheel sealant and tire shine.",
      },
      {
        categoryId: extras.id, sort: 1, name: "Odor Removal Service", priceStandard: $(30), durationMins: 0,
        description: "Requires The Complete Detail. Odor bomb treatment; vehicle aired out the rest of the day. Replacing the cabin air filter is highly recommended.",
      },
      {
        categoryId: extras.id, sort: 2, name: "GYEON Q² Pure EVO Ceramic Coating", priceStandard: $(100), durationMins: 60,
        description: "Paint prep and ceramic coating install for gloss and long-term hydrophobic protection. Does not include paint correction.",
      },
      {
        categoryId: extras.id, sort: 3, name: "Water Supply Fee", priceStandard: $(30), durationMins: 0,
        description: "We bring our own clean water supply, so we can detail even where water access isn't available.",
      },
      { categoryId: extras.id, sort: 4, name: "Hair Removal Fee", priceStandard: $(20), bookable: false },
      { categoryId: extras.id, sort: 5, name: "Excessive Fee", priceStandard: $(30), bookable: false },
    ],
  });

}
