import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { vehicleLabel } from "@/lib/jobs";
import { damageType, inspectionTitle } from "@/lib/inspectionTypes";
import { clearSignature, deleteInspection, saveInspectionDetails, setInspectionDone } from "@/lib/inspections";
import { deletePhoto } from "@/lib/photos";
import type { Session } from "@/lib/session";
import { ConfirmButton } from "./ConfirmButton";
import { Icon } from "./Icon";
import { PhotoUploader } from "./PhotoUploader";
import { SignaturePad } from "./SignaturePad";
import { VehicleDiagram } from "./VehicleDiagram";

export async function loadInspection(jobId: string, id: string) {
  return db.inspection.findFirst({
    where: { id, jobId },
    include: {
      vehicle: true,
      marks: { orderBy: { createdAt: "asc" }, include: { photos: { select: { id: true } } } },
      photos: { select: { id: true, markId: true, uploadedBy: true, createdAt: true }, orderBy: { createdAt: "asc" } },
      job: { include: { customer: { include: { vehicles: true } }, lineItems: { select: { vehicleId: true } }, assignments: true } },
    },
  });
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadInspection>>>;

/** The inspection screen, shared by the owner's job page and the crew app. */
export function InspectionView({ insp, me }: { insp: Loaded; me: Session }) {
  const job = insp.job;
  const onJob = new Set(job.lineItems.map((l) => l.vehicleId).filter(Boolean));
  const vehicles = job.customer.vehicles.filter((v) => onJob.has(v.id) || v.id === insp.vehicleId);
  const options = vehicles.length ? vehicles : job.customer.vehicles;
  const owner = me.role === "OWNER";
  const canDelete = owner || insp.createdBy === me.name;
  const marks = insp.marks.map((m) => ({ id: m.id, x: m.x, y: m.y, type: m.type, note: m.note, createdBy: m.createdBy, photos: m.photos.map((p) => p.id) }));
  const done = Boolean(insp.completedAt);

  return (
    <div className="space-y-3">
      <section className="card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="h-card">{inspectionTitle(insp.kind)}</h2>
            <p className="text-sm text-muted">{insp.kind === "after" ? "Check-out walkaround when the job is done" : "Check-in walkaround before you start, so existing damage is on record"}</p>
          </div>
          <span className={`chip ${done ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{done ? "Completed" : "In progress"}</span>
        </div>
        <form action={saveInspectionDetails} className="mt-3 space-y-2">
          <input type="hidden" name="id" value={insp.id} />
          {options.length > 1 ? (
            <label className="block"><span className="label">Vehicle</span>
              <select name="vehicleId" defaultValue={insp.vehicleId ?? ""} className="input">
                {options.map((v) => <option key={v.id} value={v.id}>{vehicleLabel(v)}</option>)}
              </select>
            </label>
          ) : (
            <div className="text-[15px]"><span className="label">Vehicle</span>{insp.vehicle ? vehicleLabel(insp.vehicle) : options[0] ? vehicleLabel(options[0]) : "No vehicle on this job"}</div>
          )}
          <label className="block"><span className="label">Notes</span>
            <textarea name="notes" defaultValue={insp.notes ?? ""} rows={2} className="input" placeholder="Overall condition, heavy dirt, pet hair, things the customer pointed out" />
          </label>
          <button className="btn-ghost">Save</button>
        </form>
      </section>

      <section className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="h-card">Damage</h2>
          <span className="text-xs text-muted">{marks.length ? `${marks.length} marked` : "None marked"}</span>
        </div>
        <VehicleDiagram inspectionId={insp.id} jobId={job.id} marks={marks} />
        {marks.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100 text-sm">
            {marks.map((m) => {
              const d = damageType(m.type);
              return (
                <li key={m.id} className="flex items-center gap-3 py-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: d.color }}>{d.letter}</span>
                  <span className="min-w-0 flex-1"><b className="font-semibold">{d.label}</b>{m.note ? <span className="text-[#52525b]"> · {m.note}</span> : null}</span>
                  {m.photos.length > 0 && <span className="flex items-center gap-1 text-xs text-muted"><Icon name="camera" className="h-3.5 w-3.5" />{m.photos.length}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="h-card">Photos</h2>
          <span className="text-xs text-muted">{insp.photos.length}</span>
        </div>
        <p className="mb-3 text-sm text-muted">Walk around the car: front, both sides, rear, wheels and the interior. Photos are shrunk on the phone before they upload.</p>
        <PhotoUploader jobId={job.id} inspectionId={insp.id} label={`Take ${insp.kind} photos`} />
        {insp.photos.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {insp.photos.map((p) => (
              <div key={p.id} className="group relative">
                <a href={`/api/photos/${p.id}`} target="_blank"><img src={`/api/photos/${p.id}`} alt={`${insp.kind} photo`} className="aspect-square w-full rounded object-cover" loading="lazy" /></a>
                {p.markId && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] uppercase text-white">Damage</span>}
                {(owner || p.uploadedBy === me.name) && (
                  <form action={deletePhoto} className="absolute right-1 top-1 sm:opacity-0 sm:group-hover:opacity-100"><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Delete this photo?" className="rounded bg-white/90 p-1 text-rose-600"><Icon name="trash" className="h-4 w-4" /></ConfirmButton></form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card p-4">
        <h2 className="h-card">Customer signature</h2>
        <p className="mb-3 text-sm text-muted">{insp.kind === "after" ? "The customer confirms the work is done and the car is in the condition shown." : "The customer agrees the damage shown was already there before the work started."}</p>
        {insp.signature ? (
          <div>
            <img src={insp.signature} alt="Customer signature" className="h-28 w-full rounded-md border border-slate-200 bg-white object-contain" />
            <div className="mt-2 flex items-center justify-between text-sm">
              <span>{insp.signedName ?? "Customer"} <span className="text-muted">· {insp.signedAt ? fmtDate(insp.signedAt, "MMM d, yyyy h:mm a") : ""}</span></span>
              <form action={clearSignature}><input type="hidden" name="id" value={insp.id} /><ConfirmButton message="Clear the signature so the customer can sign again?" className="btn-text">Sign again</ConfirmButton></form>
            </div>
          </div>
        ) : (
          <SignaturePad inspectionId={insp.id} defaultName={job.customer.name} />
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 pb-4">
        <form action={setInspectionDone} className="flex-1">
          <input type="hidden" name="id" value={insp.id} />
          <input type="hidden" name="done" value={done ? "0" : "1"} />
          <button className={done ? "btn-ghost w-full" : "btn-primary w-full py-3"}>{done ? "Reopen inspection" : "Complete inspection"}</button>
        </form>
        {canDelete && (
          <form action={deleteInspection}>
            <input type="hidden" name="id" value={insp.id} />
            <ConfirmButton message="Delete this inspection and its photos?" className="btn-danger py-3"><Icon name="trash" className="h-4 w-4" /> Delete</ConfirmButton>
          </form>
        )}
      </div>
      <p className="-mt-2 pb-6 text-center text-xs text-muted">
        Started by {insp.createdBy ?? "Team"} {fmtDate(insp.createdAt, "MMM d h:mm a")}{done && insp.completedAt ? ` · Completed by ${insp.completedBy ?? "Team"} ${fmtDate(insp.completedAt, "MMM d h:mm a")}` : ""}
      </p>
    </div>
  );
}

/** One line per inspection for the job pages, with a few photo thumbnails. */
export function InspectionSummary({ insp, href }: { insp: { id: string; kind: string; completedAt: Date | null; signedAt: Date | null; _count: { marks: number; photos: number }; photos: { id: string }[]; vehicle: { year: string | null; make: string; model: string; color: string | null } | null }; href: string }) {
  return (
    <a href={href} className="block rounded-lg border border-slate-200 bg-white p-3 hover:bg-slate-50">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold">{inspectionTitle(insp.kind)}</div>
          <div className="truncate text-xs text-muted">
            {insp.vehicle ? `${vehicleLabel(insp.vehicle)} · ` : ""}{insp._count.photos} photo{insp._count.photos === 1 ? "" : "s"} · {insp._count.marks} damage mark{insp._count.marks === 1 ? "" : "s"}{insp.signedAt ? " · Signed" : ""}
          </div>
        </div>
        <span className={`chip ${insp.completedAt ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{insp.completedAt ? "Completed" : "In progress"}</span>
      </div>
      {insp.photos.length > 0 && (
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {insp.photos.map((p) => <img key={p.id} src={`/api/photos/${p.id}`} alt="" className="aspect-square w-full rounded object-cover" loading="lazy" />)}
        </div>
      )}
    </a>
  );
}

export const inspectionSummarySelect = {
  orderBy: { createdAt: "asc" as const },
  select: {
    id: true, kind: true, completedAt: true, signedAt: true,
    vehicle: { select: { year: true, make: true, model: true, color: true } },
    _count: { select: { marks: true, photos: true } },
    photos: { select: { id: true }, take: 5, orderBy: { createdAt: "asc" as const } },
  },
};
