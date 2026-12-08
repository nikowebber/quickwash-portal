import { checklistRows, parseChecklist } from "../src/lib/checklist";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { fromLocal, localDay } from "../src/lib/format";
import { seedCatalog } from "../src/lib/catalog";

const db = new PrismaClient();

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
      passwordSetAt: new Date(),
      role: "OWNER",
      color: "#EECC60",
    },
  });

  await seedCatalog(db);

  if (process.env.SEED_DEMO === "1") {
    const worker = await db.user.create({
      data: { name: "Demo Worker", email: "worker@example.com", passwordHash: await bcrypt.hash("changeme", 10), passwordSetAt: new Date(), role: "WORKER", payRate: 40 },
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
          checklist: { create: checklistRows(parseChecklist(settings.defaultChecklist)).map((r) => ({ ...r, done: d.status === "COMPLETED" })) },
        },
      });
      if (d.status === "COMPLETED") await db.payment.create({ data: { jobId: job.id, amount: price, method: "card", tip: 2000 } });
    }
  }
}

main().finally(() => db.$disconnect());
