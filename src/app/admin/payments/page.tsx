import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { ListPanel } from "@/components/DetailHeader";
import { Icon } from "@/components/Icon";
import { StatusFilter } from "@/components/StatusFilter";
import { METHOD } from "../jobs/[id]/PaymentsTab";

export const dynamic = "force-dynamic";

const CHIP: Record<string, [string, string]> = {
  paid: ["Paid", "bg-emerald-50 text-emerald-700"], pending: ["Pending", "bg-amber-50 text-amber-800"], past_due: ["Past due", "bg-rose-50 text-rose-700"],
  failed: ["Failed", "bg-rose-50 text-rose-700"], refunded: ["Refunded", "bg-slate-100 text-slate-700"], partial_refund: ["Partial refund", "bg-slate-100 text-slate-700"],
  canceled: ["Canceled", "bg-slate-100 text-muted"],
};

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f = "all" } = await searchParams;
  const all = await db.payment.findMany({ include: { job: { include: { customer: true } } }, orderBy: { paidAt: "desc" }, take: 500 });
  const now = new Date();
  const view = (p: (typeof all)[number]) => (p.status === "pending" && p.dueAt && p.dueAt < now ? "past_due" : p.status);
  const keys = ["all", "pending", "paid", "past_due", "failed", "refunded", "partial_refund"];
  const tabs = keys.map((k) => ({ key: k, label: k === "all" ? "All" : CHIP[k][0], count: k === "all" ? all.length : all.filter((p) => view(p) === k).length, href: k === "all" ? "/admin/payments" : `/admin/payments?f=${k}` }));
  const shown = f === "all" ? all : all.filter((p) => view(p) === f);
  const total = shown.filter((p) => ["paid", "partial_refund", "refunded"].includes(p.status)).reduce((s, p) => s + p.amount - p.refunded, 0);

  return (
    <ListPanel
      title="Payments"
      actions={<span className="text-right text-xs leading-tight text-muted">Collected<br /><b className="text-lg text-ink">{money(total)}</b></span>}
      filters={<StatusFilter current={f} tabs={tabs} />}
    >
      {shown.map((p) => {
        const [label, cls] = CHIP[view(p)] ?? CHIP.paid;
        return (
          <Link key={p.id} href={`/admin/jobs/${p.jobId}?tab=payments`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
            <div className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-slate-50 py-1 leading-tight"><span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{fmtDate(p.paidAt, "MMM")}</span><span className="text-lg font-bold">{fmtDate(p.paidAt, "d")}</span></div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold">{p.title || `Payment - Job ${p.job.number}`}</div>
              <div className="truncate text-sm text-muted">{p.job.customer.name} · {fmtTime(p.paidAt)} · {METHOD[p.method] ?? p.method}{p.cardLabel ? ` · ${p.cardLabel}` : ""}</div>
              <div className="text-[13px]"><b>{money(p.amount)}</b>{p.tip > 0 && <span className="text-muted"> + {money(p.tip)} tip</span>}</div>
            </div>
            <span className={`chip shrink-0 ${cls}`}>{label}</span>
            <Icon name="chevron" className="hidden h-4 w-4 shrink-0 text-slate-300 sm:block" />
          </Link>
        );
      })}
      {!shown.length && <p className="px-4 py-10 text-center text-sm text-muted">No results found</p>}
    </ListPanel>
  );
}
