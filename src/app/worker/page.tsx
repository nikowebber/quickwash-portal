import Link from "next/link";
import { addDays, format, startOfMonth } from "date-fns";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtTime, fromLocal, localDay, money, toLocal } from "@/lib/format";
import { jobInclude } from "@/lib/jobs";
import { balance } from "@/lib/payouts";
import { Logo } from "@/components/Logo";
import { logout } from "../login/actions";
import { pushConfig } from "@/lib/push";
import { PushBanner, PushCard } from "@/components/PushSetup";
import { calendarLinks, calendarToken } from "@/lib/calendarFeed";
import { siteOrigin } from "@/lib/loginLinks";
import { CalendarFeedCard } from "@/components/CalendarFeedCard";
import { AvatarPicker } from "@/components/AvatarPicker";

export const dynamic = "force-dynamic";

export default async function WorkerHome() {
  const s = await requireUser();
  const today = localDay();
  const dayStart = fromLocal(today, 0);
  const mine = { assignments: { some: { userId: s.uid } } };
  const [me, todays, upcoming, monthDone, bal, cal] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: s.uid } }),
    db.job.findMany({ where: { ...mine, scheduledAt: { gte: dayStart, lt: fromLocal(today, 1440) }, status: { not: "CANCELED" } }, include: jobInclude, orderBy: { scheduledAt: "asc" } }),
    db.job.findMany({ where: { ...mine, scheduledAt: { gte: fromLocal(today, 1440), lt: addDays(dayStart, 14) }, status: "SCHEDULED" }, include: jobInclude, orderBy: { scheduledAt: "asc" } }),
    db.job.count({ where: { ...mine, status: "COMPLETED", completedAt: { gte: startOfMonth(dayStart) } } }),
    balance(s.uid),
    s.role === "OWNER" ? null : Promise.all([siteOrigin(), calendarToken(s.uid)]).then(([o, t]) => calendarLinks(o, t)),
  ]);
  const earned = bal.list.filter((e) => e.counted && e.paidAt >= startOfMonth(dayStart)).reduce((sum, e) => sum + e.share.total, 0);
  const next14 = Array.from({ length: 7 }, (_, i) => addDays(new Date(today + "T12:00:00"), i));

  return (
    <div className="mx-auto max-w-xl px-4 pb-16">
      <header className="flex items-center justify-between py-4">
        <div className="flex items-center gap-3">
          <AvatarPicker user={me} size="h-12 w-12 text-lg" compact />
          <div>
          <div className="text-lg font-semibold tracking-tight">Hi {me.name.split(" ")[0]}</div>
          <div className="text-sm text-muted">{todays.length ? `${todays.length} job${todays.length > 1 ? "s" : ""} today` : "No jobs today"}</div>
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {s.role === "OWNER" && <Link href="/admin" className="font-medium text-ink underline underline-offset-4">Admin</Link>}
          <form action={logout}><button className="text-muted">Log out</button></form>
        </div>
      </header>

      <PushBanner publicKey={pushConfig().publicKey} />

      <Link href="/worker/earnings" className="grid grid-cols-3 gap-2">
        <Tile label="Owed to you" value={money(bal.owed)} />
        <Tile label="This month" value={money(earned)} />
        <Tile label="Jobs done" value={String(monthDone)} />
      </Link>
      <Link href="/worker/earnings" className="mt-2 block text-right text-sm font-medium text-ink underline underline-offset-4">My earnings →</Link>

      <h2 className="mb-2 mt-6 text-xs font-medium text-muted">Next 7 days</h2>
      <div className="grid grid-cols-7 gap-1.5">
        {next14.map((d, i) => {
          const iso = format(d, "yyyy-MM-dd");
          const js = [...todays, ...upcoming].filter((j) => localDay(j.scheduledAt!) === iso);
          return (
            <div key={iso} className={`rounded-lg border py-2 text-center ${i === 0 ? "border-ink bg-white" : "border-[#eaeaea] bg-white"}`}>
              <div className="text-[10px] text-muted">{format(d, "EEEEE")}</div>
              <div className="font-display font-bold">{format(d, "d")}</div>
              <div className={`text-[10px] ${js.length ? "font-medium text-ink" : "text-[#8f8f8f]"}`}>{js.length ? fmtTime(js[0].scheduledAt).replace(":00", "").replace(" ", "").toLowerCase() : "Off"}</div>
            </div>
          );
        })}
      </div>

      <h2 className="mb-2 mt-6 text-xs font-medium text-muted">Today</h2>
      {todays.length ? <div className="space-y-2">{todays.map((j) => <WJob key={j.id} j={j} />)}</div> : <Empty text="Nothing on today. Enjoy it." />}

      <h2 className="mb-2 mt-6 text-xs font-medium text-muted">Coming up</h2>
      {upcoming.length ? <div className="space-y-2">{upcoming.map((j) => <WJob key={j.id} j={j} showDay />)}</div> : <Empty text="Nothing scheduled yet." />}

      <h2 className="mb-2 mt-6 text-xs font-medium text-muted">Alerts</h2>
      <div className="rounded-lg border border-[#eaeaea] bg-white p-4">
        <p className="mb-2 text-sm text-muted">Get a ping when you&apos;re given a job, or one is moved or canceled.</p>
        <PushCard publicKey={pushConfig().publicKey} isOwner={s.role === "OWNER"} />
      </div>

      <h2 className="mb-2 mt-6 text-xs font-medium text-muted">Google Calendar</h2>
      <div className="rounded-lg border border-[#eaeaea] bg-white p-4">
        {cal ? (
          <>
            <p className="mb-3 text-sm text-muted">Put your Quickwash jobs in your own Google Calendar. Do it once from a computer; it then shows on your phone too. New or moved jobs can take a few hours to show.</p>
            <CalendarFeedCard {...cal} owner={false} />
          </>
        ) : (
          <p className="text-sm text-muted">Your calendar link (with every job) is on <Link href="/admin/integrations" className="font-medium text-ink underline underline-offset-4">Integrations</Link>.</p>
        )}
      </div>

      <div className="mt-10 flex justify-center opacity-40"><Logo className="h-4" /></div>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#eaeaea] bg-white p-3">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="text-xl font-semibold tracking-tight">{value}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-lg border border-[#eaeaea] bg-white py-8 text-center text-sm text-muted">{text}</div>;
}

function WJob({ j, showDay }: { j: Awaited<ReturnType<typeof db.job.findMany<{ include: typeof jobInclude }>>>[number]; showDay?: boolean }) {
  const v = j.lineItems.find((l) => l.vehicle)?.vehicle;
  return (
    <Link href={`/worker/jobs/${j.id}`} className="flex items-center gap-3 rounded-lg border border-[#eaeaea] bg-white p-4 hover:border-[#d4d4d4]">
      <div className="w-20 shrink-0 whitespace-nowrap text-center text-sm">
        {showDay && <div className="text-[11px] text-muted">{format(toLocal(j.scheduledAt!), "EEE M/d")}</div>}
        <div className="font-semibold text-ink">{fmtTime(j.scheduledAt)}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{j.customer.name}</div>
        <div className="truncate text-sm text-muted">{v ? `${v.make} ${v.model}` : ""} · {j.lineItems[0]?.name}</div>
        <div className="truncate text-xs text-[#8f8f8f]">{j.address}</div>
      </div>
      {j.status === "IN_PROGRESS" && <span className="chip bg-amber-50 text-amber-800">Live</span>}
      {j.status === "COMPLETED" && <span className="chip bg-emerald-50 text-emerald-700">Done</span>}
    </Link>
  );
}
