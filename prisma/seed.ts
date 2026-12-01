import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { fromLocal, localDay } from "../src/lib/format";

const db = new PrismaClient();
const $ = (d: number) => Math.round(d * 100);

async function main() {
  await db.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  const ownerEmail = (process.env.SEED_OWNER_EMAIL ?? "owner@quickwashct.com").toLowerCase();
  const ownerPassword = process.env.SEED_OWNER_PASSWORD ?? "changeme";
  await db.user.upsert({
    where: { email: ownerEmail },
    update: {},
    create: {
      name: process.env.SEED_OWNER_NAME ?? "Owner",
      email: ownerEmail,
      passwordHash: await bcrypt.hash(ownerPassword, 10),
      role: "OWNER",
      color: "#EECC60",
    },
  });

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

  if (process.env.SEED_DEMO === "1") {
    const worker = await db.user.create({
      data: { name: "Demo Worker", email: "worker@example.com", passwordHash: await bcrypt.hash("changeme", 10), role: "WORKER", payRate: 40 },
    });
    const services = await db.service.findMany();
    const svc = (n: string) => services.find((s) => s.name === n)!;
    const demo = [
      { name: "Alex Sample", phone: "(203) 555-0101", address: "12 Example St, Greenwich, CT", car: ["2022", "Toyota", "RAV4", "Blue"], s: "The Complete Detail", day: 0, hour: 9, status: "SCHEDULED" },
      { name: "Jordan Demo", phone: "(203) 555-0102", address: "45 Sample Ave, Stamford, CT", car: ["2019", "Honda", "Pilot", "Black"], s: "The Restoration Detail", day: 0, hour: 13, status: "SCHEDULED", large: true },
      { name: "Casey Test", phone: "(203) 555-0103", address: "8 Placeholder Rd, Darien, CT", car: ["2021", "Tesla", "Model 3", "White"], s: "Quick Wash", day: 1, hour: 10, status: "SCHEDULED" },
      { name: "Riley Example", phone: "(203) 555-0104", address: "77 Mock Ln, Greenwich, CT", car: ["2018", "BMW", "X5", "Grey"], s: "The Complete Detail", day: -2, hour: 11, status: "COMPLETED", large: true },
      { name: "Morgan Placeholder", phone: "(203) 555-0105", address: "3 Fake Ct, Stamford, CT", car: ["2020", "Subaru", "Outback", "Green"], s: "Quick Wash", day: null, hour: 0, status: "QUOTE" },
    ] as const;
    const settings = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
    for (const d of demo) {
      const when = d.day === null ? null : fromLocal(localDay(new Date(Date.now() + d.day * 86400000)), d.hour * 60);
      const s = svc(d.s);
      const large = "large" in d && d.large;
      const c = await db.customer.create({
        data: { name: d.name, phone: d.phone, address: d.address, vehicles: { create: { year: d.car[0], make: d.car[1], model: d.car[2], color: d.car[3], size: large ? "LARGE" : "STANDARD" } } },
        include: { vehicles: true },
      });
      const price = large ? s.priceLarge ?? s.priceStandard : s.priceStandard;
      const job = await db.job.create({
        data: {
          customerId: c.id, status: d.status, scheduledAt: when, address: d.address, durationMins: s.durationMins,
          completedAt: d.status === "COMPLETED" ? when : null,
          lineItems: { create: { serviceId: s.id, vehicleId: c.vehicles[0].id, name: `${s.name} (${large ? "Large SUV" : "Sedan/SUV"})`, unitPrice: price } },
          assignments: d.status === "QUOTE" ? undefined : { create: { userId: worker.id } },
          checklist: { create: settings.defaultChecklist.split("\n").map((label, i) => ({ label, sort: i, done: d.status === "COMPLETED" })) },
        },
      });
      if (d.status === "COMPLETED") await db.payment.create({ data: { jobId: job.id, amount: price, method: "card", tip: 2000 } });
    }
  }
}

main().finally(() => db.$disconnect());
