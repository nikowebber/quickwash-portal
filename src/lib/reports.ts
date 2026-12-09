import "server-only";
import { addDays, addMonths, addYears, differenceInCalendarDays, format, parseISO, startOfMonth, startOfWeek, startOfYear } from "date-fns";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fmtDate, fromLocal, localDay, money, STATUS_LABEL } from "@/lib/format";
import { isSettled, jobInclude, jobTotals } from "@/lib/jobs";
import { earnings, jobSplit } from "@/lib/payouts";
import { METHOD } from "@/app/admin/jobs/[id]/PaymentsTab";

/**
 * Reports, laid out like Urable's Analytics: tabs across the top (Jobs, Customers, Payments,
 * Products/Services, Employees), one filter bar (Online bookings, Type, Sold by, View, Date range),
 * and on each tab cards with charts and a Totals list under them.
 * - Jobs completed count on the day a job was marked Completed. Total = job total without tips
 *   (tax, fees and discounts in, paid or not). Amount paid = money received, tips included.
 * - Pipeline = quotes, scheduled and in-progress jobs by their scheduled day.
 * - Payments count on the day they were recorded, whatever the job's status.
 * - Employee commission uses the Payouts rules and dates (a job counts once it's fully paid, from
 *   the payouts start date), so the numbers match the Payouts page.
 * Every date is New York time.
 */

export const TABS = [
  { key: "jobs", label: "Jobs" },
  { key: "customers", label: "Customers" },
  { key: "payments", label: "Payments" },
  { key: "services", label: "Products/Services" },
  { key: "employees", label: "Employees" },
] as const;
export type TabKey = (typeof TABS)[number]["key"];

export const RANGES = [
  { key: "this_month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "last_30", label: "Last 30 days" },
  { key: "this_year", label: "This year" },
  { key: "last_year", label: "Last year" },
  { key: "last_12", label: "Last 12 months" },
  { key: "all", label: "All time" },
  { key: "custom", label: "Custom dates" },
] as const;

export type View = "day" | "week" | "month";
export type Params = { tab?: string; range?: string; from?: string; to?: string; view?: string; online?: string; type?: string; emp?: string; method?: string; card?: string };

const day = (s: string) => parseISO(`${s}T12:00:00`);
const ymd = (d: Date) => format(d, "yyyy-MM-dd");
const isYmd = (s?: string) => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));

/** The chosen range as New York day strings (inclusive) and UTC instants. */
export function resolveRange(p: Params, weekStartsOn: 0 | 1, earliest: string) {
  const today = localDay();
  const t = day(today);
  let key: string = RANGES.some((r) => r.key === p.range) ? p.range! : "this_year";
  let from: string;
  let to: string;
  switch (key) {
    case "this_month": from = ymd(startOfMonth(t)); to = ymd(addDays(addMonths(startOfMonth(t), 1), -1)); break;
    case "last_month": from = ymd(addMonths(startOfMonth(t), -1)); to = ymd(addDays(startOfMonth(t), -1)); break;
    case "last_30": from = ymd(addDays(t, -29)); to = today; break;
    case "last_year": from = ymd(addYears(startOfYear(t), -1)); to = ymd(addDays(startOfYear(t), -1)); break;
    case "last_12": from = ymd(addDays(addMonths(t, -12), 1)); to = today; break;
    case "all": from = earliest < today ? earliest : today; to = today; break;
    case "custom":
      if (isYmd(p.from) && isYmd(p.to)) { [from, to] = p.from! <= p.to! ? [p.from!, p.to!] : [p.to!, p.from!]; break; }
      key = "this_year";
    // falls through
    default: from = ymd(startOfYear(t)); to = ymd(addDays(addYears(startOfYear(t), 1), -1));
  }
  const days = differenceInCalendarDays(day(to), day(from)) + 1;
  const view: View = p.view === "day" || p.view === "week" || p.view === "month" ? p.view : days <= 45 ? "day" : days <= 120 ? "week" : "month";
  return { key, from, to, view, days, weekStartsOn, start: fromLocal(from, 0), end: fromLocal(ymd(addDays(day(to), 1)), 0) };
}
export type Range = ReturnType<typeof resolveRange>;

/* ---------- shapes the page draws ---------- */

export type Series = { name: string; values: number[] };
export type Chart = { title: string; axis: string; money: boolean; labels: string[]; long: string[]; series: Series[] };
export type Total = { label: string; value: string; strong?: boolean };
export type Column = { key: string; label: string; align?: "right"; money?: boolean };
export type Row = Record<string, string | number | null> & { _href?: string | null };
export type Table = { columns: Column[]; rows: Row[]; totals?: Row };
export type Card = { title: string; charts: Chart[]; totals: Total[]; table?: Table; note?: string };

/** Time buckets for the chart. */
function buckets(r: Range) {
  const keyOf = (s: string) => (r.view === "month" ? s.slice(0, 7) : r.view === "week" ? ymd(startOfWeek(day(s), { weekStartsOn: r.weekStartsOn })) : s);
  const keys: string[] = [];
  const labels: string[] = [];
  const long: string[] = [];
  const seen = new Set<string>();
  for (let d = day(r.from); d <= day(r.to); d = r.view === "month" ? addMonths(startOfMonth(d), 1) : addDays(d, 1)) {
    const k = keyOf(ymd(d));
    if (seen.has(k)) continue;
    seen.add(k);
    const kd = r.view === "month" ? day(`${k}-01`) : day(k);
    keys.push(k);
    labels.push(r.view === "month" ? format(kd, "MMM yy") : format(kd, "M/d/yy"));
    long.push(r.view === "month" ? format(kd, "MMMM yyyy") : r.view === "week" ? `Week of ${format(kd, "MMM d, yyyy")}` : format(kd, "EEE, MMM d, yyyy"));
  }
  return { keys, labels, long, keyOf };
}

/** One chart over time: each series sums its points into the range's buckets. */
function timeChart(r: Range, title: string, axis: string, isMoney: boolean, series: { name: string; points: { at: Date; value: number }[] }[]): Chart {
  const b = buckets(r);
  const index = new Map(b.keys.map((k, i) => [k, i]));
  return {
    title, axis, money: isMoney, labels: b.labels, long: b.long,
    series: series.map((s) => {
      const values = b.keys.map(() => 0);
      for (const p of s.points) {
        const i = index.get(b.keyOf(localDay(p.at)));
        if (i != null) values[i] += p.value;
      }
      return { name: s.name, values };
    }),
  };
}

/** A chart over categories (status, method, employee…). */
const catChart = (title: string, axis: string, isMoney: boolean, labels: string[], series: Series[]): Chart => ({ title, axis, money: isMoney, labels, long: labels, series });

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "0%");
const hrs = (mins: number) => Math.round((mins / 60) * 10) / 10;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const booked = (s: string) => (s === "online" ? "Online" : s === "urable" ? "Urable" : "Staff");

/** When a completed job counts: the day it was marked Completed (imported jobs without one use their scheduled day). */
const doneAt = (j: { completedAt: Date | null; scheduledAt: Date | null; updatedAt: Date }) => j.completedAt ?? j.scheduledAt ?? j.updatedAt;

/** Online bookings, Type and Sold by filters, as a job where-clause. */
function jobFilter(p: Params): Prisma.JobWhereInput {
  return {
    ...(p.online === "1" ? { source: "online" } : {}),
    ...(p.type === "field" ? { mobile: true } : p.type === "shop" ? { mobile: false } : {}),
    ...(p.emp ? { assignments: { some: { userId: p.emp } } } : {}),
  };
}

const fullInclude = { ...jobInclude, lineItems: { include: { vehicle: true, service: { include: { category: true } } }, orderBy: { sort: "asc" as const } } };

async function completedJobs(r: Range, p: Params) {
  const jobs = await db.job.findMany({
    where: {
      status: "COMPLETED",
      AND: [jobFilter(p), { OR: [{ completedAt: { gte: r.start, lt: r.end } }, { completedAt: null, scheduledAt: { gte: r.start, lt: r.end } }] }],
    },
    include: fullInclude,
  });
  return jobs.sort((a, b) => doneAt(a).getTime() - doneAt(b).getTime());
}

export async function buildTab(tab: TabKey, r: Range, p: Params): Promise<Card[]> {
  switch (tab) {
    case "jobs": return jobsTab(r, p);
    case "customers": return customersTab(r, p);
    case "payments": return paymentsTab(r, p);
    case "services": return servicesTab(r, p);
    case "employees": return employeesTab(r, p);
  }
}

/* ---------- Jobs ---------- */

async function jobsTab(r: Range, p: Params): Promise<Card[]> {
  const [open, done] = await Promise.all([
    db.job.findMany({
      where: { status: { in: ["QUOTE", "SCHEDULED", "IN_PROGRESS"] }, AND: [jobFilter(p), { OR: [{ scheduledAt: { gte: r.start, lt: r.end } }, { scheduledAt: null, createdAt: { gte: r.start, lt: r.end } }] }] },
      include: jobInclude,
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
    }),
    completedJobs(r, p),
  ]);

  const stages = ["QUOTE", "SCHEDULED", "IN_PROGRESS"] as const;
  const openRows = open.map((j) => ({ j, t: jobTotals(j) }));
  const of = (s: string) => openRows.filter((x) => x.j.status === s);
  const pipeline: Card = {
    title: "Jobs Pipeline",
    charts: [
      catChart("Jobs", "Jobs", false, stages.map((s) => STATUS_LABEL[s]), [{ name: "Jobs", values: stages.map((s) => of(s).length) }]),
      catChart("Value", "Revenue", true, stages.map((s) => STATUS_LABEL[s]), [
        { name: "Total", values: stages.map((s) => sum(of(s), (x) => x.t.total)) },
        { name: "Deposits", values: stages.map((s) => sum(of(s), (x) => x.t.paid)) },
      ]),
    ],
    totals: [
      ...stages.map((s) => ({ label: `${STATUS_LABEL[s]} (${of(s).length})`, value: money(sum(of(s), (x) => x.t.total)) })),
      { label: "Deposits collected", value: money(sum(openRows, (x) => x.t.paid)) },
      { label: `Pipeline total (${open.length})`, value: money(sum(openRows, (x) => x.t.total)), strong: true },
    ],
    table: {
      columns: [
        { key: "date", label: "Scheduled" }, { key: "job", label: "Job #" }, { key: "status", label: "Status" }, { key: "customer", label: "Customer" },
        { key: "crew", label: "Assigned" }, { key: "total", label: "Total", align: "right", money: true }, { key: "deposit", label: "Deposit", align: "right", money: true },
      ],
      rows: openRows.map(({ j, t }) => ({
        _href: `/admin/jobs/${j.id}`, date: j.scheduledAt ? fmtDate(j.scheduledAt, "M/d/yyyy") : "Not scheduled", job: j.number,
        status: STATUS_LABEL[j.status], customer: j.customer.name, crew: crewNames(j), total: t.total, deposit: t.paid,
      })),
    },
    note: "By scheduled date, so pick a range that reaches into the future to see what's coming. Quotes without a date count on the day they were made.",
  };

  const doneRows = done.map((j) => ({ j, t: jobTotals(j) }));
  const total = sum(doneRows, (x) => x.t.total);
  const paid = sum(doneRows, (x) => x.t.paid + x.t.tips);
  const tips = sum(doneRows, (x) => x.t.tips);
  const tax = sum(doneRows, (x) => x.t.tax);
  const completed: Card = {
    title: "Jobs Completed",
    charts: [
      timeChart(r, "Jobs completed", "Jobs", false, [{ name: "Jobs Completed", points: done.map((j) => ({ at: doneAt(j), value: 1 })) }]),
      timeChart(r, "Revenue", "Revenue", true, [
        { name: "Total", points: doneRows.map((x) => ({ at: doneAt(x.j), value: x.t.total })) },
        { name: "Amount Paid", points: doneRows.map((x) => ({ at: doneAt(x.j), value: x.t.paid + x.t.tips })) },
      ]),
    ],
    totals: [
      { label: "Jobs Completed", value: String(done.length) },
      { label: "Tax", value: money(tax) },
      { label: "Tip", value: money(tips) },
      { label: "Amount Paid", value: money(paid) },
      { label: "Total", value: money(total), strong: true },
    ],
    table: {
      columns: [
        { key: "date", label: "Completed" }, { key: "job", label: "Job #" }, { key: "customer", label: "Customer" }, { key: "crew", label: "Assigned" },
        { key: "type", label: "Type" }, { key: "source", label: "Booked" }, { key: "tax", label: "Tax", align: "right", money: true },
        { key: "total", label: "Total", align: "right", money: true }, { key: "paid", label: "Amount paid", align: "right", money: true },
        { key: "tip", label: "Tip", align: "right", money: true }, { key: "due", label: "Due", align: "right", money: true },
      ],
      rows: doneRows.map(({ j, t }) => ({
        _href: `/admin/jobs/${j.id}`, date: fmtDate(doneAt(j), "M/d/yyyy"), job: j.number, customer: j.customer.name, crew: crewNames(j),
        type: j.mobile ? "Field" : "Shop", source: booked(j.source), tax: t.tax, total: t.total, paid: t.paid + t.tips, tip: t.tips, due: t.due,
      })),
      totals: { date: "Total", job: plural(done.length, "job"), tax, total, paid, tip: tips, due: sum(doneRows, (x) => x.t.due) },
    },
    note: "Total includes tax, fees and discounts but not tips, whether or not it's been paid. Amount Paid includes tips.",
  };
  return [completed, pipeline];
}

const crewNames = (j: { assignments: { user: { name: string } }[] }) => j.assignments.map((a) => a.user.name).sort().join(", ");

/* ---------- Customers ---------- */

async function customersTab(r: Range, p: Params): Promise<Card[]> {
  const [created, jobs, firsts] = await Promise.all([
    db.customer.findMany({ where: { createdAt: { gte: r.start, lt: r.end }, ...(p.online === "1" ? { jobs: { some: { source: "online" } } } : {}) }, select: { id: true, createdAt: true } }),
    completedJobs(r, p),
    db.job.groupBy({ by: ["customerId"], where: { status: "COMPLETED" }, _min: { completedAt: true, scheduledAt: true } }),
  ]);
  const first = new Map(firsts.map((f) => [f.customerId, f._min.completedAt ?? f._min.scheduledAt]));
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
  const isReturning = (c: Agg) => { const f = first.get(c.id); return Boolean(f && f < r.start); };
  const returning = list.filter(isReturning).length;
  const total = sum(list, (c) => c.total);
  const firstTimers = jobs.filter((j) => { const f = first.get(j.customerId); return !f || f >= r.start; });

  return [
    {
      title: "New Customers",
      charts: [
        timeChart(r, "Customers added", "Customers", false, [{ name: "New Customers", points: created.map((c) => ({ at: c.createdAt, value: 1 })) }]),
        timeChart(r, "Jobs by new and returning customers", "Jobs", false, [
          { name: "New", points: firstTimers.map((j) => ({ at: doneAt(j), value: 1 })) },
          { name: "Returning", points: jobs.filter((j) => !firstTimers.includes(j)).map((j) => ({ at: doneAt(j), value: 1 })) },
        ]),
      ],
      totals: [
        { label: "New Customers", value: String(created.length) },
        { label: "Customers served", value: String(list.length) },
        { label: "Returning (had a job before this range)", value: String(returning) },
        { label: "Came back in this range (2+ jobs)", value: String(list.filter((c) => c.jobs > 1).length) },
        { label: "Average per customer", value: money(list.length ? Math.round(total / list.length) : 0), strong: true },
      ],
      note: "Customers brought over from Urable keep the date they were added in Urable.",
    },
    {
      title: "Top Customers",
      charts: [catChart("Top 10 by total", "Revenue", true, list.slice(0, 10).map((c) => c.name), [
        { name: "Total", values: list.slice(0, 10).map((c) => c.total) },
        { name: "Amount Paid", values: list.slice(0, 10).map((c) => c.paid) },
      ])],
      totals: [{ label: "Customers", value: String(list.length) }, { label: "Total", value: money(total), strong: true }],
      table: {
        columns: [
          { key: "customer", label: "Customer" }, { key: "jobs", label: "Jobs", align: "right" }, { key: "last", label: "Last job" }, { key: "kind", label: "" },
          { key: "total", label: "Total", align: "right", money: true }, { key: "paid", label: "Amount paid", align: "right", money: true }, { key: "share", label: "Share", align: "right" },
        ],
        rows: list.map((c) => ({ _href: `/admin/customers/${c.id}`, customer: c.name, jobs: c.jobs, last: fmtDate(c.last, "M/d/yyyy"), kind: isReturning(c) ? "Returning" : "New", total: c.total, paid: c.paid, share: pct(c.total, total) })),
        totals: { customer: plural(list.length, "customer"), jobs: jobs.length, total, paid: sum(list, (c) => c.paid), share: "100%" },
      },
    },
  ];
}

/* ---------- Payments ---------- */

export const PAYMENT_STATUS: Record<string, string> = { paid: "Paid", pending: "Pending", past_due: "Past due", failed: "Failed", refunded: "Refunded", partial_refund: "Partial refund", canceled: "Voided" };

export async function usedMethods() {
  const g = await db.payment.groupBy({ by: ["method"] });
  return g.map((x) => ({ key: x.method, label: METHOD[x.method] ?? x.method })).sort((a, b) => a.label.localeCompare(b.label));
}

async function paymentsTab(r: Range, p: Params): Promise<Card[]> {
  const now = new Date();
  const list = await db.payment.findMany({
    where: { paidAt: { gte: r.start, lt: r.end }, ...(p.method ? { method: p.method } : {}), job: jobFilter(p) },
    include: { job: { include: { customer: true } } },
    orderBy: { paidAt: "asc" },
  });
  const view = (x: (typeof list)[number]) => (x.status === "pending" && x.dueAt && x.dueAt < now ? "past_due" : x.status);
  const settled = list.filter(isSettled);
  const net = (x: { amount: number; refunded: number }) => x.amount - x.refunded;
  const by = (s: string) => list.filter((x) => view(x) === s);
  const collected = sum(settled, net);
  const tips = sum(settled, (x) => x.tip);

  const methods = new Map<string, { n: number; amt: number; tip: number }>();
  for (const x of settled) {
    const m = methods.get(x.method) ?? { n: 0, amt: 0, tip: 0 };
    m.n++; m.amt += net(x); m.tip += x.tip;
    methods.set(x.method, m);
  }
  const mlist = [...methods].map(([k, v]) => ({ label: METHOD[k] ?? k, ...v })).sort((a, b) => b.amt + b.tip - (a.amt + a.tip));

  return [
    {
      title: "Payments",
      charts: [
        timeChart(r, "Payments received", "Payments", false, [{ name: "Payments", points: settled.map((x) => ({ at: x.paidAt, value: 1 })) }]),
        timeChart(r, "Money received", "Revenue", true, [
          { name: "Amount", points: settled.map((x) => ({ at: x.paidAt, value: net(x) })) },
          { name: "Tip", points: settled.map((x) => ({ at: x.paidAt, value: x.tip })) },
        ]),
      ],
      totals: [
        { label: `Paid (${settled.length})`, value: money(collected) },
        { label: "Tips", value: money(tips) },
        { label: `Pending (${by("pending").length})`, value: money(sum(by("pending"), (x) => x.amount)) },
        { label: `Past due (${by("past_due").length})`, value: money(sum(by("past_due"), (x) => x.amount)) },
        { label: `Failed (${by("failed").length})`, value: money(sum(by("failed"), (x) => x.amount)) },
        { label: "Refunded", value: money(sum(list, (x) => x.refunded)) },
        { label: "Collected (paid + tips, after refunds)", value: money(collected + tips), strong: true },
      ],
      table: {
        columns: [
          { key: "date", label: "Date" }, { key: "job", label: "Job #" }, { key: "customer", label: "Customer" }, { key: "method", label: "Method" },
          { key: "status", label: "Status" }, { key: "amount", label: "Amount", align: "right", money: true }, { key: "tip", label: "Tip", align: "right", money: true },
          { key: "refunded", label: "Refunded", align: "right", money: true },
        ],
        rows: list.map((x) => ({
          _href: `/admin/jobs/${x.jobId}?tab=payments`, date: fmtDate(x.paidAt, "M/d/yyyy"), job: x.job.number, customer: x.job.customer.name,
          method: (METHOD[x.method] ?? x.method) + (x.cardLabel ? ` (${x.cardLabel})` : ""), status: PAYMENT_STATUS[view(x)] ?? view(x),
          amount: x.amount, tip: x.tip, refunded: x.refunded,
        })),
        totals: { date: "Total", job: plural(list.length, "payment"), amount: sum(list, (x) => x.amount), tip: sum(list, (x) => x.tip), refunded: sum(list, (x) => x.refunded) },
      },
      note: "By the date each payment was recorded, whatever the job's status. Jobs imported from Urable show one \"Paid in Urable\" payment each.",
    },
    {
      title: "Payment Methods",
      charts: [catChart("Received by method", "Revenue", true, mlist.map((m) => m.label), [{ name: "Amount", values: mlist.map((m) => m.amt) }, { name: "Tip", values: mlist.map((m) => m.tip) }])],
      totals: [...mlist.map((m) => ({ label: `${m.label} (${m.n})`, value: money(m.amt + m.tip) })), { label: "Total", value: money(collected + tips), strong: true }],
    },
  ];
}

/* ---------- Products / services ---------- */

async function servicesTab(r: Range, p: Params): Promise<Card[]> {
  const jobs = await completedJobs(r, p);
  type Agg = { name: string; category: string; qty: number; revenue: number; mins: number; jobs: Set<string> };
  const items = new Map<string, Agg>();
  const cats = new Map<string, { revenue: number; qty: number; mins: number }>();
  for (const j of jobs) {
    for (const li of j.lineItems) {
      const category = li.service?.category.name ?? "Other items";
      const k = li.serviceId ?? `name:${li.name}`;
      const a = items.get(k) ?? { name: li.service?.name ?? li.name, category, qty: 0, revenue: 0, mins: 0, jobs: new Set<string>() };
      const mins = (li.service?.durationMins ?? 0) * li.qty;
      a.qty += li.qty; a.revenue += li.qty * li.unitPrice; a.mins += mins; a.jobs.add(j.id);
      items.set(k, a);
      const c = cats.get(category) ?? { revenue: 0, qty: 0, mins: 0 };
      c.revenue += li.qty * li.unitPrice; c.qty += li.qty; c.mins += mins;
      cats.set(category, c);
    }
  }
  const list = [...items.values()].sort((a, b) => b.revenue - a.revenue);
  const clist = [...cats].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue);
  const revenue = sum(list, (x) => x.revenue);
  const mins = sum(list, (x) => x.mins);
  const top = list.slice(0, 12);
  return [
    {
      title: "Revenue by Category",
      charts: [
        catChart("Revenue", "Revenue", true, clist.map((c) => c.name), [{ name: "Revenue", values: clist.map((c) => c.revenue) }]),
        catChart("Hours", "Hours", false, clist.map((c) => c.name), [{ name: "Hours", values: clist.map((c) => hrs(c.mins)) }]),
      ],
      totals: [...clist.map((c) => ({ label: `${c.name} (${c.qty})`, value: money(c.revenue) })), { label: "Hours (service calendar time)", value: `${hrs(mins)}` }, { label: "Total", value: money(revenue), strong: true }],
      note: "Line items on jobs completed in this range, before discounts and tax. Comps and discounts sit on the job, so they show under Jobs.",
    },
    {
      title: "Products & Services",
      charts: [catChart("Top sellers", "Revenue", true, top.map((x) => x.name), [{ name: "Revenue", values: top.map((x) => x.revenue) }])],
      totals: [{ label: "Items sold", value: String(sum(list, (x) => x.qty)) }, { label: "Total", value: money(revenue), strong: true }],
      table: {
        columns: [
          { key: "name", label: "Product / service" }, { key: "category", label: "Category" }, { key: "qty", label: "Qty", align: "right" }, { key: "jobs", label: "Jobs", align: "right" },
          { key: "hours", label: "Hours", align: "right" }, { key: "revenue", label: "Revenue", align: "right", money: true }, { key: "share", label: "Share", align: "right" },
        ],
        rows: list.map((x) => ({ name: x.name, category: x.category, qty: x.qty, jobs: x.jobs.size, hours: hrs(x.mins), revenue: x.revenue, share: pct(x.revenue, revenue) })),
        totals: { name: "Total", qty: sum(list, (x) => x.qty), hours: hrs(mins), revenue, share: "100%" },
      },
    },
  ];
}

/* ---------- Employees ---------- */

async function employeesTab(r: Range, p: Params): Promise<Card[]> {
  const [allEarnings, payouts, users, jobs, settings] = await Promise.all([
    earnings(p.emp || undefined),
    db.payout.findMany({ where: { paidAt: { gte: r.start, lt: r.end }, ...(p.emp ? { userId: p.emp } : {}) }, include: { user: true } }),
    db.user.findMany({ orderBy: { name: "asc" } }),
    completedJobs(r, p),
    db.settings.findUnique({ where: { id: 1 }, select: { payoutsStart: true } }),
  ]);
  // Same as the Payouts page: a job counts once it's fully paid, on or after the payouts start date.
  // Online bookings / Type filters narrow the jobs too.
  const allowed = p.online === "1" || p.type ? new Set((await db.job.findMany({ where: jobFilter({ online: p.online, type: p.type }), select: { id: true } })).map((j) => j.id)) : null;
  const earned = allEarnings.filter((e) => e.counted && e.paidAt >= r.start && e.paidAt < r.end && (!allowed || allowed.has(e.jobId)));
  const owedNow = new Map<string, number>();
  for (const e of allEarnings) if (e.counted) owedNow.set(e.share.userId, (owedNow.get(e.share.userId) ?? 0) + e.share.total);
  const paidAll = await db.payout.groupBy({ by: ["userId"], _sum: { amount: true } });
  for (const x of paidAll) owedNow.set(x.userId, (owedNow.get(x.userId) ?? 0) - (x._sum.amount ?? 0));

  type Agg = { id: string; name: string; jobs: number; commission: number; tips: number; paidOut: number };
  const per = new Map<string, Agg>();
  const row = (id: string) => {
    const u = users.find((x) => x.id === id);
    const a = per.get(id) ?? { id, name: u?.name ?? "Unknown", jobs: 0, commission: 0, tips: 0, paidOut: 0 };
    per.set(id, a);
    return a;
  };
  for (const e of earned) { const a = row(e.share.userId); a.jobs++; a.commission += e.share.commission; a.tips += e.share.tip; }
  for (const x of payouts) row(x.userId).paidOut += x.amount;
  const list = [...per.values()].sort((a, b) => b.commission + b.tips - (a.commission + a.tips));
  const commission = sum(list, (x) => x.commission);
  const tips = sum(list, (x) => x.tips);

  // Work done: every completed job someone was on (Urable imports included), by completion date.
  type Work = { id: string; name: string; jobs: number; mins: number; total: number };
  const work = new Map<string, Work>();
  for (const j of jobs) {
    const split = jobSplit(j);
    const t = jobTotals(j);
    for (const s of split.shares) {
      if (p.emp && s.userId !== p.emp) continue;
      const w = work.get(s.userId) ?? { id: s.userId, name: s.name, jobs: 0, mins: 0, total: 0 };
      w.jobs++; w.mins += j.durationMins; w.total += t.total;
      work.set(s.userId, w);
    }
  }
  const wlist = [...work.values()].sort((a, b) => b.total - a.total);
  const start = settings?.payoutsStart;

  return [
    {
      title: "Commissions",
      charts: [
        timeChart(r, "Earned over time", "Earnings", true, [
          { name: "Commission", points: earned.map((e) => ({ at: e.paidAt, value: e.share.commission })) },
          { name: "Tip", points: earned.map((e) => ({ at: e.paidAt, value: e.share.tip })) },
        ]),
        catChart("Earned by employee", "Earnings", true, list.map((x) => x.name), [
          { name: "Commission", values: list.map((x) => x.commission) },
          { name: "Tip", values: list.map((x) => x.tips) },
        ]),
      ],
      totals: [
        { label: "Commission", value: money(commission) },
        { label: "Tips", value: money(tips) },
        { label: "Paid out in this range", value: money(sum(list, (x) => x.paidOut)) },
        { label: "Earned", value: money(commission + tips), strong: true },
      ],
      table: {
        columns: [
          { key: "name", label: "Employee" }, { key: "jobs", label: "Paid jobs", align: "right" }, { key: "commission", label: "Commission", align: "right", money: true },
          { key: "tips", label: "Tips", align: "right", money: true }, { key: "earned", label: "Earned", align: "right", money: true },
          { key: "paidOut", label: "Paid out", align: "right", money: true }, { key: "owed", label: "Owed now", align: "right", money: true },
        ],
        rows: list.map((x) => ({ _href: `/admin/payouts/${x.id}`, name: x.name, jobs: x.jobs, commission: x.commission, tips: x.tips, earned: x.commission + x.tips, paidOut: x.paidOut, owed: owedNow.get(x.id) ?? 0 })),
        totals: { name: "Total", jobs: sum(list, (x) => x.jobs), commission, tips, earned: commission + tips, paidOut: sum(list, (x) => x.paidOut), owed: sum(list, (x) => owedNow.get(x.id) ?? 0) },
      },
      note: `Same numbers as the Payouts page: a job counts on the day it's fully paid${start ? `, from ${fmtDate(start, "MMM d, yyyy")} on` : ""}. Jobs from Urable have no commission because Urable's export didn't include it. Owed now is everything earned minus everything paid out, whatever the range.`,
    },
    {
      title: "Jobs by Employee",
      charts: [
        catChart("Jobs completed", "Jobs", false, wlist.map((x) => x.name), [{ name: "Jobs", values: wlist.map((x) => x.jobs) }]),
        catChart("Job totals", "Revenue", true, wlist.map((x) => x.name), [{ name: "Total", values: wlist.map((x) => x.total) }]),
      ],
      totals: [...wlist.map((x) => ({ label: `${x.name} (${plural(x.jobs, "job")}, ${hrs(x.mins)} h)`, value: money(x.total) }))],
      note: "Every completed job each person was on, Urable imports included, by completion date. A job with two people counts for both. Hours are the job's length.",
    },
  ];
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

/** CSV of a card: its table if it has one, otherwise its chart data. Money as plain dollars. */
export function cardCsv(card: Card) {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [];
  if (card.table) {
    const t = card.table;
    const cell = (c: Column, row: Row) => { const v = row[c.key]; return c.money && typeof v === "number" ? (v / 100).toFixed(2) : v; };
    lines.push(t.columns.map((c) => esc(c.label)).join(","));
    for (const row of t.rows) lines.push(t.columns.map((c) => esc(cell(c, row))).join(","));
    if (t.totals) lines.push(t.columns.map((c) => esc(cell(c, t.totals!))).join(","));
  } else {
    for (const ch of card.charts) {
      lines.push([ch.title, ...ch.series.map((s) => s.name)].map(esc).join(","));
      ch.long.forEach((l, i) => lines.push([l, ...ch.series.map((s) => (ch.money ? (s.values[i] / 100).toFixed(2) : s.values[i]))].map(esc).join(",")));
      lines.push("");
    }
  }
  return lines.join("\r\n") + "\r\n";
}
