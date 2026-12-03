import type { JobStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { jobInclude } from "@/lib/jobs";
import { JobRow } from "@/components/JobCard";
import { ListPanel } from "@/components/DetailHeader";
import { StatusFilter } from "@/components/StatusFilter";
import { SearchBox } from "@/components/SearchBox";

export const dynamic = "force-dynamic";

const TABS: { key: JobStatus | "ALL"; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "QUOTE", label: "Quotes" },
  { key: "SCHEDULED", label: "Scheduled" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "COMPLETED", label: "Completed" },
  { key: "CANCELED", label: "Canceled" },
];

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; tag?: string }> }) {
  const { status = "ALL", q = "", tag } = await searchParams;
  const counts = await db.job.groupBy({ by: ["status"], _count: true });
  const count = (k: string) => (k === "ALL" ? counts.reduce((s, c) => s + c._count, 0) : counts.find((c) => c.status === k)?._count ?? 0);
  const jobs = await db.job.findMany({
    where: {
      ...(status !== "ALL" ? { status: status as JobStatus } : {}),
      ...(tag ? { tags: { some: { id: tag } } } : {}),
      ...(q ? { OR: [
        { customer: { name: { contains: q, mode: "insensitive" } } }, { address: { contains: q, mode: "insensitive" } },
        ...(/^\d+$/.test(q) ? [{ number: Number(q) }] : []),
        { lineItems: { some: { vehicle: { OR: [{ make: { contains: q, mode: "insensitive" } }, { model: { contains: q, mode: "insensitive" } }] } } } },
      ] } : {}),
    },
    include: jobInclude,
    orderBy: [{ number: "desc" }],
    take: 300,
  });
  const qs = (k: string) => `/admin/jobs${k === "ALL" ? "" : `?status=${k}`}`;

  return (
    <ListPanel
      title={status === "QUOTE" ? "Quotes" : "Jobs"}
      actions={<SearchBox placeholder="Search name, car, job #" defaultValue={q} hidden={status !== "ALL" ? { status } : undefined} />}
      filters={<StatusFilter current={status} tabs={TABS.map((t) => ({ ...t, href: qs(t.key), count: count(t.key) }))} />}
      head={<><span className="w-[68px]">Date</span><span className="flex-1 pl-3">Job # - Title</span><span className="pr-8">Status</span></>}
    >
      {jobs.length ? jobs.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />) : <p className="px-4 py-10 text-center text-sm text-muted">No results found</p>}
    </ListPanel>
  );
}
