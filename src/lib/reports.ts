import "server-only";
import { addDays, addMonths, addYears, differenceInCalendarDays, format, parseISO, startOfMonth, startOfWeek, startOfYear } from "date-fns";
import { db } from "@/lib/db";
import { fmtDate, fromLocal, localDay, money, STATUS_LABEL } from "@/lib/format";
import { isSettled, jobInclude, jobTotals } from "@/lib/jobs";
import { jobSplit } from "@/lib/payouts";
import { METHOD } from "@/app/admin/jobs/[id]/PaymentsTab";

/**
 * Reports, modeled on Urable's Analytics:
 * - Jobs completed: by the day a job was marked Completed. Total = job total without tips (tax, fees and
 *   discounts included, paid or not). Amount paid = money received, tips included.
 * - Jobs pipeline: quotes, scheduled and in-progress jobs by their scheduled day (future dates allowed),
 *   with the deposits already collected on them.
 * - Payments: by the day a payment was recorded, whatever the job's status. Every status.
 * - Products & services: line items on completed jobs, by category, with the time they take.
 * - Customers: new customers, who was served and who came back, top customers by job totals.
 * - Employees: per person on completed jobs: jobs, hours, job totals, commission and tips (payout rules).
 * Every date is New York time.
 */

export const REPORTS = [
  { key: "completed", label: "Jobs completed" },
  { key: "pipeline", label: "Jobs pipeline" },
  { key: "payments", label: "Payments" },
  { key: "services", label: "Products & services" },
  { key: "customers", label: "Customers" },
  { key: "employees", label: "Employees" },
] as const;
export type ReportKey = (typeof REPORTS)[number]["key"];

export const RANGES = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This week" },
  { key: "last_week", label: "Last week" },
  { key: "this_month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "this_year", label: "This year" },
  { key: "last_year", label: "Last year" },
  { key: "next_30", label: "Next 30 days" },
  { key: "all", label: "All time" },
  { key: "custom", label: "Custom" },
] as const;

export type Group = "day" | "week" | "month";
export type Params = { r?: string; range?: string; from?: string; to?: string; group?: string; source?: string; type?: string; method?: string; status?: string };

/** A day string ("2026-12-08") as a plain date-fns date (noon, so DST never moves it). */
const day = (s: string) => parseISO(`${s}T12:00:00`);
const ymd = (d: Date) => format(d, "yyyy-MM-dd");
const isYmd = (s?: string) => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));

/** Resolve the chosen range to New York day strings, inclusive. `from` null = since the beginning. */
export function resolveRange(p: Params, weekStartsOn: 0 | 1, earliest: string) {
  const today = localDay();
  const t = day(today);
  const wk = (d: Date) => startOfWeek(d, { weekStartsOn });
  let from: string;
  let to: string;
  let key = RANGES.some((r) => r.key === p.range) ? p.range! : "this_year";
  switch (key) {
    case "today": from = to = today; break;
    case "yesterday": from = to = ymd(addDays(t, -1)); break;
    case "this_week": from = ymd(wk(t)); to = ymd(addDays(wk(t), 6)); break;
    case "last_week": from = ymd(addDays(wk(t), -7)); to = ymd(addDays(wk(t), -1)); break;
    case "this_month": from = ymd(startOfMonth(t)); to = ymd(addDays(addMonths(startOfMonth(t), 1), -1)); break;
    case "last_month": from = ymd(addMonths(startOfMonth(t), -1)); to = ymd(addDays(startOfMonth(t), -1)); break;
    case "last_year": from = ymd(addYears(startOfYear(t), -1)); to = ymd(addDays(startOfYear(t), -1)); break;
    case "next_30": from = today; to = ymd(addDays(t, 29)); break;
    case "all": from = earliest < today ? earliest : today; to = today; break;
    case "custom":
      if (isYmd(p.from) && isYmd(p.to)) { from = p.from! <= p.to! ? p.from! : p.to!; to = p.from! <= p.to! ? p.to! : p.from!; break; }
      key = "this_year";
    // falls through
    default: from = ymd(startOfYear(t)); to = ymd(addDays(addYears(startOfYear(t), 1), -1));
  }
  const days = differenceInCalendarDays(day(to), day(from)) + 1;
  const auto: Group = days <= 31 ? "day" : days <= 120 ? "week" : "month";
  const group: Group = p.group === "day" || p.group === "week" || p.group === "month" ? p.group : auto;
  return { key, from, to, group, start: fromLocal(from, 0), end: fromLocal(ymd(addDays(day(to), 1)), 0) };
}
export type Range = ReturnType<typeof resolveRange>;

/** Chart buckets covering the range, each with its label. Too many days falls back to weeks/months. */
function buckets(r: Range, weekStartsOn: 0 | 1) {
  const days = differenceInCalendarDays(day(r.to), day(r.from)) + 1;
  let g = r.group;
  if (g === "day" && days > 93) g = "week";
  if (g === "week" && days > 730) g = "month";
  const keyOf = (s: string) => (g === "month" ? s.slice(0, 7) : g === "week" ? ymd(startOfWeek(day(s), { weekStartsOn })) : s);
  const list: { key: string; label: string; long: string }[] = [];
  const seen = new Set<string>();
  for (let d = day(r.from); d <= day(r.to); d = g === "month" ? addMonths(startOfMonth(d), 1) : addDays(d, 1)) {
    const k = keyOf(ymd(d));
    if (seen.has(k)) continue;
    seen.add(k);
    const kd = g === "month" ? day(`${k}-01`) : day(k);
    list.push({
      key: k,
      label: g === "month" ? format(kd, days > 366 ? "MMM yy" : "MMM") : format(kd, "M/d"),
      long: g === "month" ? format(kd, "MMMM yyyy") : g === "week" ? `Week of ${format(kd, "MMM d, yyyy")}` : format(kd, "EEE, MMM d, yyyy"),
    });
  }
  return { group: g, list, keyOf };
}

export type Bar = { key: string; label: string; long: string; value: number; count: number };
export type Tile = { label: string; value: string; sub?: string };
export type Column = { key: string; label: string; align?: "right"; money?: boolean };
export type Row = Record<string, string | number | null> & { _href?: string | null };
export type Report = {
  tiles: Tile[];
  chart?: { title: string; bars: Bar[]; money: boolean };
  breakdown?: { title: string; items: { label: string; value: number; sub?: string }[]; money: boolean };
  columns: Column[];
  rows: Row[];
  totals?: Row;
  note?: string;
};

function series(r: Range, weekStartsOn: 0 | 1, points: { at: Date; value: number }[]): Bar[] {
  const b = buckets(r, weekStartsOn);
  const map = new Map(b.list.map((x) => [x.key, { ...x, value: 0, count: 0 }]));
  for (const p of points) {
    const m = map.get(b.keyOf(localDay(p.at)));
    if (m) { m.value += p.value; m.count++; }
  }
  return [...map.values()];
}

const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "0%");
const hrs = (mins: number) => Math.round((mins / 60) * 10) / 10;
const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
const jobType = (mobile: boolean) => (mobile ? "Field" : "Shop");

/** When a completed job counts: the day it was marked Completed (imported jobs without one use their scheduled day). */
const doneAt = (j: { completedAt: Date | null; scheduledAt: Date | null; updatedAt: Date }) => j.completedAt ?? j.scheduledAt ?? j.updatedAt;

async function completedJobs(r: Range, p: Params) {
  const jobs = await db.job.findMany({
    where: {
      status: "COMPLETED",
      OR: [{ completedAt: { gte: r.start, lt: r.end } }, { completedAt: null, scheduledAt: { gte: r.start, lt: r.end } }],
      ...(p.source === "online" ? { source: "online" } : {}),
      ...(p.type === "field" ? { mobile: true } : p.type === "shop" ? { mobile: false } : {}),
    },
    include: { ...jobInclude, lineItems: { include: { vehicle: true, service: { include: { category: true } } }, orderBy: { sort: "asc" } } },
  });
  return jobs.sort((a, b) => doneAt(a).getTime() - doneAt(b).getTime());
}

export async function buildReport(key: ReportKey, r: Range, p: Params, weekStartsOn: 0 | 1): Promise<Report> {
  switch (key) {
    case "completed": return completedReport(r, p, weekStartsOn);
    case "pipeline": return pipelineReport(r, p, weekStartsOn);
    case "payments": return paymentsReport(r, p, weekStartsOn);
    case "services": return servicesReport(r, p);
    case "customers": return customersReport(r, p, weekStartsOn);
    case "employees": return employeesReport(r, p);
  }
}

async function completedReport(r: Range, p: Params, w: 0 | 1): Promise<Report> {
  const jobs = await completedJobs(r, p);
  const rows = jobs.map((j) => {
    const t = jobTotals(j);
    return { j, t, paid: t.paid + t.tips };
  });
  const total = sum(rows, (x) => x.t.total);
  const tax = sum(rows, (x) => x.t.tax);
  const paid = sum(rows, (x) => x.paid);
  const tips = sum(rows, (x) => x.t.tips);
  const due = sum(rows, (x) => x.t.due);
  return {
    tiles: [
      { label: "Jobs", value: String(jobs.length), sub: jobs.length ? `${money(Math.round(total / jobs.length))} average` : undefined },
      { label: "Total", value: money(total), sub: "tax, fees & discounts in, tips out" },
      { label: "Amount paid", value: money(paid), sub: due ? `${money(due)} still due` : "tips included" },
      { label: "Tax", value: money(tax) },
      { label: "Tips", value: money(tips) },
    ],
    chart: { title: "Total by completion date", money: true, bars: series(r, w, rows.map((x) => ({ at: doneAt(x.j), value: x.t.total }))) },
    columns: [
      { key: "date", label: "Completed" }, { key: "job", label: "Job #" }, { key: "customer", label: "Customer" }, { key: "crew", label: "Assigned" },
      { key: "type", label: "Type" }, { key: "source", label: "Booked" },
      { key: "subtotal", label: "Subtotal", align: "right", money: true }, { key: "tax", label: "Tax", align: "right", money: true },
      { key: "total", label: "Total", align: "right", money: true }, { key: "paid", label: "Amount paid", align: "right", money: true },
      { key: "tip", label: "Tip", align: "right", money: true }, { key: "due", label: "Due", align: "right", money: true },
    ],
    rows: rows.map(({ j, t, paid }) => ({
      _href: `/admin/jobs/${j.id}`,
      date: fmtDate(doneAt(j), "M/d/yyyy"), job: j.number, customer: j.customer.name, crew: j.assignments.map((a) => a.user.name).sort().join(", "),
      type: jobType(j.mobile), source: j.source === "online" ? "Online" : j.source === "urable" ? "Urable" : "Staff",
      subtotal: t.afterDiscount, tax: t.tax, total: t.total, paid, tip: t.tips, due: t.due,
    })),
    totals: { date: "Total", job: `${jobs.length} jobs`, subtotal: sum(rows, (x) => x.t.afterDiscount), tax, total, paid, tip: tips, due },
  };
}

async function pipelineReport(r: Range, p: Params, w: 0 | 1): Promise<Report> {
  const jobs = await db.job.findMany({
    where: {
      status: { in: ["QUOTE", "SCHEDULED", "IN_PROGRESS"] },
      OR: [{ scheduledAt: { gte: r.start, lt: r.end } }, { scheduledAt: null, createdAt: { gte: r.start, lt: r.end } }],
      ...(p.source === "online" ? { source: "online" } : {}),
      ...(p.type === "field" ? { mobile: true } : p.type === "shop" ? { mobile: false } : {}),
    },
    include: jobInclude,
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
  });
  const rows = jobs.map((j) => ({ j, t: jobTotals(j) }));
  const by = (s: string) => rows.filter((x) => x.j.status === s);
  const tile = (s: "QUOTE" | "SCHEDULED" | "IN_PROGRESS") => {
    const xs = by(s);
    return { label: STATUS_LABEL[s], value: money(sum(xs, (x) => x.t.total)), sub: `${xs.length} job${xs.length === 1 ? "" : "s"}` };
  };
  const deposits = sum(rows, (x) => x.t.paid);
  return {
    tiles: [
      { label: "Pipeline value", value: money(sum(rows, (x) => x.t.total)), sub: `${jobs.length} open jobs` },
      tile("QUOTE"), tile("SCHEDULED"), tile("IN_PROGRESS"),
      { label: "Deposits collected", value: money(deposits), sub: "already paid on these jobs" },
    ],
    chart: { title: "Value by scheduled date", money: true, bars: series(r, w, rows.map((x) => ({ at: x.j.scheduledAt ?? x.j.createdAt, value: x.t.total }))) },
    note: "Quotes without a date count on the day they were created.",
    columns: [
      { key: "date", label: "Scheduled" }, { key: "job", label: "Job #" }, { key: "status", label: "Status" }, { key: "customer", label: "Customer" },
      { key: "crew", label: "Assigned" }, { key: "type", label: "Type" }, { key: "source", label: "Booked" },
      { key: "total", label: "Total", align: "right", money: true }, { key: "deposit", label: "Deposit paid", align: "right", money: true }, { key: "due", label: "Due", align: "right", money: true },
    ],
    rows: rows.map(({ j, t }) => ({
      _href: `/admin/jobs/${j.id}`,
      date: j.scheduledAt ? fmtDate(j.scheduledAt, "M/d/yyyy") : `Not scheduled (created ${fmtDate(j.createdAt, "M/d/yyyy")})`,
      job: j.number, status: STATUS_LABEL[j.status], customer: j.customer.name, crew: j.assignments.map((a) => a.user.name).sort().join(", "),
      type: jobType(j.mobile), source: j.source === "online" ? "Online" : j.source === "urable" ? "Urable" : "Staff",
      total: t.total, deposit: t.paid, due: t.due,
    })),
    totals: { date: "Total", job: `${jobs.length} jobs`, total: sum(rows, (x) => x.t.total), deposit: deposits, due: sum(rows, (x) => x.t.due) },
  };
}

export const PAYMENT_STATUS: Record<string, string> = { paid: "Paid", pending: "Pending", past_due: "Past due", failed: "Failed", refunded: "Refunded", partial_refund: "Partial refund", canceled: "Voided" };

/** Payment methods that have been used, for the filter. */
export async function usedMethods() {
  const g = await db.payment.groupBy({ by: ["method"] });
  return g.map((x) => ({ key: x.method, label: METHOD[x.method] ?? x.method })).sort((a, b) => a.label.localeCompare(b.label));
}

async function paymentsReport(r: Range, p: Params, w: 0 | 1): Promise<Report> {
  const now = new Date();
  const all = await db.payment.findMany({
    where: { paidAt: { gte: r.start, lt: r.end }, ...(p.method ? { method: p.method } : {}) },
    include: { job: { include: { customer: true } } },
    orderBy: { paidAt: "asc" },
  });
  const view = (x: (typeof all)[number]) => (x.status === "pending" && x.dueAt && x.dueAt < now ? "past_due" : x.status);
  const list = p.status ? all.filter((x) => view(x) === p.status) : all;
  const settled = list.filter(isSettled);
  const net = (x: { amount: number; refunded: number }) => x.amount - x.refunded;
  const collected = sum(settled, net);
  const tips = sum(settled, (x) => x.tip);
  const refunded = sum(list, (x) => x.refunded);
  const pendingAmt = sum(list.filter((x) => view(x) === "pending"), (x) => x.amount);
  const pastDue = sum(list.filter((x) => view(x) === "past_due"), (x) => x.amount);
  const failed = sum(list.filter((x) => view(x) === "failed"), (x) => x.amount);
  const methods = new Map<string, number>();
  for (const x of settled) methods.set(x.method, (methods.get(x.method) ?? 0) + net(x) + x.tip);
  return {
    tiles: [
      { label: "Collected", value: money(collected + tips), sub: `${settled.length} payment${settled.length === 1 ? "" : "s"}, ${money(tips)} tips` },
      { label: "Pending", value: money(pendingAmt) },
      { label: "Past due", value: money(pastDue) },
      { label: "Failed", value: money(failed) },
      { label: "Refunded", value: money(refunded) },
    ],
    chart: { title: "Collected by payment date (tips included)", money: true, bars: series(r, w, settled.map((x) => ({ at: x.paidAt, value: net(x) + x.tip }))) },
    breakdown: { title: "By payment method", money: true, items: [...methods].map(([k, v]) => ({ label: METHOD[k] ?? k, value: v })).sort((a, b) => b.value - a.value) },
    columns: [
      { key: "date", label: "Date" }, { key: "job", label: "Job #" }, { key: "customer", label: "Customer" }, { key: "title", label: "Payment" },
      { key: "method", label: "Method" }, { key: "status", label: "Status" },
      { key: "amount", label: "Amount", align: "right", money: true }, { key: "tip", label: "Tip", align: "right", money: true },
      { key: "refunded", label: "Refunded", align: "right", money: true }, { key: "net", label: "Net", align: "right", money: true },
    ],
    rows: list.map((x) => ({
      _href: `/admin/jobs/${x.jobId}?tab=payments`,
      date: fmtDate(x.paidAt, "M/d/yyyy"), job: x.job.number, customer: x.job.customer.name, title: x.title || `Payment - Job ${x.job.number}`,
      method: (METHOD[x.method] ?? x.method) + (x.cardLabel ? ` (${x.cardLabel})` : ""), status: PAYMENT_STATUS[view(x)] ?? view(x),
      amount: x.amount, tip: x.tip, refunded: x.refunded, net: isSettled(x) ? net(x) + x.tip : 0,
    })),
    totals: { date: "Total", job: `${list.length} payments`, amount: sum(list, (x) => x.amount), tip: sum(list, (x) => x.tip), refunded, net: collected + tips },
    note: "Net counts only money received (paid, refunded or partly refunded), after refunds, with tips.",
  };
}

async function servicesReport(r: Range, p: Params): Promise<Report> {
  const jobs = await completedJobs(r, p);
  type Agg = { name: string; category: string; qty: number; revenue: number; mins: number; jobs: Set<string> };
  const items = new Map<string, Agg>();
  const cats = new Map<string, number>();
  for (const j of jobs) {
    for (const li of j.lineItems) {
      const name = li.service?.name ?? li.name;
      const category = li.service?.category.name ?? "Other items";
      const k = li.serviceId ?? `name:${li.name}`;
      const a = items.get(k) ?? { name, category, qty: 0, revenue: 0, mins: 0, jobs: new Set<string>() };
      a.qty += li.qty;
      a.revenue += li.qty * li.unitPrice;
      a.mins += (li.service?.durationMins ?? 0) * li.qty;
      a.jobs.add(j.id);
      items.set(k, a);
      cats.set(category, (cats.get(category) ?? 0) + li.qty * li.unitPrice);
    }
  }
  const list = [...items.values()].sort((a, b) => a.category.localeCompare(b.category) || b.revenue - a.revenue);
  const revenue = sum(list, (x) => x.revenue);
  const mins = sum(list, (x) => x.mins);
  const top = [...list].sort((a, b) => b.revenue - a.revenue)[0];
  return {
    tiles: [
      { label: "Line-item revenue", value: money(revenue), sub: "before discounts and tax" },
      { label: "Items sold", value: String(sum(list, (x) => x.qty)), sub: `${jobs.length} completed jobs` },
      { label: "Service time", value: `${hrs(mins)} h`, sub: "from each service's calendar time" },
      { label: "Top seller", value: top?.name ?? "None", sub: top ? money(top.revenue) : undefined },
    ],
    breakdown: { title: "Revenue by category", money: true, items: [...cats].map(([k, v]) => ({ label: k, value: v, sub: pct(v, revenue) })).sort((a, b) => b.value - a.value) },
    columns: [
      { key: "category", label: "Category" }, { key: "name", label: "Product / service" }, { key: "qty", label: "Qty", align: "right" },
      { key: "jobs", label: "Jobs", align: "right" }, { key: "hours", label: "Hours", align: "right" },
      { key: "revenue", label: "Revenue", align: "right", money: true }, { key: "share", label: "Share", align: "right" },
    ],
    rows: list.map((x) => ({ category: x.category, name: x.name, qty: x.qty, jobs: x.jobs.size, hours: hrs(x.mins), revenue: x.revenue, share: pct(x.revenue, revenue) })),
    totals: { category: "Total", qty: sum(list, (x) => x.qty), hours: hrs(mins), revenue, share: "100%" },
    note: "Counts line items on jobs completed in this range. Discounts and comps are on the job, not the item, so they show in Jobs completed.",
  };
}

async function customersReport(r: Range, p: Params, w: 0 | 1): Promise<Report> {
  const [created, jobs, firstJobs] = await Promise.all([
    db.customer.findMany({ where: { createdAt: { gte: r.start, lt: r.end } }, select: { id: true, createdAt: true } }),
    completedJobs(r, p),
    db.job.groupBy({ by: ["customerId"], where: { status: "COMPLETED" }, _min: { completedAt: true, scheduledAt: true } }),
  ]);
  const first = new Map(firstJobs.map((f) => [f.customerId, f._min.completedAt ?? f._min.scheduledAt]));
  type Agg = { id: string; name: string; jobs: number; total: number; paid: number; last: Date };
  const per = new Map<string, Agg>();
  for (const j of jobs) {
    const t = jobTotals(j);
    const a = per.get(j.customerId) ?? { id: j.customerId, name: j.customer.name, jobs: 0, total: 0, paid: 0, last: doneAt(j) };
    a.jobs++;
    a.total += t.total;
    a.paid += t.paid + t.tips;
    if (doneAt(j) > a.last) a.last = doneAt(j);
    per.set(j.customerId, a);
  }
  const list = [...per.values()].sort((a, b) => b.total - a.total);
  const returning = list.filter((c) => { const f = first.get(c.id); return f && f < r.start; }).length;
  const repeatInRange = list.filter((c) => c.jobs > 1).length;
  const total = sum(list, (c) => c.total);
  return {
    tiles: [
      { label: "New customers", value: String(created.length), sub: "added in this range" },
      { label: "Customers served", value: String(list.length), sub: `${jobs.length} completed jobs` },
      { label: "Returning", value: String(returning), sub: "had a job before this range" },
      { label: "Repeat in range", value: String(repeatInRange), sub: "2 or more jobs" },
      { label: "Average per customer", value: money(list.length ? Math.round(total / list.length) : 0) },
    ],
    chart: { title: "New customers by date added", money: false, bars: series(r, w, created.map((c) => ({ at: c.createdAt, value: 1 }))) },
    columns: [
      { key: "customer", label: "Customer" }, { key: "jobs", label: "Jobs", align: "right" }, { key: "last", label: "Last job" },
      { key: "total", label: "Total", align: "right", money: true }, { key: "paid", label: "Amount paid", align: "right", money: true }, { key: "share", label: "Share", align: "right" },
    ],
    rows: list.map((c) => ({ _href: `/admin/customers/${c.id}`, customer: c.name, jobs: c.jobs, last: fmtDate(c.last, "M/d/yyyy"), total: c.total, paid: c.paid, share: pct(c.total, total) })),
    totals: { customer: `${list.length} customers`, jobs: jobs.length, total, paid: sum(list, (c) => c.paid), share: "100%" },
    note: "Customers brought over from Urable keep the date they were added in Urable.",
  };
}

async function employeesReport(r: Range, p: Params): Promise<Report> {
  const jobs = await completedJobs(r, p);
  type Agg = { id: string; name: string; jobs: number; mins: number; total: number; commission: number; tips: number; noRate: number };
  const per = new Map<string, Agg>();
  let business = 0;
  for (const j of jobs) {
    const split = jobSplit(j);
    business += split.business;
    const t = jobTotals(j);
    for (const s of split.shares) {
      const a = per.get(s.userId) ?? { id: s.userId, name: s.name, jobs: 0, mins: 0, total: 0, commission: 0, tips: 0, noRate: 0 };
      a.jobs++;
      a.mins += j.durationMins;
      a.total += t.total;
      a.commission += s.commission;
      a.tips += s.tip;
      if (!s.rate) a.noRate++;
      per.set(s.userId, a);
    }
  }
  const list = [...per.values()].sort((a, b) => b.commission + b.tips - (a.commission + a.tips));
  const noRate = sum(list, (x) => x.noRate);
  const unassigned = jobs.filter((j) => !j.assignments.length).length;
  return {
    tiles: [
      { label: "Commission", value: money(sum(list, (x) => x.commission)), sub: `${list.length} employee${list.length === 1 ? "" : "s"}` },
      { label: "Tips", value: money(sum(list, (x) => x.tips)), sub: "split evenly per job" },
      { label: "Quickwash cut", value: money(business) },
      { label: "Hours on jobs", value: `${hrs(sum(list, (x) => x.mins))} h`, sub: "job length × each person" },
      { label: "Jobs with nobody assigned", value: String(unassigned) },
    ],
    breakdown: { title: "Commission + tips", money: true, items: list.map((x) => ({ label: x.name, value: x.commission + x.tips, sub: `${x.jobs} jobs` })) },
    columns: [
      { key: "name", label: "Employee" }, { key: "jobs", label: "Jobs", align: "right" }, { key: "hours", label: "Hours", align: "right" },
      { key: "total", label: "Job totals", align: "right", money: true }, { key: "commission", label: "Commission", align: "right", money: true },
      { key: "tips", label: "Tips", align: "right", money: true }, { key: "earned", label: "Earned", align: "right", money: true },
    ],
    rows: list.map((x) => ({ _href: `/admin/payouts/${x.id}`, name: x.name, jobs: x.jobs, hours: hrs(x.mins), total: x.total, commission: x.commission, tips: x.tips, earned: x.commission + x.tips })),
    totals: { name: "Total", jobs: sum(list, (x) => x.jobs), hours: hrs(sum(list, (x) => x.mins)), total: sum(list, (x) => x.total), commission: sum(list, (x) => x.commission), tips: sum(list, (x) => x.tips), earned: sum(list, (x) => x.commission + x.tips) },
    note: `By completion date, whether or not the customer has paid yet (Payouts counts a job once it's fully paid).${noRate ? ` ${noRate} job assignment${noRate === 1 ? " has" : "s have"} a 0% rate, which includes jobs brought over from Urable, so commission on ${noRate === 1 ? "it" : "them"} shows $0.` : ""}`,
  };
}

/** Earliest day anything happened, for "All time". */
export async function earliestDay() {
  const [j, p, c] = await Promise.all([
    db.job.aggregate({ _min: { scheduledAt: true, completedAt: true, createdAt: true } }),
    db.payment.aggregate({ _min: { paidAt: true } }),
    db.customer.aggregate({ _min: { createdAt: true } }),
  ]);
  const ds = [j._min.scheduledAt, j._min.completedAt, j._min.createdAt, p._min.paidAt, c._min.createdAt].filter((d): d is Date => Boolean(d));
  return ds.length ? localDay(new Date(Math.min(...ds.map((d) => d.getTime())))) : localDay();
}

/** CSV text for a report's table (money as plain dollars). */
export function toCsv(rep: Report) {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const cell = (c: Column, row: Row) => {
    const v = row[c.key];
    return c.money && typeof v === "number" ? (v / 100).toFixed(2) : v;
  };
  const lines = [rep.columns.map((c) => esc(c.label)).join(",")];
  for (const row of rep.rows) lines.push(rep.columns.map((c) => esc(cell(c, row))).join(","));
  if (rep.totals) lines.push(rep.columns.map((c) => esc(cell(c, rep.totals!))).join(","));
  return lines.join("\r\n") + "\r\n";
}
