import Link from "next/link";
import { format, startOfMonth, startOfWeek } from "date-fns";
import { db } from "@/lib/db";
import { fromLocal, localDay, money } from "@/lib/format";
import { jobInclude, jobTotals, totalsSelect } from "@/lib/jobs";
import { JobRow } from "@/components/JobCard";
import { Icon } from "@/components/Icon";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const today = localDay();
  const dayStart = fromLocal(today, 0);
  const dayEnd = fromLocal(today, 24 * 60);
  const weekStart = startOfWeek(dayStart, { weekStartsOn: 1 });
  const monthStart = startOfMonth(dayStart);

  const [requests, todays, upcoming, quotes, open, weekPay, monthPay, onlineNew] = await Promise.all([
    db.job.findMany({ where: { status: "REQUESTED" }, include: jobInclude, orderBy: { scheduledAt: "asc" } }),
    db.job.findMany({ where: { scheduledAt: { gte: dayStart, lt: dayEnd }, status: { not: "CANCELED" } }, include: jobInclude, orderBy: { scheduledAt: "asc" } }),
    db.job.findMany({ where: { scheduledAt: { gte: dayEnd }, status: "SCHEDULED" }, include: jobInclude, orderBy: { scheduledAt: "asc" }, take: 8 }),
    db.job.findMany({ where: { status: "QUOTE" }, include: jobInclude, orderBy: { createdAt: "desc" }, take: 8 }),
    db.job.findMany({ where: { status: "COMPLETED" }, select: totalsSelect }),
    db.payment.aggregate({ where: { paidAt: { gte: weekStart }, status: { in: ["paid", "partial_refund", "refunded"] } }, _sum: { amount: true, tip: true, refunded: true } }),
    db.payment.aggregate({ where: { paidAt: { gte: monthStart }, status: { in: ["paid", "partial_refund", "refunded"] } }, _sum: { amount: true, tip: true, refunded: true } }),
    db.job.count({ where: { source: "online", createdAt: { gte: weekStart } } }),
  ]);
  const outstanding = open.reduce((s, j) => s + jobTotals(j).due, 0);

  const stats = [
    { label: "This week", value: money((weekPay._sum.amount ?? 0) - (weekPay._sum.refunded ?? 0)), sub: `${money(weekPay._sum.tip ?? 0)} tips` },
    { label: "This month", value: money((monthPay._sum.amount ?? 0) - (monthPay._sum.refunded ?? 0)), sub: `${money(monthPay._sum.tip ?? 0)} tips` },
    { label: "Unpaid (completed)", value: money(outstanding), sub: "money owed to you", warn: outstanding > 0 },
    { label: "Online bookings", value: String(onlineNew), sub: "this week" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="text-sm text-muted">{format(new Date(today + "T12:00:00"), "EEEE, MMMM d")}</p>
        </div>
        <a href="/book" className="btn-ghost hidden sm:inline-flex" target="_blank"><Icon name="globe" className="h-4 w-4" /> Booking page</a>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <div className="text-[13px] font-medium text-muted">{s.label}</div>
            <div className={`mt-1 text-2xl font-bold tracking-tight ${s.warn ? "text-rose-600" : "text-ink"}`}>{s.value}</div>
            <div className="mt-0.5 text-xs text-muted">{s.sub}</div>
          </div>
        ))}
      </div>

      {requests.length > 0 && (
        <Section title={`Booking requests (${requests.length})`} empty="" more="/admin/jobs?status=REQUESTED">
          {requests.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />)}
        </Section>
      )}
      <Section title={`Today's jobs (${todays.length})`} empty="Nothing on the schedule today.">
        {todays.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />)}
      </Section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Section title="Coming up" empty="No upcoming jobs." more="/admin/calendar">
          {upcoming.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />)}
        </Section>
        <Section title="Open quotes" empty="No open quotes." more="/admin/jobs?status=QUOTE">
          {quotes.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />)}
        </Section>
      </div>
    </div>
  );
}

function Section({ title, empty, more, children }: { title: string; empty: string; more?: string; children: React.ReactNode[] }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
        <h2 className="h-card">{title}</h2>
        {more && <Link href={more} className="btn-text">See all</Link>}
      </div>
      <div className="divide-y divide-slate-100">{children.length ? children : <p className="px-4 py-8 text-center text-sm text-muted">{empty}</p>}</div>
    </section>
  );
}
