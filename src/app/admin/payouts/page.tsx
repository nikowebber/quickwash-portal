import Link from "next/link";
import { format } from "date-fns";
import { fmtDate, localDay, money, toLocal } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { PAYOUT_METHODS, allBalances } from "@/lib/payouts";
import { ListPanel } from "@/components/DetailHeader";
import { EditCard, Field, InfoRow } from "@/components/EditCard";
import { PayoutRow } from "./[id]/RecordPayoutForm";
import { savePayoutSettings } from "../actions";

export const dynamic = "force-dynamic";

export default async function PayoutsPage() {
  const [rows, s] = await Promise.all([allBalances(), getSettings()]);
  const today = localDay();
  const owed = rows.reduce((x, r) => x + Math.max(0, r.owed), 0);

  return (
    <div className="space-y-3">
      <ListPanel
        title="Payouts"
        actions={<span className="text-right text-xs leading-tight text-muted">Owed to crew<br /><b className="text-lg text-ink">{money(owed)}</b></span>}
        head={<><span className="flex-1 pl-12">Employee</span><span className="w-28 text-right">Earned</span><span className="w-28 text-right">Paid</span><span className="w-28 text-right">Owed</span><span className="w-[88px]" /></>}
      >
        {rows.map((r) => (
          <PayoutRow key={r.user.id} userId={r.user.id} owed={Math.max(0, r.owed)} today={today} methods={PAYOUT_METHODS}>
            <Link href={`/admin/payouts/${r.user.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: r.user.color }}>{r.user.name.slice(0, 1)}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{r.user.name}</div>
                <div className="text-sm md:hidden">Owed <b className={r.owed > 0 ? "text-ink" : "text-muted"}>{money(r.owed)}</b></div>
                <div className="truncate text-xs text-muted md:hidden">Earned {money(r.earned)} · Paid {money(r.paidOut)}</div>
                <div className="hidden truncate text-sm text-muted md:block">{r.lastPaid ? `Last paid ${fmtDate(r.lastPaid, "M/d/yy")}` : "Not paid yet"}</div>
              </div>
              <span className="hidden w-28 text-right text-[15px] md:block">{money(r.earned)}</span>
              <span className="hidden w-28 text-right text-[15px] md:block">{money(r.paidOut)}</span>
              <span className={`hidden w-28 text-right text-[15px] font-semibold md:block ${r.owed > 0 ? "text-ink" : "text-muted"}`}>{money(r.owed)}</span>
            </Link>
          </PayoutRow>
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
          </>
        }
        form={
          <>
            <Field label="Quickwash cut on new jobs (%)"><input name="businessCut" type="number" min={0} max={100} defaultValue={s.businessCut} /></Field>
            <Field label="Count jobs paid on or after"><input name="payoutsStart" type="date" defaultValue={format(toLocal(s.payoutsStart), "yyyy-MM-dd")} /></Field>
          </>
        }
      />
    </div>
  );
}
