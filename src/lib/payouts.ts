import { db } from "@/lib/db";
import { isSettled, jobInclude, jobTotals } from "@/lib/jobs";

/**
 * How a job's money is split:
 * - Quickwash keeps `businessRate`% of the job total (after discounts, before tax; tips not included).
 * - Each person on the job gets their own `rate`% of that same total.
 * - Tips are split evenly between everyone on the job (Quickwash takes none).
 * It only counts toward what someone is owed once the job is fully paid.
 */

type SplitJob = Omit<Parameters<typeof jobTotals>[0], "payments"> & {
  payments: (Parameters<typeof jobTotals>[0]["payments"][number] & { paidAt: Date })[];
  status: string;
  businessRate: number;
  assignments: { userId: string; rate: number; rateCustom?: boolean; user: { name: string; color: string } }[];
};

export type Share = { userId: string; name: string; color: string; rate: number; custom: boolean; commission: number; tip: number; total: number };

export function jobSplit(job: SplitJob) {
  const t = jobTotals(job);
  const base = t.afterDiscount;
  const crew = [...job.assignments].sort((a, b) => a.user.name.localeCompare(b.user.name));
  const n = crew.length;
  const tipEach = n ? Math.floor(t.tips / n) : 0;
  const extra = n ? t.tips - tipEach * n : 0; // leftover cents go to the first people so it adds up exactly
  const shares: Share[] = crew.map((a, i) => {
    const commission = Math.round((base * a.rate) / 100);
    const tip = tipEach + (i < extra ? 1 : 0);
    return { userId: a.userId, name: a.user.name, color: a.user.color, rate: a.rate, custom: Boolean(a.rateCustom), commission, tip, total: commission + tip };
  });
  const business = Math.round((base * job.businessRate) / 100);
  const allocated = job.businessRate + crew.reduce((s, a) => s + a.rate, 0);
  const settled = job.payments.filter(isSettled);
  const paidOff = job.status !== "CANCELED" && settled.length > 0 && t.due === 0;
  const paidAt = paidOff ? settled.reduce((d, p) => (p.paidAt > d ? p.paidAt : d), settled[0].paidAt) : null;
  return { base, tips: t.tips, business, shares, allocated, paidOff, paidAt };
}

/** The rate someone gets when nobody has typed one: alone on a job = everything but Quickwash's cut, otherwise their profile default. */
export function defaultRate(crewSize: number, businessRate: number, profileRate: number) {
  return crewSize === 1 ? Math.max(0, 100 - businessRate) : profileRate;
}

/** Refill the rates nobody has typed by hand, after the crew or Quickwash's cut changes. */
export async function applyDefaultRates(jobId: string) {
  const job = await db.job.findUnique({ where: { id: jobId }, include: { assignments: { include: { user: true } } } });
  if (!job) return;
  for (const a of job.assignments) {
    if (a.rateCustom) continue;
    const rate = defaultRate(job.assignments.length, job.businessRate, a.user.payRate);
    if (rate !== a.rate) await db.jobAssignment.update({ where: { jobId_userId: { jobId, userId: a.userId } }, data: { rate } });
  }
}

export type Earning = { jobId: string; number: number; customer: string; paidAt: Date; share: Share; base: number; counted: boolean };

/** Every paid job a person (or everyone) earned on, newest first. `counted` = on or after the payouts start date. */
export async function earnings(userId?: string) {
  const [jobs, settings] = await Promise.all([
    db.job.findMany({
      where: { status: { not: "CANCELED" }, assignments: userId ? { some: { userId } } : { some: {} }, payments: { some: { status: { in: ["paid", "partial_refund", "refunded"] } } } },
      include: jobInclude,
    }),
    db.settings.findUnique({ where: { id: 1 }, select: { payoutsStart: true } }),
  ]);
  const start = settings?.payoutsStart ?? new Date(0);
  const out: Earning[] = [];
  for (const j of jobs) {
    const split = jobSplit(j);
    if (!split.paidOff || !split.paidAt) continue;
    for (const share of split.shares) {
      if (userId && share.userId !== userId) continue;
      out.push({ jobId: j.id, number: j.number, customer: j.customer.name, paidAt: split.paidAt, share, base: split.base, counted: split.paidAt >= start });
    }
  }
  return out.sort((a, b) => b.paidAt.getTime() - a.paidAt.getTime());
}

/** Jobs someone is on that will pay out once the customer pays (not canceled, not fully paid). */
export async function upcomingEarnings(userId: string) {
  const jobs = await db.job.findMany({
    where: { status: { notIn: ["CANCELED", "QUOTE"] }, assignments: { some: { userId } } },
    include: jobInclude,
    orderBy: { scheduledAt: "asc" },
  });
  return jobs
    .map((j) => ({ j, split: jobSplit(j) }))
    .filter(({ split }) => !split.paidOff)
    .map(({ j, split }) => ({ jobId: j.id, number: j.number, customer: j.customer.name, scheduledAt: j.scheduledAt, status: j.status, share: split.shares.find((s) => s.userId === userId)! }));
}

/** Earned, paid out and owed for one person. Only jobs paid on/after the payouts start date count. */
export async function balance(userId: string) {
  const [list, paid] = await Promise.all([earnings(userId), db.payout.aggregate({ where: { userId }, _sum: { amount: true } })]);
  const earned = list.filter((e) => e.counted).reduce((s, e) => s + e.share.total, 0);
  const paidOut = paid._sum.amount ?? 0;
  return { list, earned, paidOut, owed: earned - paidOut };
}

/** Owed/earned/paid for everyone, for the Payouts page. */
export async function allBalances() {
  const [list, users, paid] = await Promise.all([
    earnings(),
    db.user.findMany({ orderBy: { name: "asc" } }),
    db.payout.groupBy({ by: ["userId"], _sum: { amount: true }, _max: { paidAt: true } }),
  ]);
  return users
    .map((u) => {
      const mine = list.filter((e) => e.share.userId === u.id && e.counted);
      const earned = mine.reduce((s, e) => s + e.share.total, 0);
      const p = paid.find((x) => x.userId === u.id);
      const paidOut = p?._sum.amount ?? 0;
      return { user: u, earned, tips: mine.reduce((s, e) => s + e.share.tip, 0), jobs: mine.length, paidOut, owed: earned - paidOut, lastPaid: p?._max.paidAt ?? null };
    })
    .filter((r) => r.user.active || r.earned || r.paidOut);
}

export const PAYOUT_METHODS: Record<string, string> = { cash: "Cash", venmo: "Venmo", zelle: "Zelle", check: "Check", direct: "Direct deposit", other: "Other" };
