import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { ListPanel } from "@/components/DetailHeader";
import { Icon } from "@/components/Icon";
import { StatusFilter } from "@/components/StatusFilter";
import { METHOD } from "../jobs/[id]/PaymentsTab";

export const dynamic = "force-dynamic";

const CHIP: Record<string, [string, string]> = {
  paid: ["Paid", "bg-ok text-white"], pending: ["Pending", "bg-warn text-ink"], past_due: ["Past due", "bg-rose-500 text-white"],
  failed: ["Failed", "bg-rose-100 text-rose-700"], refunded: ["Refunded", "bg-muted text-white"], partial_refund: ["Partial refund", "bg-slate-200 text-ink"],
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
      actions={<span className="text-right text-sm text-muted">Collected<br /><b className="text-lg text-ok">{money(total)}</b></span>}
      filters={<StatusFilter current={f} tabs={tabs} />}
      head={<><span className="w-[68px]">Date</span><span className="flex-1">Title</span><span className="pr-8">Status</span></>}
    >
      {shown.map((p) => {
        const [label, cls] = CHIP[view(p)] ?? CHIP.paid;
        return (
          <Link key={p.id} href={`/admin/jobs/${p.jobId}?tab=payments`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
            <div className="w-[68px] shrink-0 text-[13px] leading-tight text-muted">{fmtDate(p.paidAt, "M/d/yy")}<br />{fmtTime(p.paidAt)}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[17px]">{p.title || `Payment - Job ${p.job.number}`}</div>
              <div className="truncate text-sm text-muted">{p.job.customer.name} · {METHOD[p.method] ?? p.method}{p.cardLabel ? ` · ${p.cardLabel}` : ""}</div>
              <div className="text-[13px]"><b>{money(p.amount)}</b>{p.tip > 0 && <span className="text-muted"> + {money(p.tip)} tip</span>}</div>
            </div>
            <span className={`chip shrink-0 ${cls}`}>{label}</span>
            <Icon name="chevron" className="h-5 w-5 shrink-0 text-slate-400" />
          </Link>
        );
      })}
      {!shown.length && <p className="px-4 py-10 text-center text-sm text-muted">No results found</p>}
    </ListPanel>
  );
}
