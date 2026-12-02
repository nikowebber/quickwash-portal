import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { jobTotals, type jobInclude } from "@/lib/jobs";
import { StatusChip } from "./StatusChip";

export type FullJob = Prisma.JobGetPayload<{ include: typeof jobInclude }>;

export function JobRow({ job, href }: { job: FullJob; href: string }) {
  const t = jobTotals(job);
  const vehicles = [...new Set(job.lineItems.map((l) => l.vehicle && `${l.vehicle.year ?? ""} ${l.vehicle.make} ${l.vehicle.model}`.trim()).filter(Boolean))];
  return (
    <Link href={href} className="flex items-center gap-4 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
      <div className="w-20 shrink-0 text-xs text-slate-500">
        <div>{fmtDate(job.scheduledAt, "M/d/yy")}</div>
        <div>{fmtTime(job.scheduledAt)}</div>
      </div>
      <div className="min-w-0 flex-1 border-l-4 border-sky pl-3">
        <div className="truncate font-semibold text-navy">
          {job.number} · {vehicles.join(", ") || job.lineItems[0]?.name || "No services yet"}
        </div>
        <div className="truncate text-sm text-slate-500">{job.customer.name}{job.address ? ` · ${job.address}` : ""}</div>
        <div className="text-xs">
          <span className={t.due ? "font-semibold text-rose-600" : "text-emerald-600"}>{money(t.due)} due</span>
          <span className="text-slate-400"> of {money(t.total)}</span>
          {job.assignments.length > 0 && <span className="text-slate-400"> · {job.assignments.map((a) => a.user.name).join(", ")}</span>}
        </div>
      </div>
      <StatusChip status={job.status} />
    </Link>
  );
}
