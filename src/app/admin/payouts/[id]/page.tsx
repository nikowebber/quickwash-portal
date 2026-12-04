import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { fmtDate, localDay, money } from "@/lib/format";
import { PAYOUT_METHODS, balance, upcomingEarnings } from "@/lib/payouts";
import { DetailHeader } from "@/components/DetailHeader";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Icon } from "@/components/Icon";
import { RecordPayoutForm } from "./RecordPayoutForm";
import { deletePayout } from "../../actions";

export const dynamic = "force-dynamic";

export default async function PersonPayouts({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "earned" } = await searchParams;
  const u = await db.user.findUnique({ where: { id } });
  if (!u) notFound();
  const [b, payouts, upcoming] = await Promise.all([
    balance(id),
    db.payout.findMany({ where: { userId: id }, orderBy: { paidAt: "desc" } }),
    upcomingEarnings(id),
  ]);
  const base = `/admin/payouts/${id}`;
  const counted = b.list.filter((e) => e.counted);
  const older = b.list.filter((e) => !e.counted);

  return (
    <div>
      <DetailHeader
        title={u.name}
        sub={`Default commission ${u.payRate}%`}
        back="/admin/payouts"
        current={tab}
        sections={[
          { key: "earned", label: "Earned", href: base, count: counted.length },
          { key: "upcoming", label: "Not paid yet", href: `${base}?tab=upcoming`, count: upcoming.length },
          { key: "payouts", label: "Payout history", href: `${base}?tab=payouts`, count: payouts.length },
        ]}
        actions={<Link href={`/admin/team/${id}`} className="btn-text px-2">Profile</Link>}
      />
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Tile label="Owed" value={money(b.owed)} strong />
          <Tile label="Earned" value={money(b.earned)} />
          <Tile label="Paid out" value={money(b.paidOut)} />
        </div>

        <RecordPayoutForm userId={id} owed={Math.max(0, b.owed)} today={localDay()} methods={PAYOUT_METHODS} />

        {tab === "earned" && (
          <section className="card overflow-hidden">
            {counted.map((e) => (
              <Link key={e.jobId} href={`/admin/jobs/${e.jobId}`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
                <DateBox d={e.paidAt} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">Job #{e.number} · {e.customer}</div>
                  <div className="text-sm text-muted">{e.share.rate}% of {money(e.base)} = {money(e.share.commission)}{e.share.tip > 0 ? ` + ${money(e.share.tip)} tip` : ""}</div>
                </div>
                <b className="text-[15px]">{money(e.share.total)}</b>
              </Link>
            ))}
            {!counted.length && <p className="px-4 py-10 text-center text-sm text-muted">Nothing earned yet. Jobs show up here once they&apos;re fully paid.</p>}
            {older.length > 0 && <p className="border-t border-slate-100 px-4 py-3 text-xs text-muted">{older.length} older paid job{older.length === 1 ? "" : "s"} ({money(older.reduce((s, e) => s + e.share.total, 0))}) from before payouts started counting aren&apos;t included. Change the start date on the <Link href="/admin/payouts" className="underline">Payouts</Link> page.</p>}
          </section>
        )}

        {tab === "upcoming" && (
          <section className="card overflow-hidden">
            {upcoming.map((e) => (
              <Link key={e.jobId} href={`/admin/jobs/${e.jobId}`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
                {e.scheduledAt ? <DateBox d={e.scheduledAt} /> : <span className="w-12" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">Job #{e.number} · {e.customer}</div>
                  <div className="truncate text-sm text-muted">{e.share.rate}% · {e.status === "COMPLETED" ? "Done, waiting on payment" : "Scheduled"}</div>
                </div>
                <span className="text-[15px] text-muted">{money(e.share.total)}</span>
              </Link>
            ))}
            {!upcoming.length && <p className="px-4 py-10 text-center text-sm text-muted">No unpaid jobs.</p>}
          </section>
        )}

        {tab === "payouts" && (
          <section className="card overflow-hidden">
            {payouts.map((p) => (
              <div key={p.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                <DateBox d={p.paidAt} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">{money(p.amount)}</div>
                  <div className="truncate text-sm text-muted">{PAYOUT_METHODS[p.method] ?? p.method}{p.note ? ` · ${p.note}` : ""}</div>
                </div>
                <form action={deletePayout}>
                  <input type="hidden" name="id" value={p.id} />
                  <ConfirmButton message={`Delete this ${money(p.amount)} payout?`} className="rounded-full p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Icon name="trash" className="h-4 w-4" /></ConfirmButton>
                </form>
              </div>
            ))}
            {!payouts.length && <p className="px-4 py-10 text-center text-sm text-muted">No payouts recorded yet.</p>}
          </section>
        )}
      </div>
    </div>
  );
}

function Tile({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`card px-3 py-3 sm:px-4 ${strong ? "border-ink" : ""}`}>
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="text-lg font-semibold tracking-tight sm:text-2xl">{value}</div>
    </div>
  );
}

function DateBox({ d }: { d: Date }) {
  return <div className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-slate-50 py-1 leading-tight"><span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{fmtDate(d, "MMM")}</span><span className="text-lg font-bold">{fmtDate(d, "d")}</span></div>;
}

