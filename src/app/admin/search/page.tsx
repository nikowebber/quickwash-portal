import Link from "next/link";
import { db } from "@/lib/db";
import { jobInclude } from "@/lib/jobs";
import { stageOf } from "@/lib/stages";
import { JobRow } from "@/components/JobCard";
import { SearchBox } from "@/components/SearchBox";
import { Icon } from "@/components/Icon";

export const dynamic = "force-dynamic";

/** One search box for everything: customers, jobs, cars, phone numbers, job numbers. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim();
  const ci = { contains: q, mode: "insensitive" as const };
  const digits = q.replace(/\D/g, "");
  const car = { vehicles: { some: { OR: [{ make: ci }, { model: ci }] } } };
  const [customers, jobs] = q
    ? await Promise.all([
        db.customer.findMany({
          where: { OR: [{ name: ci }, { email: ci }, { address: ci }, { company: ci }, { phone: ci }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []), car] },
          include: { vehicles: true },
          orderBy: { name: "asc" },
          take: 20,
        }),
        db.job.findMany({
          where: { OR: [
            ...(/^\d+$/.test(q) ? [{ number: Number(q) }] : []),
            { customer: { OR: [{ name: ci }, { phone: ci }] } }, { address: ci },
            { lineItems: { some: { OR: [{ name: ci }, { vehicle: { OR: [{ make: ci }, { model: ci }] } }] } } },
          ] },
          include: jobInclude,
          orderBy: { number: "desc" },
          take: 20,
        }),
      ])
    : [[], []];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="space-y-3 pt-1">
        <h1 className="page-title">Search</h1>
        <SearchBox placeholder="Name, phone, email, car, job #" defaultValue={q} autoFocus={!q} />
      </div>
      {!q ? (
        <p className="px-1 text-sm text-muted">Find any customer or job by name, phone number, email, address, car or job number.</p>
      ) : (
        <>
          <section className="card overflow-hidden">
            <h2 className="h-card border-b border-slate-100 px-4 py-3">Customers <span className="font-normal text-muted">{customers.length}</span></h2>
            <div className="divide-y divide-slate-100">
              {customers.map((c) => {
                const st = stageOf(c.stage);
                return (
                  <Link key={c.id} href={`/admin/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                    <Icon name="user" className="h-5 w-5 shrink-0 text-muted" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold">{c.name}</div>
                      <div className="truncate text-[13px] text-muted">{[c.phone, c.vehicles.map((v) => `${v.year ?? ""} ${v.make} ${v.model}`.trim()).join(", ")].filter(Boolean).join(" · ")}</div>
                    </div>
                    <span className={`chip ${st.cls}`}>{st.label}</span>
                  </Link>
                );
              })}
              {!customers.length && <p className="px-4 py-6 text-sm text-muted">No customers match “{q}”.</p>}
            </div>
          </section>
          <section className="card overflow-hidden">
            <h2 className="h-card border-b border-slate-100 px-4 py-3">Jobs and quotes <span className="font-normal text-muted">{jobs.length}</span></h2>
            <div className="divide-y divide-slate-100">
              {jobs.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />)}
              {!jobs.length && <p className="px-4 py-6 text-sm text-muted">No jobs match “{q}”.</p>}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
