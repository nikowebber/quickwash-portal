import Link from "next/link";
import type { JobStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { jobInclude } from "@/lib/jobs";
import { JobRow } from "@/components/JobCard";

export const dynamic = "force-dynamic";

const TABS: { key: JobStatus | "ALL"; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "QUOTE", label: "Quotes" },
  { key: "SCHEDULED", label: "Scheduled" },
  { key: "IN_PROGRESS", label: "In progress" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELED", label: "Canceled" },
];

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const { status = "ALL", q = "" } = await searchParams;
  const counts = await db.job.groupBy({ by: ["status"], _count: true });
  const count = (k: string) => (k === "ALL" ? counts.reduce((s, c) => s + c._count, 0) : counts.find((c) => c.status === k)?._count ?? 0);
  const jobs = await db.job.findMany({
    where: {
      ...(status !== "ALL" ? { status: status as JobStatus } : {}),
      ...(q ? { OR: [{ customer: { name: { contains: q, mode: "insensitive" } } }, { address: { contains: q, mode: "insensitive" } }, { lineItems: { some: { vehicle: { OR: [{ make: { contains: q, mode: "insensitive" } }, { model: { contains: q, mode: "insensitive" } }] } } } }] } : {}),
    },
    include: jobInclude,
    orderBy: [{ scheduledAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
    take: 200,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="hidden text-2xl font-bold text-ink md:block">Jobs</h1>
        <div className="flex w-full gap-2 md:w-auto">
          <form className="flex-1 md:flex-none"><input name="q" defaultValue={q} placeholder="Search customer, car, address" className="input md:w-64" />{status !== "ALL" && <input type="hidden" name="status" value={status} />}</form>
          <Link href="/admin/jobs/new" className="btn-primary hidden md:inline-flex">+ New job</Link>
        </div>
      </div>
      <div className="card overflow-hidden">
        <div className="flex overflow-x-auto border-b border-slate-200">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.key === "ALL" ? "/admin/jobs" : `/admin/jobs?status=${t.key}`}
              className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold uppercase tracking-wide ${status === t.key ? "border-brand text-brand" : "border-transparent text-slate-400 hover:text-slate-600"}`}
            >
              {t.label} <span className="ml-1 rounded bg-slate-100 px-1.5 text-xs text-slate-500">{count(t.key)}</span>
            </Link>
          ))}
        </div>
        {jobs.length ? jobs.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />) : <p className="px-4 py-10 text-center text-sm text-slate-400">No jobs here yet.</p>}
      </div>
    </div>
  );
}
