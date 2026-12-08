import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { jobTotals, type jobInclude } from "@/lib/jobs";
import { StatusChip } from "./StatusChip";
import { Icon } from "./Icon";

export type FullJob = Prisma.JobGetPayload<{ include: typeof jobInclude }>;

export function jobTitle(job: Pick<FullJob, "number" | "lineItems" | "customer">) {
  const vehicles = [...new Set(job.lineItems.map((l) => l.vehicle && `${l.vehicle.year ?? ""} ${l.vehicle.make} ${l.vehicle.model}`.trim()).filter(Boolean))];
  return `${job.number} - ${vehicles.join(", ") || job.lineItems[0]?.name || job.customer.name}`;
}

/** One row of a job list: date tile, title and customer, status and amount due. */
export function JobRow({ job, href }: { job: FullJob; href: string }) {
  const t = jobTotals(job);
  const d = job.scheduledAt ?? job.createdAt;
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50">
      <div className={`flex w-12 shrink-0 flex-col items-center rounded-lg py-1 leading-tight ${job.scheduledAt ? "bg-slate-50 text-ink" : "text-muted"}`}>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{fmtDate(d, "MMM")}</span>
        <span className="text-lg font-bold">{fmtDate(d, "d")}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-ink">{jobTitle(job)}</div>
        <div className="truncate text-[13px] text-muted">{job.customer.name}{job.scheduledAt ? ` · ${fmtTime(job.scheduledAt)}` : " · Not scheduled"}{job.status === "SCHEDULED" && job.confirmedAt && <span className="text-emerald-700"> · Confirmed</span>}</div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <StatusChip status={job.status} />
        <span className={`text-xs ${t.due ? "font-semibold text-ink" : "text-muted"}`}>{t.due ? `${money(t.due)} due` : "Paid up"}</span>
      </div>
      <Icon name="chevron" className="hidden h-4 w-4 shrink-0 text-slate-300 sm:block" />
    </Link>
  );
}
