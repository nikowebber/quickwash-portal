import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { jobTotals } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const customers = await db.customer.findMany({
    where: q ? { OR: ["name", "phone", "email", "address"].map((f) => ({ [f]: { contains: q, mode: "insensitive" as const } })) } : {},
    include: { vehicles: true, jobs: { include: { lineItems: true, payments: true }, orderBy: { scheduledAt: "desc" } } },
    orderBy: { name: "asc" },
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="hidden text-2xl font-bold text-ink md:block">Customers <span className="text-base font-normal text-slate-400">({customers.length})</span></h1>
        <div className="flex w-full gap-2 md:w-auto">
          <form className="flex-1 md:flex-none"><input name="q" defaultValue={q} placeholder="Search name, phone, email, address" className="input md:w-72" /></form>
          <Link href="/admin/customers/new" className="btn-primary">+ Customer</Link>
        </div>
      </div>
      <div className="card divide-y divide-slate-100 md:hidden">
        {customers.map((c) => (
          <Link key={c.id} href={`/admin/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/10 font-semibold text-brand">{c.name.slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{c.name}</div>
              <div className="truncate text-sm text-slate-500">{[c.phone, c.vehicles.map((v) => `${v.make} ${v.model}`).join(", ")].filter(Boolean).join(" · ")}</div>
            </div>
            <div className="text-right text-xs text-slate-400">{c.jobs.length} job{c.jobs.length === 1 ? "" : "s"}</div>
          </Link>
        ))}
      </div>
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-2">Name</th><th>Phone</th><th>Vehicles</th><th>Jobs</th><th>Lifetime</th><th>Last job</th></tr>
          </thead>
          <tbody>
            {customers.map((c) => {
              const spent = c.jobs.filter((j) => j.status === "COMPLETED").reduce((s, j) => s + jobTotals(j).total, 0);
              return (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2"><Link href={`/admin/customers/${c.id}`} className="font-semibold text-ink hover:underline">{c.name}</Link><div className="text-xs text-slate-500">{c.address}</div></td>
                  <td>{c.phone}</td>
                  <td className="text-slate-600">{c.vehicles.map((v) => `${v.make} ${v.model}`).join(", ")}</td>
                  <td>{c.jobs.length}</td>
                  <td className="font-semibold">{money(spent)}</td>
                  <td className="text-slate-500">{c.jobs[0] ? fmtDate(c.jobs[0].scheduledAt, "M/d/yy") : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
