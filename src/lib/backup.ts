import "server-only";
import { db } from "./db";
import { fmtDate, fmtTime } from "./format";
import { jobInclude, jobTotals, vehicleLabel } from "./jobs";
import { zip } from "./zip";

/**
 * A full copy of the portal's data:
 *  - spreadsheets (CSV) of customers, vehicles, jobs, line items, payments and services that open in Excel/Numbers/Sheets
 *  - everything.json: every table, row for row, so the portal can be rebuilt from it
 * Login passwords, Square tokens and phone-alert keys are left out on purpose.
 */

// Never copied into a backup file.
const SKIP_TABLES = new Set(["_prisma_migrations", "SquareConnection", "PushSubscription"]);
const SKIP_COLUMNS: Record<string, string[]> = { User: ["passwordHash"] };

const cell = (v: unknown) => {
  if (v == null) return "";
  const s = v instanceof Date ? v.toISOString() : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (header: string[], rows: unknown[][]) => "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
const usd = (cents: number) => (cents / 100).toFixed(2);

async function allTables(includePhotos: boolean) {
  const tables = await db.$queryRaw<{ table_name: string }[]>`SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' ORDER BY table_name`;
  const out: Record<string, unknown[]> = {};
  for (const { table_name: t } of tables) {
    if (SKIP_TABLES.has(t)) continue;
    const rows = await db.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "${t.replace(/"/g, "")}"`);
    out[t] = rows.map((r) => {
      const o: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r)) {
        if (SKIP_COLUMNS[t]?.includes(k)) continue;
        if (v instanceof Uint8Array) { if (includePhotos) o[k] = Buffer.from(v).toString("base64"); continue; }
        o[k] = typeof v === "bigint" ? Number(v) : v;
      }
      return o;
    });
  }
  return out;
}

export async function buildBackup({ includePhotos = false } = {}) {
  const [customers, jobs, services, payouts] = await Promise.all([
    db.customer.findMany({ include: { vehicles: true, tags: true, jobs: { select: { id: true } } }, orderBy: { name: "asc" } }),
    db.job.findMany({ include: jobInclude, orderBy: { number: "asc" } }),
    db.service.findMany({ select: { name: true, priceStandard: true, priceLarge: true, durationMins: true, active: true, category: { select: { name: true } } }, orderBy: { name: "asc" } }),
    db.payout.findMany({ include: { user: { select: { name: true } } }, orderBy: { paidAt: "asc" } }),
  ]);
  const tables = await allTables(includePhotos);
  const when = new Date();

  const files = [
    {
      name: "customers.csv",
      data: csv(
        ["Name", "Phone", "Email", "Address", "City", "Company", "Stage", "Tags", "Gets texts", "Jobs", "Notes", "Source", "Added"],
        customers.map((c) => [c.name, c.phone, c.email, c.address, c.city, c.company, c.stage, c.tags.map((t) => t.name).join("; "), c.smsConsent ? "yes" : "no", c.jobs.length, c.notes, c.source, fmtDate(c.createdAt, "yyyy-MM-dd")]),
      ),
    },
    {
      name: "vehicles.csv",
      data: csv(["Customer", "Year", "Make", "Model", "Color", "Size", "Notes"], customers.flatMap((c) => c.vehicles.map((v) => [c.name, v.year, v.make, v.model, v.color, v.size === "LARGE" ? "Large" : "Standard", v.notes]))),
    },
    {
      name: "jobs.csv",
      data: csv(
        ["Job #", "Status", "Date", "Time", "Customer", "Phone", "Address", "Vehicles", "Services", "Total", "Paid", "Tips", "Due", "Crew", "Customer notes", "Internal notes", "Created"],
        jobs.map((j) => {
          const t = jobTotals(j);
          const vehicles = [...new Set(j.lineItems.map((l) => (l.vehicle ? vehicleLabel(l.vehicle) : null)).filter(Boolean))].join("; ");
          return [
            j.number, j.status, j.scheduledAt ? fmtDate(j.scheduledAt, "yyyy-MM-dd") : "", j.scheduledAt ? fmtTime(j.scheduledAt) : "",
            j.customer.name, j.customer.phone, j.address ?? j.customer.address, vehicles,
            j.lineItems.map((l) => (l.qty > 1 ? `${l.qty} x ${l.name}` : l.name)).join("; "),
            usd(t.total), usd(t.paid), usd(t.tips), usd(t.due), j.assignments.map((a) => a.user.name).join("; "),
            j.customerNotes, j.internalNotes, fmtDate(j.createdAt, "yyyy-MM-dd"),
          ];
        }),
      ),
    },
    {
      name: "line-items.csv",
      data: csv(["Job #", "Item", "Vehicle", "Qty", "Price", "Line total"], jobs.flatMap((j) => j.lineItems.map((l) => [j.number, l.name, l.vehicle ? vehicleLabel(l.vehicle) : "", l.qty, usd(l.unitPrice), usd(l.qty * l.unitPrice)]))),
    },
    {
      name: "payments.csv",
      data: csv(
        ["Job #", "Customer", "Date", "Method", "Title", "Amount", "Tip", "Refunded", "Status", "Card", "Comment", "Square payment id"],
        jobs.flatMap((j) => j.payments.map((p) => [j.number, j.customer.name, fmtDate(p.paidAt, "yyyy-MM-dd"), p.method, p.title, usd(p.amount), usd(p.tip), usd(p.refunded), p.status, p.cardLabel, p.note, p.squarePaymentId])),
      ),
    },
    {
      name: "payouts.csv",
      data: csv(["Date", "Employee", "Amount", "Method", "Note"], payouts.map((p) => [fmtDate(p.paidAt, "yyyy-MM-dd"), p.user.name, usd(p.amount), p.method, p.note])),
    },
    {
      name: "services.csv",
      data: csv(["Name", "Category", "Price", "Large SUV price", "Minutes", "Active"], services.map((s) => [s.name, s.category.name, usd(s.priceStandard), s.priceLarge != null ? usd(s.priceLarge) : "", s.durationMins, s.active ? "yes" : "no"])),
    },
    { name: "everything.json", data: JSON.stringify({ app: "quickwash-portal", version: 1, createdAt: when.toISOString(), includesPhotos: includePhotos, tables }) },
    {
      name: "README.txt",
      data: `Quickwash portal backup, ${fmtDate(when, "MMM d, yyyy")} ${fmtTime(when)}\r\n\r\nThe .csv files open in Excel, Numbers or Google Sheets.\r\neverything.json is a complete copy of every table (${Object.keys(tables).length} tables) and is what the portal is rebuilt from.\r\n${includePhotos ? "Job photos are included in everything.json." : "Job photos are not in this file (download with photos from Backups to include them)."}\r\nPasswords, Square tokens and phone-alert keys are never included.\r\n`,
    },
  ];
  return { buffer: zip(files), stats: { customers: customers.length, jobs: jobs.length, payments: jobs.reduce((s, j) => s + j.payments.length, 0) } };
}

export const backupName = (d = new Date()) => `quickwash-backup-${fmtDate(d, "yyyy-MM-dd")}.zip`;
