import Link from "next/link";
import { fmtDate, money } from "@/lib/format";
import { defaultRate, jobSplit } from "@/lib/payouts";
import { EditCard, Field } from "@/components/EditCard";
import { saveJobPayouts } from "../../actions";

type Person = { id: string; name: string; color: string; payRate: number };
type Job = Omit<Parameters<typeof jobSplit>[0], "assignments"> & { id: string; assignments: { userId: string; rate: number; rateCustom: boolean; user: { name: string; color: string; payRate: number } }[] };

/** Crew & payouts: who is on the job and what each of them gets, plus Quickwash's cut and the tip split. */
export function CrewPayoutsCard({ job, workers }: { job: Job; workers: Person[] }) {
  const s = jobSplit(job);
  const n = job.assignments.length;
  // Everyone who can be assigned, plus anyone already on the job who has since been deactivated.
  const people = [...workers, ...job.assignments.filter((a) => !workers.some((w) => w.id === a.userId)).map((a) => ({ id: a.userId, ...a.user }))];
  const off = s.allocated - 100;
  const crewTotal = s.shares.reduce((x, r) => x + r.total, 0);

  return (
    <EditCard
      title="Crew & payouts"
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
          {!n && <p className="py-2.5 text-[15px] text-muted">Nobody is assigned yet. Tap Edit to add crew.</p>}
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
          <input type="hidden" name="crew" value="1" />
          <Field label="Quickwash cut (%)"><input name="businessRate" type="number" min={0} max={100} inputMode="numeric" defaultValue={job.businessRate} /></Field>
          <div>
            <div className="label">Crew</div>
            {people.map((w) => {
              const a = job.assignments.find((x) => x.userId === w.id);
              return (
                <div key={w.id} className="group flex items-center gap-3 border-b border-slate-100 py-2 last:border-0">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-[15px]">
                    <input type="checkbox" name="assignee" value={w.id} defaultChecked={Boolean(a)} className="h-5 w-5 shrink-0 accent-[var(--color-brand)]" />
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: w.color }} />
                    <span className="truncate">{w.name}</span>
                  </label>
                  <Field label="%" className="w-20 shrink-0 opacity-40 group-has-[:checked]:opacity-100">
                    <input name={`rate_${w.id}`} type="number" min={0} max={100} inputMode="numeric" aria-label={`${w.name} (%)`} defaultValue={a?.rate} placeholder={String(a ? defaultRate(n, job.businessRate, w.payRate) : w.payRate)} />
                  </Field>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted">Each person gets their % of the job total (after discounts, before tax). Tips are always split evenly. Tick who&apos;s on the job. Clear a % box to go back to that person&apos;s default{n === 1 ? ` (alone on a job: everything but Quickwash's cut)` : ""}.</p>
        </>
      }
    />
  );
}
