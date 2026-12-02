import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { jobInclude, jobTotals, vehicleLabel } from "@/lib/jobs";
import { smsHref, telHref } from "@/lib/links";
import { CustomerForm } from "@/components/CustomerForm";
import { JobRow } from "@/components/JobCard";
import { deleteVehicle, saveVehicle } from "../../actions";

export const dynamic = "force-dynamic";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await db.customer.findUnique({
    where: { id },
    include: { vehicles: true, jobs: { include: jobInclude, orderBy: [{ scheduledAt: { sort: "desc", nulls: "first" } }] } },
  });
  if (!c) notFound();
  const done = c.jobs.filter((j) => j.status === "COMPLETED");
  const spent = done.reduce((s, j) => s + jobTotals(j).total, 0);
  const owed = done.reduce((s, j) => s + jobTotals(j).due, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/customers" className="hidden text-sm text-brand md:inline">← Customers</Link>
        <h1 className="hidden flex-1 text-2xl font-bold text-ink md:block">{c.name}</h1>
        {c.phone && <a href={telHref(c.phone)} className="btn-ghost">Call</a>}
        {c.phone && <a href={smsHref(c.phone)} className="btn-ghost">Text</a>}
        <Link href={`/admin/jobs/new?customer=${c.id}`} className="btn-primary">+ New job</Link>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="card p-4"><div className="label">Jobs</div><div className="font-display text-2xl font-bold text-ink">{c.jobs.length}</div></div>
        <div className="card p-4"><div className="label">Lifetime</div><div className="font-display text-2xl font-bold text-ink">{money(spent)}</div></div>
        <div className="card p-4"><div className="label">Owes</div><div className={`font-display text-2xl font-bold ${owed ? "text-rose-600" : "text-ink"}`}>{money(owed)}</div></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5"><h2 className="mb-3 font-bold text-ink">Details</h2><CustomerForm c={c} /></section>
        <section className="card p-5">
          <h2 className="mb-3 font-bold text-ink">Vehicles</h2>
          <ul className="space-y-2">
            {c.vehicles.map((v) => (
              <li key={v.id} className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-sm">
                <span>{vehicleLabel(v)} {v.size === "LARGE" && <span className="chip bg-gold/30 text-ink">Large SUV</span>}</span>
                <form action={deleteVehicle}><input type="hidden" name="id" value={v.id} /><button className="text-xs text-rose-500">Remove</button></form>
              </li>
            ))}
          </ul>
          <form action={saveVehicle} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <input type="hidden" name="customerId" value={c.id} />
            <input name="year" placeholder="Year" className="input" />
            <input name="make" placeholder="Make" required className="input" />
            <input name="model" placeholder="Model" className="input" />
            <input name="color" placeholder="Color" className="input" />
            <select name="size" className="input"><option value="STANDARD">Sedan/SUV</option><option value="LARGE">Large SUV</option></select>
            <button className="btn-primary">Add vehicle</button>
          </form>
        </section>
      </div>
      <section className="card overflow-hidden">
        <h2 className="border-b border-slate-100 px-4 py-3 font-bold text-ink">Job history</h2>
        {c.jobs.length ? c.jobs.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />) : <p className="px-4 py-8 text-center text-sm text-slate-400">No jobs yet.</p>}
      </section>
    </div>
  );
}
