import Link from "next/link";
import { addDays, format, startOfMonth } from "date-fns";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtTime, fromLocal, localDay, money, toLocal } from "@/lib/format";
import { jobInclude, jobTotals } from "@/lib/jobs";
import { Logo } from "@/components/Logo";
import { logout } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function WorkerHome() {
  const s = await requireUser();
  const me = await db.user.findUniqueOrThrow({ where: { id: s.uid } });
  const today = localDay();
  const dayStart = fromLocal(today, 0);
  const mine = { assignments: { some: { userId: s.uid } } };
  const [todays, upcoming, monthDone] = await Promise.all([
    db.job.findMany({ where: { ...mine, scheduledAt: { gte: dayStart, lt: fromLocal(today, 1440) }, status: { not: "CANCELED" } }, include: jobInclude, orderBy: { scheduledAt: "asc" } }),
    db.job.findMany({ where: { ...mine, scheduledAt: { gte: fromLocal(today, 1440), lt: addDays(dayStart, 14) }, status: "SCHEDULED" }, include: jobInclude, orderBy: { scheduledAt: "asc" } }),
    db.job.findMany({ where: { ...mine, status: "COMPLETED", completedAt: { gte: startOfMonth(dayStart) } }, include: jobInclude }),
  ]);
  const earned = monthDone.reduce((sum, j) => {
    const t = jobTotals(j);
    return sum + Math.round((t.subtotal * me.payRate) / 100 / j.assignments.length) + Math.round(t.tips / j.assignments.length);
  }, 0);
  const next14 = Array.from({ length: 7 }, (_, i) => addDays(new Date(today + "T12:00:00"), i));

  return (
    <div className="mx-auto max-w-xl px-4 pb-16">
      <header className="flex items-center justify-between py-4">
        <div>
          <div className="font-display text-lg font-bold">Hi {me.name.split(" ")[0]}</div>
          <div className="text-sm text-slate-400">{todays.length ? `${todays.length} job${todays.length > 1 ? "s" : ""} today` : "No jobs today"}</div>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {s.role === "OWNER" && <Link href="/admin" className="text-gold">Admin</Link>}
          <form action={logout}><button className="text-slate-400">Log out</button></form>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <Tile label="This month" value={money(earned)} />
        <Tile label="Jobs done" value={String(monthDone.length)} gold />
      </div>

      <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-widest text-slate-400">Next 7 days</h2>
      <div className="grid grid-cols-7 gap-1.5">
        {next14.map((d, i) => {
          const iso = format(d, "yyyy-MM-dd");
          const js = [...todays, ...upcoming].filter((j) => localDay(j.scheduledAt!) === iso);
          return (
            <div key={iso} className={`rounded-lg border py-2 text-center ${i === 0 ? "border-gold bg-gold/10" : "border-white/10 bg-white/5"}`}>
              <div className="text-[10px] text-slate-400">{format(d, "EEEEE")}</div>
              <div className="font-display font-bold">{format(d, "d")}</div>
              <div className={`text-[10px] ${js.length ? "text-gold" : "text-slate-500"}`}>{js.length ? fmtTime(js[0].scheduledAt).replace(":00", "").replace(" ", "").toLowerCase() : "Off"}</div>
            </div>
          );
        })}
      </div>

      <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-widest text-slate-400">Today</h2>
      {todays.length ? <div className="space-y-2">{todays.map((j) => <WJob key={j.id} j={j} />)}</div> : <Empty text="Nothing on today. Enjoy it." />}

      <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-widest text-slate-400">Coming up</h2>
      {upcoming.length ? <div className="space-y-2">{upcoming.map((j) => <WJob key={j.id} j={j} showDay />)}</div> : <Empty text="Nothing scheduled yet." />}

      <div className="mt-10 flex justify-center opacity-40"><Logo light className="h-5" /></div>
    </div>
  );
}

function Tile({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">{label}</div>
      <div className={`font-display text-2xl font-bold ${gold ? "text-gold" : ""}`}>{value}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-xl border border-white/10 bg-white/5 py-8 text-center text-sm text-slate-400">{text}</div>;
}

function WJob({ j, showDay }: { j: Awaited<ReturnType<typeof db.job.findMany<{ include: typeof jobInclude }>>>[number]; showDay?: boolean }) {
  const v = j.lineItems.find((l) => l.vehicle)?.vehicle;
  return (
    <Link href={`/worker/jobs/${j.id}`} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-4 hover:border-gold/60">
      <div className="w-20 shrink-0 whitespace-nowrap text-center text-sm">
        {showDay && <div className="text-[11px] text-slate-400">{format(toLocal(j.scheduledAt!), "EEE M/d")}</div>}
        <div className="font-display font-bold text-gold">{fmtTime(j.scheduledAt)}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{j.customer.name}</div>
        <div className="truncate text-sm text-slate-400">{v ? `${v.make} ${v.model}` : ""} · {j.lineItems[0]?.name}</div>
        <div className="truncate text-xs text-slate-500">{j.address}</div>
      </div>
      {j.status === "IN_PROGRESS" && <span className="chip bg-gold text-navy">Live</span>}
      {j.status === "COMPLETED" && <span className="chip bg-emerald-500/20 text-emerald-300">Done</span>}
    </Link>
  );
}
