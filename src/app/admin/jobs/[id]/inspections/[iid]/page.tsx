import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { DetailHeader } from "@/components/DetailHeader";
import { InspectionView, loadInspection } from "@/components/InspectionView";
import { inspectionTitle } from "@/lib/inspectionTypes";

export const dynamic = "force-dynamic";

export default async function AdminInspection({ params }: { params: Promise<{ id: string; iid: string }> }) {
  const { id, iid } = await params;
  const me = await requireOwner();
  const insp = await loadInspection(id, iid);
  if (!insp) notFound();
  return (
    <div>
      <DetailHeader title={inspectionTitle(insp.kind)} sub={`Job #${insp.job.number} · ${insp.job.customer.name}`} back={`/admin/jobs/${id}?tab=inspections`} />
      <div className="mx-auto max-w-2xl"><InspectionView insp={insp} me={me} /></div>
    </div>
  );
}
