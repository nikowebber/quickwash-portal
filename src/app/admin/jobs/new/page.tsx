import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { NewJobForm } from "./NewJobForm";

export const dynamic = "force-dynamic";

export default async function NewJobPage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const { customer } = await searchParams;
  const me = await getSession();
  const [customers, services, workers] = await Promise.all([
    db.customer.findMany({ include: { vehicles: true }, orderBy: { name: "asc" } }),
    db.service.findMany({ where: { active: true }, include: { category: true }, orderBy: [{ category: { sort: "asc" } }, { sort: "asc" }] }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="page-title">New job</h1>
      <NewJobForm customers={customers} services={services} workers={workers.map((w) => ({ id: w.id, name: w.name }))} initialCustomer={customer} meId={me?.uid} />
    </div>
  );
}
