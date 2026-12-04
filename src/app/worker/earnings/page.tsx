import Link from "next/link";
import { startOfMonth } from "date-fns";
import { requireUser } from "@/lib/auth";
import { fmtDate, fromLocal, localDay, money } from "@/lib/format";
import { db } from "@/lib/db";
import { PAYOUT_METHODS, balance, upcomingEarnings } from "@/lib/payouts";

export const dynamic = "force-dynamic";

/** A crew member's own earnings: what they're owed, each paid job, jobs not paid yet, and payouts received. */
export default async function MyEarnings() {
  const s = await requireUser();
  const [b, upcoming, payouts] = await Promise.all([
    balance(s.uid),
    upcomingEarnings(s.uid),
    db.payout.findMany({ where: { userId: s.uid }, orderBy: { paidAt: "desc" }, take: 50 }),
  ]);
  const monthStart = startOfMonth(fromLocal(localDay(), 0));
  const counted = b.list.filter((e) => e.counted);
  const month = counted.filter((e) => e.paidAt >= monthStart).reduce((x, e) => x + e.share.total, 0);
  const pending = upcoming.reduce((x, e) => x + e.share.total, 0);

  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 pb-16 pt-4">
      <Link href="/worker" className="text-sm text-muted">← My jobs</Link>
      <h1 className="text-2xl font-semibold tracking-tight">My earnings</h1>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-ink bg-white p-4"><div className="text-xs font-medium text-muted">Owed to you</div><div className="text-2xl font-semibold tracking-tight">{money(b.owed)}</div></div>
        <div className="rounded-lg border border-[#eaeaea] bg-white p-4"><div className="text-xs font-medium text-muted">Earned this month</div><div className="text-2xl font-semibold tracking-tight">{money(month)}</div></div>
      </div>
      <p className="text-xs text-muted">You earn your % of each job plus an even share of its tips once the customer has paid in full. Paid out so far: {money(b.paidOut)}.</p>

      <Section title="Earned">
        {counted.map((e) => (
          <Row key={e.jobId} href={`/worker/jobs/${e.jobId}`} date={e.paidAt} title={`${e.customer} · #${e.number}`} sub={`${e.share.rate}% = ${money(e.share.commission)}${e.share.tip ? ` + ${money(e.share.tip)} tip` : ""}`} amount={money(e.share.total)} />
        ))}
        {!counted.length && <Empty text="Nothing yet. Jobs show up here once they're paid." />}
      </Section>

      {upcoming.length > 0 && (
        <Section title={`Waiting on payment · ${money(pending)}`}>
          {upcoming.map((e) => (
            <Row key={e.jobId} href={`/worker/jobs/${e.jobId}`} date={e.scheduledAt} title={`${e.customer} · #${e.number}`} sub={`${e.share.rate}%${e.status === "COMPLETED" ? " · done, not paid yet" : ""}`} amount={money(e.share.total)} muted />
          ))}
        </Section>
      )}

      <Section title="Payouts received">
        {payouts.map((p) => <Row key={p.id} date={p.paidAt} title={money(p.amount)} sub={`${PAYOUT_METHODS[p.method] ?? p.method}${p.note ? ` · ${p.note}` : ""}`} />)}
        {!payouts.length && <Empty text="No payouts yet." />}
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-xs font-medium text-muted">{title}</h2>
      <div className="divide-y divide-[#eaeaea] overflow-hidden rounded-lg border border-[#eaeaea] bg-white">{children}</div>
    </section>
  );
}

function Row({ href, date, title, sub, amount, muted }: { href?: string; date: Date | null; title: string; sub: string; amount?: string; muted?: boolean }) {
  const inner = (
    <>
      <div className="w-12 shrink-0 text-center leading-tight">{date && <><div className="text-[10px] font-semibold uppercase text-muted">{fmtDate(date, "MMM")}</div><div className="text-lg font-bold">{fmtDate(date, "d")}</div></>}</div>
      <div className="min-w-0 flex-1"><div className="truncate font-semibold">{title}</div><div className="truncate text-sm text-muted">{sub}</div></div>
      {amount && <span className={muted ? "text-muted" : "font-semibold"}>{amount}</span>}
    </>
  );
  return href ? <Link href={href} className="flex items-center gap-3 p-3 hover:bg-[#fafafa]">{inner}</Link> : <div className="flex items-center gap-3 p-3">{inner}</div>;
}

function Empty({ text }: { text: string }) {
  return <p className="py-6 text-center text-sm text-muted">{text}</p>;
}
