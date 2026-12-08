import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { InspectionView, loadInspection } from "@/components/InspectionView";
import { inspectionTitle } from "@/lib/inspectionTypes";

export const dynamic = "force-dynamic";

export default async function WorkerInspection({ params }: { params: Promise<{ id: string; iid: string }> }) {
  const { id, iid } = await params;
  const me = await requireUser();
  const insp = await loadInspection(id, iid);
  if (!insp || (me.role !== "OWNER" && !insp.job.assignments.some((a) => a.userId === me.uid))) notFound();
  return (
    <div className="mx-auto max-w-xl space-y-3 px-4 pb-10 pt-4">
      <Link href={`/worker/jobs/${id}`} className="text-sm text-muted">← {insp.job.customer.name}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{inspectionTitle(insp.kind)}</h1>
      <InspectionView insp={insp} me={me} />
    </div>
  );
}
