import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { STATUS_BORDER, fmtDate, fmtTime, money } from "@/lib/format";
import { jobTotals, type jobInclude } from "@/lib/jobs";
import { StatusChip } from "./StatusChip";
import { Icon } from "./Icon";

export type FullJob = Prisma.JobGetPayload<{ include: typeof jobInclude }>;

export function jobTitle(job: Pick<FullJob, "number" | "lineItems" | "customer">) {
  const vehicles = [...new Set(job.lineItems.map((l) => l.vehicle && `${l.vehicle.year ?? ""} ${l.vehicle.make} ${l.vehicle.model}`.trim()).filter(Boolean))];
  return `${job.number} - ${vehicles.join(", ") || job.lineItems[0]?.name || job.customer.name}`;
}

/** One row of a Urable-style job list: date | colored bar, title, customer, amount due | status. */
export function JobRow({ job, href }: { job: FullJob; href: string }) {
  const t = jobTotals(job);
  return (
    <Link href={href} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
      <div className="w-[68px] shrink-0 text-[13px] leading-tight text-muted">
        {job.scheduledAt ? <><div>{fmtDate(job.scheduledAt, "M/d/yy")}</div><div>{fmtTime(job.scheduledAt)}</div></> : <div>{fmtDate(job.createdAt, "M/d/yy")}</div>}
      </div>
      <div className={`min-w-0 flex-1 border-l-[3px] pl-3 ${STATUS_BORDER[job.status]}`}>
        <div className="truncate text-[17px] text-ink">{jobTitle(job)}</div>
        <div className="truncate text-[15px] text-muted">{job.customer.name}</div>
        <div className="text-[13px]"><b className={t.due ? "text-ink" : "text-ok"}>{money(t.due)}</b> <span className="text-muted">due</span></div>
      </div>
      <StatusChip status={job.status} />
      <Icon name="chevron" className="h-5 w-5 shrink-0 text-slate-400" />
    </Link>
  );
}
