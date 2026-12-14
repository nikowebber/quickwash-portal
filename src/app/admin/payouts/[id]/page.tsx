import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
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
  const { tab = "tally" } = await searchParams;
  const u = await db.user.findUnique({ where: { id } });
  if (!u) notFound();
  const [b, payouts, upcoming, settings] = await Promise.all([
    balance(id),
    db.payout.findMany({ where: { userId: id }, orderBy: { paidAt: "desc" } }),
    upcomingEarnings(id),
    getSettings(),
  ]);
  const start = settings.payoutsStart;
  const base = `/admin/payouts/${id}`;
  const counted = b.list.filter((e) => e.counted);
  const older = b.list.filter((e) => !e.counted);

  // Running tally: jobs add to what's owed, payouts take it down. Built oldest first, shown newest first.
  type Line = { key: string; at: Date; amount: number; balance: number } & ({ kind: "job"; e: (typeof counted)[number] } | { kind: "paid"; p: (typeof payouts)[number] });
  const lines: Line[] = [
    ...counted.map((e) => ({ key: `j${e.jobId}`, at: e.paidAt, amount: e.share.total, balance: 0, kind: "job" as const, e })),
    ...payouts.map((p) => ({ key: `p${p.id}`, at: p.paidAt, amount: -p.amount, balance: 0, kind: "paid" as const, p })),
  ].sort((a, b) => {
    // Payouts are recorded by day, so on the same day jobs go first.
    const da = localDay(a.at), dbb = localDay(b.at);
    if (da !== dbb) return da < dbb ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === "job" ? -1 : 1;
    return a.at.getTime() - b.at.getTime();
  });
  let running = 0;
  for (const l of lines) l.balance = running += l.amount;
  lines.reverse();

  return (
    <div>
      <DetailHeader
        title={u.name}
        sub={`Default commission ${u.payRate}%`}
        back="/admin/payouts"
        current={tab}
        sections={[
          { key: "tally", label: "Tally", href: base },
          { key: "payouts", label: "Payments", href: `${base}?tab=payouts`, count: payouts.length },
          { key: "upcoming", label: "Not paid yet", href: `${base}?tab=upcoming`, count: upcoming.length },
        ]}
        actions={<Link href={`/admin/team/${id}`} className="btn-text px-2">Profile</Link>}
      />
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Tile label="Owed" value={money(b.owed)} strong />
          <Tile label="Earned" value={money(b.earned)} />
          <Tile label="Paid" value={money(b.paidOut)} />
        </div>

        <RecordPayoutForm userId={id} owed={Math.max(0, b.owed)} today={localDay()} methods={PAYOUT_METHODS} />

        {tab === "tally" && (
          <section className="card overflow-hidden">
            {lines.map((l) => {
              const body = (
                <>
                  {l.kind === "job" ? <DateBox d={l.at} /> : <DateBox d={l.at} paid />}
                  <div className="min-w-0 flex-1">
                    {l.kind === "job" ? (
                      <>
                        <div className="truncate text-[15px] font-semibold">Job #{l.e.number} · {l.e.customer}</div>
                        <div className="truncate text-sm text-muted">{l.e.share.rate}% of {money(l.e.base)}{l.e.share.tip > 0 ? ` + ${money(l.e.share.tip)} tip` : ""}</div>
                      </>
                    ) : (
                      <>
                        <div className="text-[15px] font-semibold">Paid</div>
                        <div className="truncate text-sm text-muted">{PAYOUT_METHODS[l.p.method] ?? l.p.method}{l.p.note ? ` · ${l.p.note}` : ""}</div>
                      </>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`text-[15px] font-semibold tabular-nums ${l.kind === "paid" ? "text-emerald-700" : ""}`}>{l.amount > 0 ? "+" : "−"}{money(Math.abs(l.amount))}</div>
                    <div className="text-xs tabular-nums text-muted">Owed {money(l.balance)}</div>
                  </div>
                </>
              );
              return l.kind === "job"
                ? <Link key={l.key} href={`/admin/jobs/${l.e.jobId}`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">{body}</Link>
                : <Link key={l.key} href={`${base}?tab=payouts`} className="flex items-center gap-3 border-b border-slate-100 bg-emerald-50/40 px-4 py-3 last:border-0 hover:bg-emerald-50">{body}</Link>;
            })}
            {!lines.length && <p className="px-4 py-10 text-center text-sm text-muted">Nothing yet</p>}
            {older.length > 0 && <p className="border-t border-slate-100 px-4 py-3 text-xs text-muted">{older.length} job{older.length === 1 ? "" : "s"} ({money(older.reduce((s, e) => s + e.share.total, 0))}) paid before {fmtDate(start, "M/d/yy")} not counted</p>}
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
            {!upcoming.length && <p className="px-4 py-10 text-center text-sm text-muted">Nothing</p>}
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
            {!payouts.length && <p className="px-4 py-10 text-center text-sm text-muted">No payments yet</p>}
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

function DateBox({ d, paid }: { d: Date; paid?: boolean }) {
  return <div className={`flex w-12 shrink-0 flex-col items-center rounded-lg py-1 leading-tight ${paid ? "bg-emerald-100/70" : "bg-slate-50"}`}><span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{fmtDate(d, "MMM")}</span><span className="text-lg font-bold">{fmtDate(d, "d")}</span></div>;
}

