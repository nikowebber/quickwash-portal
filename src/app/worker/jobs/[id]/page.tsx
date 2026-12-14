import { getSettings } from "@/lib/settings";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { jobTotals, vehicleLabel } from "@/lib/jobs";
import { jobSplit } from "@/lib/payouts";
import { fill, templates } from "@/lib/messages";
import { mapsHref, smsHref, telHref } from "@/lib/links";
import { OmwButton } from "../../OmwButton";
import { textsLive } from "@/lib/sms";
import { PhotoUploader } from "@/components/PhotoUploader";
import { InspectionSummary, inspectionSummarySelect } from "@/components/InspectionView";
import { startInspection } from "@/lib/inspections";
import { addNote, setChecklistItem, workerStatus } from "../../actions";
import { JobChecklist } from "@/components/JobChecklist";
import { checkItems, checklistInclude } from "@/lib/checklistView";
import { checklistBlockMessage } from "@/lib/checklist";

export const dynamic = "force-dynamic";

export default async function WorkerJob({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  const s = await requireUser();
  const job = await db.job.findUnique({
    where: { id },
    include: {
      customer: true,
      lineItems: { include: { vehicle: true, service: true }, orderBy: { sort: "asc" } },
      payments: true,
      adjustments: true,
      assignments: { include: { user: true } },
      checklist: checklistInclude,
      notes: { include: { author: true }, orderBy: { createdAt: "desc" } },
      photos: { select: { id: true, kind: true, inspectionId: true }, orderBy: { createdAt: "asc" } },
      inspections: inspectionSummarySelect,
    },
  });
  if (!job || (s.role !== "OWNER" && !job.assignments.some((a) => a.userId === s.uid))) notFound();
  const settings = await getSettings();
  const t = jobTotals(job);
  const split = jobSplit(job);
  const myShare = split.shares.find((x) => x.userId === s.uid);
  const c = job.customer;
  const done = job.checklist.filter((i) => i.done).length;
  const left = job.checklist.length - done;
  const blocked = job.checklistRequired && left > 0;
  const me = s.name.split(" ")[0] || "You";
  const omwText = fill(templates(settings).onMyWay, { businessName: settings.businessName, customerName: c.name, scheduledAt: job.scheduledAt });
  const loose = job.photos.filter((p) => !p.inspectionId); // photos added outside an inspection
  const other = loose.filter((p) => p.kind !== "before" && p.kind !== "after");
  const vehicles = [...new Map(job.lineItems.filter((l) => l.vehicle).map((l) => [l.vehicle!.id, l.vehicle!])).values()];

  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 pb-36 pt-4">
      <Link href="/worker" className="text-sm text-muted">← My jobs</Link>
      {err && blocked && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{checklistBlockMessage(left)}</p>}
      <div>
        <div className="text-sm text-muted">{fmtDate(job.scheduledAt, "EEEE, MMM d")} · {fmtTime(job.scheduledAt)}</div>
        <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
        {vehicles.map((v) => <div key={v.id} className="text-[#4d4d4d]">{vehicleLabel(v)}{v.size === "LARGE" ? " · Large SUV" : ""}</div>)}
      </div>

      {job.address && (
        <a href={mapsHref(job.address)} target="_blank" className="block rounded-lg border border-[#eaeaea] bg-white p-4">
          <div className="text-xs font-medium text-muted">Address</div>
          <div className="mt-1">{job.address}</div>
          <div className="mt-1 text-sm font-medium text-ink underline underline-offset-4">Open in Maps →</div>
        </a>
      )}

      <div className="grid grid-cols-3 gap-2">
        <a href={telHref(c.phone)} className="rounded-lg border border-[#eaeaea] bg-white py-3 text-center text-sm">Call</a>
        <a href={smsHref(c.phone)} className="rounded-lg border border-[#eaeaea] bg-white py-3 text-center text-sm">Text</a>
        <OmwButton jobId={job.id} href={smsHref(c.phone, omwText)} live={textsLive() && Boolean(c.phone) && c.smsConsent} />
      </div>
      {job.onMyWayAt && <p className="-mt-2 text-xs text-[#8f8f8f]">On-my-way sent {fmtTime(job.onMyWayAt)}</p>}

      <section className="rounded-lg border border-[#eaeaea] bg-white p-4">
        <div className="text-xs font-medium text-muted">Services</div>
        <ul className="mt-2 space-y-2">
          {job.lineItems.map((li) => (
            <li key={li.id}>
              <div className="font-semibold">{li.name}{li.qty > 1 ? ` ×${li.qty}` : ""}</div>
              {li.service?.description && <p className="text-sm text-muted">{li.service.description}</p>}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-between border-t border-[#eaeaea] pt-2 text-sm">
          <span className="text-muted">Balance due</span>
          <span className={t.due ? "font-semibold text-ink" : "text-emerald-700"}>{t.due ? money(t.due) : "Paid"}</span>
        </div>
        {myShare && (
          <Link href="/worker/earnings" className="mt-2 flex justify-between border-t border-[#eaeaea] pt-2 text-sm">
            <span className="text-muted">Your pay ({myShare.rate}%{myShare.tip ? " + tip" : ""}){split.paidOff ? "" : " · once paid"}</span>
            <span className="font-semibold text-ink">{money(myShare.total)}</span>
          </Link>
        )}
      </section>

      {(job.customerNotes || job.internalNotes) && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
          {job.customerNotes && <p><span className="font-semibold text-amber-800">Customer: </span>{job.customerNotes}</p>}
          {job.internalNotes && <p className="mt-1"><span className="font-semibold text-amber-800">Office: </span>{job.internalNotes}</p>}
        </section>
      )}

      <section className="rounded-lg border border-[#eaeaea] bg-white p-4">
        <div className="text-xs font-medium text-muted">Inspections</div>
        {(["before", "after"] as const).map((k) => {
          const list = job.inspections.filter((i) => i.kind === k);
          const ps = loose.filter((p) => p.kind === k);
          const next = k === "before" ? !list.length : job.status === "IN_PROGRESS" && !list.length;
          return (
            <div key={k} className="mt-3">
              <div className="mb-2 text-sm font-semibold">{k === "before" ? "Before" : "After"}</div>
              <div className="space-y-2">
                {list.map((i) => <InspectionSummary key={i.id} insp={i} href={`/worker/jobs/${job.id}/inspections/${i.id}`} />)}
                {ps.length > 0 && <PhotoGrid photos={ps} />}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <form action={startInspection}>
                  <input type="hidden" name="jobId" value={job.id} />
                  <input type="hidden" name="kind" value={k} />
                  <button className={`w-full rounded-lg py-3 text-sm font-medium ${next ? "bg-ink text-white" : "border border-[#eaeaea] bg-white"}`}>+ Inspection</button>
                </form>
                <PhotoUploader jobId={job.id} kind={k} inspectionId={list.at(-1)?.id} className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#eaeaea] bg-white py-3 text-sm font-medium" />
              </div>
            </div>
          );
        })}
        {other.length > 0 && (
          <div className="mt-3">
            <div className="mb-2 text-sm font-semibold">Other photos</div>
            <PhotoGrid photos={other} />
          </div>
        )}
      </section>

      {job.checklist.length > 0 && (
        <section id="checklist" className="overflow-hidden rounded-lg border border-[#d4d4d8] bg-white">
          <div className="flex items-center gap-2 border-b border-[#d4d4d8] bg-[#f4f4f5] px-4 py-2.5">
            <h2 className="flex-1 text-[15px] font-semibold text-[#09090b]">Equipment checklist</h2>
            {job.checklistRequired
              ? <span className="rounded bg-ink px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">Required</span>
              : <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#52525b] ring-1 ring-[#d4d4d8]">Optional</span>}
            <span className="text-sm font-semibold tabular-nums text-[#09090b]">{done}/{job.checklist.length}</span>
          </div>
          <div className="h-1.5 bg-[#e4e4e7]"><div className="h-1.5 bg-ink" style={{ width: `${Math.round((done / job.checklist.length) * 100)}%` }} /></div>
          <div className="px-4 pb-2">
            <JobChecklist items={checkItems(job.checklist)} toggle={setChecklistItem} big meName={me} />
          </div>
        </section>
      )}

      <section className="rounded-lg border border-[#eaeaea] bg-white p-4">
        <div className="text-xs font-medium text-muted">Notes</div>
        <form action={addNote} className="mt-2 flex gap-2">
          <input type="hidden" name="jobId" value={job.id} />
          <input name="body" placeholder="Damage, upsell, anything the office should know" className="flex-1 rounded-md border border-[#eaeaea] bg-white px-3 py-2 text-base outline-none focus:border-[#a1a1a1] sm:text-sm" />
          <button className="rounded-md bg-ink px-3 text-sm font-medium text-white">Add</button>
        </form>
        <ul className="mt-3 space-y-2 text-sm">
          {job.notes.map((n) => <li key={n.id} className="text-[#4d4d4d]"><span className="text-xs text-[#8f8f8f]">{n.author?.name ?? "Team"} · {fmtTime(n.createdAt)} </span><br />{n.body}</li>)}
        </ul>
      </section>

      {job.status !== "COMPLETED" && job.status !== "CANCELED" && (
        <form action={workerStatus} className="fixed inset-x-0 bottom-0 pb-safe border-t border-[#eaeaea] bg-white/95 p-4 backdrop-blur">
          <input type="hidden" name="id" value={job.id} />
          <input type="hidden" name="step" value={job.status === "IN_PROGRESS" ? "complete" : "start"} />
          {job.status === "IN_PROGRESS" && blocked ? (
            <div className="mx-auto max-w-xl">
              <a href="#checklist" className="block w-full rounded-lg bg-[#e4e4e7] py-3.5 text-center text-base font-semibold text-[#52525b]">Complete job</a>
              <p className="mt-2 text-center text-sm text-[#52525b]">Check off the {left === 1 ? "last checklist item" : `${left} checklist items left`} to complete this job.</p>
            </div>
          ) : (
            <button className="mx-auto block w-full max-w-xl rounded-lg bg-ink py-3.5 text-base font-semibold text-white">
              {job.status === "IN_PROGRESS" ? "Complete job" : "Start job"}
            </button>
          )}
        </form>
      )}
    </div>
  );
}

function PhotoGrid({ photos }: { photos: { id: string; kind: string }[] }) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {photos.map((p) => (
        <a key={p.id} href={`/api/photos/${p.id}`} target="_blank">
          <img src={`/api/photos/${p.id}`} alt={`${p.kind} photo`} className="aspect-square w-full rounded object-cover" loading="lazy" />
        </a>
      ))}
    </div>
  );
}
