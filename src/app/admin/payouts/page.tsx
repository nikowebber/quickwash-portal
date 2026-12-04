import Link from "next/link";
import { format } from "date-fns";
import { fmtDate, money, toLocal } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { allBalances } from "@/lib/payouts";
import { ListPanel } from "@/components/DetailHeader";
import { EditCard, Field, InfoRow } from "@/components/EditCard";
import { Icon } from "@/components/Icon";
import { savePayoutSettings } from "../actions";

export const dynamic = "force-dynamic";

export default async function PayoutsPage() {
  const [rows, s] = await Promise.all([allBalances(), getSettings()]);
  const owed = rows.reduce((x, r) => x + Math.max(0, r.owed), 0);

  return (
    <div className="space-y-3">
      <ListPanel
        title="Payouts"
        actions={<span className="text-right text-xs leading-tight text-muted">Owed to crew<br /><b className="text-lg text-ink">{money(owed)}</b></span>}
        head={<><span className="flex-1">Employee</span><span className="w-28 text-right">Earned</span><span className="w-28 text-right">Paid out</span><span className="w-28 text-right">Owed</span><span className="w-4" /></>}
      >
        {rows.map((r) => (
          <Link key={r.user.id} href={`/admin/payouts/${r.user.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: r.user.color }}>{r.user.name.slice(0, 1)}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold">{r.user.name}</div>
              <div className="truncate text-sm text-muted">
                {r.jobs} paid job{r.jobs === 1 ? "" : "s"} · default {r.user.payRate}%{r.lastPaid ? ` · last paid ${fmtDate(r.lastPaid, "M/d/yy")}` : ""}
              </div>
              <div className="text-[13px] text-muted md:hidden">Earned {money(r.earned)} · Paid {money(r.paidOut)}</div>
            </div>
            <span className="hidden w-28 text-right text-[15px] md:block">{money(r.earned)}</span>
            <span className="hidden w-28 text-right text-[15px] md:block">{money(r.paidOut)}</span>
            <span className={`w-28 text-right text-[15px] font-semibold ${r.owed > 0 ? "text-ink" : "text-muted"}`}>{money(r.owed)}</span>
            <Icon name="chevron" className="h-4 w-4 shrink-0 text-slate-300" />
          </Link>
        ))}
        {!rows.length && <p className="px-4 py-10 text-center text-sm text-muted">No employees yet</p>}
      </ListPanel>

      <EditCard
        title="Payout settings"
        action={savePayoutSettings}
        className="max-w-xl"
        view={
          <>
            <InfoRow label="Quickwash cut on new jobs">{`${s.businessCut}% of the job total`}</InfoRow>
            <InfoRow label="Counting jobs paid since">{fmtDate(s.payoutsStart, "MMM d, yyyy")}</InfoRow>
            <p className="pt-2 text-sm text-muted">Each person earns their % of a job (set on the job) plus an even share of its tips, once the job is fully paid. Default rates are on each <Link href="/admin/team" className="underline">employee</Link>.</p>
          </>
        }
        form={
          <>
            <Field label="Quickwash cut on new jobs (%)"><input name="businessCut" type="number" min={0} max={100} defaultValue={s.businessCut} /></Field>
            <Field label="Count jobs paid on or after"><input name="payoutsStart" type="date" defaultValue={format(toLocal(s.payoutsStart), "yyyy-MM-dd")} /></Field>
            <p className="text-xs text-muted">Jobs paid before this date still show their split, but don&apos;t add to what anyone is owed.</p>
          </>
        }
      />
    </div>
  );
}
