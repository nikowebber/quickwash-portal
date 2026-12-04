import Link from "next/link";
import { fmtDate, money } from "@/lib/format";
import { defaultRate, jobSplit } from "@/lib/payouts";
import { EditCard, Field } from "@/components/EditCard";
import { saveJobPayouts } from "../../actions";

type Job = Omit<Parameters<typeof jobSplit>[0], "assignments"> & { id: string; assignments: { userId: string; rate: number; rateCustom: boolean; user: { name: string; color: string; payRate: number } }[] };

/** Who gets what from this job: Quickwash's cut, each person's commission, and the tip split. */
export function PayoutsCard({ job }: { job: Job }) {
  const s = jobSplit(job);
  const n = job.assignments.length;
  const off = s.allocated - 100;
  const crewTotal = s.shares.reduce((x, r) => x + r.total, 0);

  return (
    <EditCard
      title="Payouts"
      hint="(% of the job total)"
      action={saveJobPayouts}
      right={s.paidOff
        ? <span className="chip bg-emerald-50 text-emerald-700">Earned {s.paidAt ? fmtDate(s.paidAt, "M/d") : ""}</span>
        : <span className="chip bg-slate-100 text-muted">Counts once paid</span>}
      view={
        <>
          <p className="mb-1 text-sm text-muted">Split of {money(s.base)} (job total before tax){s.tips > 0 ? `, plus ${money(s.tips)} in tips split evenly` : ""}.</p>
          <div className="flex items-center gap-3 border-b border-slate-100 py-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">QW</span>
            <div className="min-w-0 flex-1"><div className="text-[15px]">Quickwash</div><div className="text-sm text-muted">{job.businessRate}%</div></div>
            <b className="text-[15px]">{money(s.business)}</b>
          </div>
          {s.shares.map((r) => (
            <div key={r.userId} className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-0">
              <span className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: r.color }}>{r.name.slice(0, 1)}</span>
              <div className="min-w-0 flex-1">
                <Link href={`/admin/payouts/${r.userId}`} className="text-[15px] hover:underline">{r.name}</Link>
                <div className="text-sm text-muted">{r.rate}% · {money(r.commission)}{r.tip > 0 ? ` + ${money(r.tip)} tip` : ""}</div>
              </div>
              <b className="text-[15px]">{money(r.total)}</b>
            </div>
          ))}
          {!n && <p className="py-2.5 text-[15px] text-muted">Nobody is assigned yet. Add people under Schedule.</p>}
          {n > 0 && off !== 0 && (
            <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Shares add up to {s.allocated}%, not 100%. {off < 0 ? `${-off}% (${money(Math.round((s.base * -off) / 100))}) isn't going to anyone.` : `That's ${off}% (${money(Math.round((s.base * off) / 100))}) more than the job total.`}
            </p>
          )}
          {n > 0 && <div className="mt-2 flex justify-between text-sm text-muted"><span>Crew total</span><span>{money(crewTotal)}</span></div>}
        </>
      }
      form={
        <>
          <input type="hidden" name="id" value={job.id} />
          <Field label="Quickwash cut (%)"><input name="businessRate" type="number" min={0} max={100} inputMode="numeric" defaultValue={job.businessRate} /></Field>
          {job.assignments.map((a) => (
            <Field key={a.userId} label={`${a.user.name} (%)`}>
              <input name={`rate_${a.userId}`} type="number" min={0} max={100} inputMode="numeric" defaultValue={a.rate} placeholder={String(defaultRate(n, job.businessRate, a.user.payRate))} />
            </Field>
          ))}
          {!n && <p className="text-sm text-muted">Assign people under Schedule first.</p>}
          <p className="text-xs text-muted">Each person gets their % of the job total (after discounts, before tax). Tips are always split evenly. Clear a box to go back to that person&apos;s default{n === 1 ? ` (alone on a job: everything but Quickwash's cut)` : ""}.</p>
        </>
      }
    />
  );
}
