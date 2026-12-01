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
        <h1 className="text-2xl font-bold text-navy">Customers <span className="text-base font-normal text-slate-400">({customers.length})</span></h1>
        <div className="flex gap-2">
          <form><input name="q" defaultValue={q} placeholder="Search name, phone, email, address" className="input w-72" /></form>
          <Link href="/admin/customers/new" className="btn-gold">+ Customer</Link>
        </div>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-2">Name</th><th>Phone</th><th>Vehicles</th><th>Jobs</th><th>Lifetime</th><th>Last job</th></tr>
          </thead>
          <tbody>
            {customers.map((c) => {
              const spent = c.jobs.filter((j) => j.status === "COMPLETED").reduce((s, j) => s + jobTotals(j).total, 0);
              return (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2"><Link href={`/admin/customers/${c.id}`} className="font-semibold text-navy hover:underline">{c.name}</Link><div className="text-xs text-slate-500">{c.address}</div></td>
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
