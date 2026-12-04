import "server-only";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import type { VehicleSize } from "@prisma/client";
import { db } from "./db";
import { fromLocal } from "./format";

/**
 * Brings customers, vehicles, jobs, line items, crew and payments over from Urable's
 * Customers > EXPORT and Jobs > EXPORT csv files. Safe to run again: every customer and job
 * remembers its Urable id (importRef) and is skipped the second time.
 */

/* ---------- CSV ---------- */

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x !== "")) rows.push(row);
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

/* ---------- helpers ---------- */

const cents = (v?: string) => Math.round(parseFloat((v ?? "").replace(/[$,]/g, "")) * 100) || 0;
const digits = (p?: string | null) => (p ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
const prettyPhone = (p?: string) => {
  const d = digits(p);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || null;
};
const bool = (v?: string) => v?.toLowerCase() === "true";

/** "11/7/26, 12:00 PM" (New York time) -> Date */
export function urableDate(v?: string) {
  const m = v?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (!m) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  let h = Number(m[4]) % 12;
  if (m[6].toUpperCase() === "PM") h += 12;
  const day = `${year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return fromLocal(day, h * 60 + Number(m[5]));
}

const COLORS = /^(black|white|gray|grey|silver|blue|red|green|gold|beige|tan|brown|navy|maroon|yellow|orange|purple)$/i;
const LARGE = /\b(x5|x7|gls|gle|yukon|tahoe|suburban|defender|range rover|escalade|xc90|atlas|denali|ram|highlander|pilot|expedition|navigator|sequoia|wagoneer|cayenne|grand cherokee|3500)\b/i;

/** "2019 VW Atlas Black/Black" -> { year, make, model, color } */
export function parseVehicle(label: string) {
  let words = label.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  let color: string | null = null;
  if (words.length > 1 && COLORS.test(words[0])) { color = words[0]; words = words.slice(1); }
  const last = words[words.length - 1];
  if (words.length > 2 && (last.includes("/") || COLORS.test(last))) { color = color ?? last; words = words.slice(0, -1); }
  let year: string | null = null;
  if (/^(19|20)\d{2}$/.test(words[0] ?? "")) { year = words[0]; words = words.slice(1); }
  const make = words[0] ?? (year ? "Vehicle" : label);
  const model = words.slice(1).join(" ");
  const size: VehicleSize = LARGE.test(label) ? "LARGE" : "STANDARD";
  return { year, make, model, color, size };
}

const splitVehicles = (items?: string) =>
  (items ?? "").split(/,\s*|\s+&\s+|\s+\/\s+/).map((s) => s.trim()).filter(Boolean);

const vKey = (v: { year?: string | null; make: string; model: string }) => [v.year, v.make, v.model].filter(Boolean).join(" ").toLowerCase().replace(/[^a-z0-9]/g, "");

const cleanItem = (n: string) => n.replace(/^BASE SERVICE:\s*/i, "").replace(/["“”]/g, "").trim();
const conditionNote = (n: string) => /condition/i.test(n) && /unknown/i.test(n);

/* ---------- plan (preview) ---------- */


export type Flag = { ref: string; name: string; reason: string; skip: boolean; jobs: number };

export type ImportPlan = Awaited<ReturnType<typeof planImport>>;

export async function planImport(customersCsv: string, jobsCsv: string) {
  const customers = parseCsv(customersCsv);
  const jobs = parseCsv(jobsCsv);
  if (!customers.length || !("Phone Number" in customers[0]) || !("Name" in customers[0])) throw new Error("The customers file doesn't look like Urable's Customers export.");
  if (!jobs.length || !("Job #" in jobs[0]) || !("Line Items" in jobs[0])) throw new Error("The jobs file doesn't look like Urable's Jobs export.");

  const crewNames = new Set(jobs.flatMap((j) => j.Assignees.split(",").map(crewName)).filter(Boolean));
  const jobsByCustomer = new Map<string, number>();
  for (const j of jobs) jobsByCustomer.set(j["Customer Name"], (jobsByCustomer.get(j["Customer Name"]) ?? 0) + 1);

  const flags: Flag[] = [];
  for (const c of customers) {
    const name = c.Name;
    const n = jobsByCustomer.get(name) ?? 0;
    const flag = (reason: string, skip: boolean) => flags.push({ ref: c.ID, name, reason, skip, jobs: n });
    if (!/[a-z]/i.test(name)) flag("No name, only a phone number", n === 0);
    else if (/\b(test|idiot|asdf|demo|sample)\b/i.test(name)) flag("Looks like a test or joke entry", n === 0);
    else if (crewNames.has(name)) flag("Same name as one of your crew", n === 0);
    else if (n === 0 && cents(c["Amount Spent"]) === 0) flag("Never booked a job", false);
  }

  const existingCustomers = await db.customer.findMany({ select: { id: true, name: true, phone: true, email: true, importRef: true } });
  const already = new Set(existingCustomers.map((c) => c.importRef).filter(Boolean));
  const byPhone = new Map(existingCustomers.filter((c) => digits(c.phone).length === 10).map((c) => [digits(c.phone), c]));
  const byEmail = new Map(existingCustomers.filter((c) => c.email).map((c) => [c.email!.toLowerCase(), c]));
  const matched = customers.filter((c) => !already.has(`urable:${c.ID}`) && (byPhone.get(digits(c["Phone Number"])) || (c.Email && byEmail.get(c.Email.toLowerCase()))))
    .map((c) => ({ urable: c.Name, portal: (byPhone.get(digits(c["Phone Number"])) ?? byEmail.get(c.Email.toLowerCase()))!.name }));

  const existingJobs = await db.job.findMany({ select: { number: true, importRef: true } });
  const jobsAlready = new Set(existingJobs.map((j) => j.importRef).filter(Boolean));
  const takenNumbers = new Set(existingJobs.filter((j) => !j.importRef).map((j) => j.number));
  const newJobs = jobs.filter((j) => !jobsAlready.has(`urable:${j.ID}`));

  const users = await db.user.findMany({ select: { name: true } });
  const known = new Set(users.map((u) => u.name.toLowerCase()));
  const newCrew = [...crewNames].filter((n) => !known.has(n.toLowerCase()) && !isOwnerName(n));

  const statusCount: Record<string, number> = {};
  for (const j of newJobs) statusCount[j.Status] = (statusCount[j.Status] ?? 0) + 1;

  return {
    customers: customers.length,
    customersAlready: customers.filter((c) => already.has(`urable:${c.ID}`)).length,
    vehicles: customers.reduce((s, c) => s + splitVehicles(c.Items).length, 0),
    jobs: jobs.length,
    jobsAlready: jobs.length - newJobs.length,
    statusCount,
    paidJobs: newJobs.filter((j) => cents(j["Amount Paid"]) > 0).length,
    collected: newJobs.reduce((s, j) => s + cents(j["Amount Paid"]), 0),
    tips: newJobs.reduce((s, j) => s + cents(j.Tip), 0),
    unpaid: newJobs.filter((j) => j.Status !== "canceled" && cents(j["Amount Due"]) > 0).map((j) => ({ number: j["Job #"], customer: j["Customer Name"], due: cents(j["Amount Due"]) })),
    numberClashes: newJobs.filter((j) => takenNumbers.has(Number(j["Job #"]))).map((j) => j["Job #"]),
    firstJob: newJobs.map((j) => urableDate(j.Start)?.getTime() ?? Infinity).reduce((a, b) => Math.min(a, b), Infinity),
    newCrew,
    matched,
    flags,
  };
}

// Urable lists the business owner as an assignee by name; in the portal that's the owner login.
const isOwnerName = (n: string) => /^niko webber$/i.test(n.trim());

function crewName(raw: string) {
  return raw.replace(/^.*?-\s*/, (m) => (/detailing/i.test(m) ? "" : m)).trim();
}

/* ---------- run ---------- */

export async function runImport(customersCsv: string, jobsCsv: string, skipRefs: string[]) {
  const customers = parseCsv(customersCsv);
  const jobs = parseCsv(jobsCsv);
  const skip = new Set(skipRefs);
  const result = { customers: 0, linked: 0, vehicles: 0, jobs: 0, payments: 0, crew: 0, skippedCustomers: skip.size, skippedJobs: 0 };

  /* services, for linking line items */
  const services = await db.service.findMany({ select: { id: true, name: true, priceStandard: true } });
  const findService = (item: string) => {
    const k = item.toLowerCase();
    const key = ["complete", "quick wash", "restoration", "wheel reset", "excessive", "gyeon", "odor", "hair", "water"].find((w) => k.includes(w));
    return key ? services.find((s) => s.name.toLowerCase().includes(key)) : undefined;
  };
  const FALLBACK: [RegExp, number][] = [[/restoration/i, 32000], [/complete/i, 16000], [/quick wash/i, 10000], [/wheel reset/i, 5000], [/gyeon|ceramic/i, 10000], [/excessive|odor|water/i, 3000], [/hair/i, 2000]];
  const weight = (item: string) => (conditionNote(item) ? 0 : findService(item)?.priceStandard || FALLBACK.find(([r]) => r.test(item))?.[1] || 1);

  /* crew */
  const owner = await db.user.findFirst({ where: { role: "OWNER" }, orderBy: { createdAt: "asc" } });
  const userByName = new Map((await db.user.findMany()).map((u) => [u.name.toLowerCase(), u.id]));
  const crewId = async (raw: string) => {
    const name = crewName(raw);
    if (!name) return null;
    const hit = userByName.get(name.toLowerCase());
    if (hit) return hit;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");
    const u = await db.user.create({
      data: { name, email: `${slug}.${randomBytes(3).toString("hex")}@imported.invalid`, passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 10), role: "WORKER", active: false, staffNotes: "Added by the Urable import. Turn on and set a login under Employees if they still work with you." },
    });
    userByName.set(name.toLowerCase(), u.id);
    result.crew++;
    return u.id;
  };

  /* customers + vehicles */
  const existing = await db.customer.findMany({ include: { vehicles: true } });
  const byRef = new Map(existing.filter((c) => c.importRef).map((c) => [c.importRef!, c]));
  const byPhone = new Map(existing.filter((c) => digits(c.phone).length === 10).map((c) => [digits(c.phone), c]));
  const byEmail = new Map(existing.filter((c) => c.email).map((c) => [c.email!.toLowerCase(), c]));
  const custId = new Map<string, { id: string; vehicles: { id: string; key: string }[] }>(); // by Urable name

  for (const c of customers) {
    if (skip.has(c.ID)) continue;
    const ref = `urable:${c.ID}`;
    let row = byRef.get(ref);
    const vehicles = row ? row.vehicles.map((v) => ({ id: v.id, key: vKey(v) })) : [];
    if (!row) {
      const address = [c["Address Line 1"], c["Address Line 2"], c.City, [c.State, c["Postal Code"]?.slice(0, 5)].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null;
      const data = {
        name: c.Name,
        phone: prettyPhone(c["Phone Number"]),
        email: c.Email || null,
        address,
        city: c.City || null,
        notes: c.Notes || null,
        stage: ({ lead: "LEAD", new: "NEW", contacted: "CONTACTED", existing: "EXISTING" } as Record<string, string>)[c.Status?.toLowerCase()] ?? "EXISTING",
        kind: c.Type === "business" ? "business" : "person",
        company: c.Type === "business" ? c.Name : null,
        taxExempt: bool(c["Tax Exempt"]),
        remindersOn: c["Receive Reminders"] ? bool(c["Receive Reminders"]) : true,
        offersOn: bool(c["Receive News and Offers"]),
        reviewsOn: c["Receive Rate/Review Requests"] ? bool(c["Receive Rate/Review Requests"]) : true,
        smsConsent: !bool(c["Opted Out"]),
        smsConsentSource: "imported from Urable",
        creditBalance: cents(c["Credit Balance"]),
      };
      const match = byPhone.get(digits(c["Phone Number"])) ?? (c.Email ? byEmail.get(c.Email.toLowerCase()) : undefined);
      if (match && !match.importRef) {
        // Already in the portal (e.g. booked online): link it and fill in what's missing, never overwrite.
        const fill = Object.fromEntries(Object.entries({ email: data.email, address: data.address, city: data.city, notes: data.notes }).filter(([k, v]) => v && !(match as Record<string, unknown>)[k]));
        row = await db.customer.update({ where: { id: match.id }, data: { importRef: ref, ...fill }, include: { vehicles: true } });
        vehicles.push(...row.vehicles.map((v) => ({ id: v.id, key: vKey(v) })));
        result.linked++;
      } else {
        const created = urableDate(c.Created);
        row = await db.customer.create({ data: { ...data, importRef: ref, source: "Urable", ...(created ? { createdAt: created } : {}) }, include: { vehicles: true } });
        result.customers++;
      }
    }
    for (const label of splitVehicles(c.Items)) {
      const v = parseVehicle(label);
      if (vehicles.some((x) => x.key === vKey(v))) continue;
      const nv = await db.vehicle.create({ data: { customerId: row.id, year: v.year, make: v.make, model: v.model, color: v.color, size: v.size } });
      vehicles.push({ id: nv.id, key: vKey(v) });
      result.vehicles++;
    }
    custId.set(c.Name, { id: row.id, vehicles });
  }

  /* jobs */
  const taken = new Set((await db.job.findMany({ select: { number: true } })).map((j) => j.number));
  const doneRefs = new Set((await db.job.findMany({ where: { importRef: { not: null } }, select: { importRef: true } })).map((j) => j.importRef));
  const STATUS = { quote: "QUOTE", scheduled: "SCHEDULED", "in progress": "IN_PROGRESS", inprogress: "IN_PROGRESS", completed: "COMPLETED", canceled: "CANCELED", cancelled: "CANCELED" } as const;

  for (const j of [...jobs].sort((a, b) => Number(a["Job #"]) - Number(b["Job #"]))) {
    const ref = `urable:${j.ID}`;
    if (doneRefs.has(ref)) continue;
    const cust = custId.get(j["Customer Name"]);
    if (!cust) { result.skippedJobs++; continue; }

    // Vehicles on this job (add to the customer if Urable only had them on the job).
    const jobVehicles: string[] = [];
    for (const label of splitVehicles(j.Items)) {
      const v = parseVehicle(label);
      let hit = cust.vehicles.find((x) => x.key === vKey(v));
      if (!hit) {
        const nv = await db.vehicle.create({ data: { customerId: cust.id, year: v.year, make: v.make, model: v.model, color: v.color, size: v.size } });
        hit = { id: nv.id, key: vKey(v) };
        cust.vehicles.push(hit);
        result.vehicles++;
      }
      jobVehicles.push(hit.id);
    }

    // Urable's export has the job subtotal but not each line's price: split it by today's catalog prices.
    const items = j["Line Items"].split(/,\s*(?=[A-Z"“])/).map((s) => s.trim()).filter(Boolean);
    const subtotal = cents(j.Subtotal);
    const weights = items.map(weight);
    const wsum = weights.reduce((a, b) => a + b, 0);
    const prices = weights.map((w) => (wsum ? Math.floor((subtotal * w) / wsum) : 0));
    const lastPaid = weights.map((w) => w > 0).lastIndexOf(true);
    if (items.length) prices[lastPaid >= 0 ? lastPaid : items.length - 1] += subtotal - prices.reduce((a, b) => a + b, 0);
    const packages = items.map((it, i) => (weights[i] >= 5000 ? i : -1)).filter((i) => i >= 0);
    const vehicleFor = (i: number) => {
      if (!jobVehicles.length) return null;
      const p = packages.indexOf(i);
      if (packages.length === jobVehicles.length && p >= 0) return jobVehicles[p];
      // add-ons follow the package before them
      const before = packages.filter((x) => x < i).length - 1;
      return packages.length === jobVehicles.length && before >= 0 ? jobVehicles[before] : jobVehicles[0];
    };

    const start = urableDate(j.Start);
    const end = urableDate(j.End);
    const completed = urableDate(j.Completed);
    const created = urableDate(j.Created);
    const notes = [
      `Imported from Urable (job #${j["Job #"]}).`,
      j.Adjustments && `Discounts in Urable: ${j.Adjustments}`,
      j.Notes,
    ].filter(Boolean).join("\n\n");
    let number = Number(j["Job #"]);
    const keepNumber = number > 0 && !taken.has(number);
    const address = [j["Address Line 1"], j["Address Line 2"], j.City, [j.State, j["Postal Code"]?.slice(0, 5)].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null;

    const job = await db.job.create({
      data: {
        ...(keepNumber ? { number } : {}),
        importRef: ref,
        source: "urable",
        customerId: cust.id,
        status: STATUS[j.Status?.toLowerCase() as keyof typeof STATUS] ?? "COMPLETED",
        scheduledAt: start,
        durationMins: start && end ? Math.max(15, Math.round((end.getTime() - start.getTime()) / 60000)) : 120,
        allDay: bool(j["All day"]),
        completedAt: completed,
        address,
        discount: cents(j["Discount Amount"]),
        taxRate: Math.round(parseFloat(j["Tax Rate"] || "0") * 100) || 0,
        internalNotes: notes,
        ...(created ? { createdAt: created } : {}),
        lineItems: {
          create: items.map((it, i) => ({
            name: conditionNote(it) ? "Condition unknown" : cleanItem(it),
            serviceId: conditionNote(it) ? null : findService(it)?.id ?? null,
            vehicleId: vehicleFor(i),
            qty: 1,
            unitPrice: prices[i],
            sort: i,
          })),
        },
      },
    });
    number = job.number;
    taken.add(number);
    result.jobs++;

    const crew = [...new Set((await Promise.all(j.Assignees.split(",").map((a) => a.trim()).filter(Boolean).map((a) => (isOwnerName(a) && owner ? owner.id : crewId(a))))).filter((x): x is string => Boolean(x)))];
    if (crew.length) await db.jobAssignment.createMany({ data: crew.map((userId) => ({ jobId: job.id, userId })) });

    const paid = cents(j["Amount Paid"]);
    if (paid > 0) {
      const tip = Math.min(cents(j.Tip), paid);
      await db.payment.create({
        data: { jobId: job.id, amount: paid - tip, tip, method: "urable", title: "Paid in Urable", status: "paid", paidAt: completed ?? end ?? start ?? new Date(), note: `Urable job #${j["Job #"]}` },
      });
      result.payments++;
    }
  }

  // New jobs made in the portal continue after the highest job number.
  await db.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Job"', 'number'), GREATEST((SELECT MAX(number) FROM "Job"), 1))`);
  return result;
}
