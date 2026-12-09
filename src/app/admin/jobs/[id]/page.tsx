import { AddressInput } from "@/components/AddressInput";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDate, fmtTime, money, toLocal } from "@/lib/format";
import { adjustmentAmount, adjustmentLabel, jobTotals, vehicleLabel } from "@/lib/jobs";
import { AdjustmentForm } from "@/components/AdjustmentForm";
import { mapsHref, smsHref, telHref } from "@/lib/links";
import { fill, templates } from "@/lib/messages";
import { deletePhoto } from "@/lib/photos";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DetailHeader } from "@/components/DetailHeader";
import { EditCard, Field, InfoRow, Toggle } from "@/components/EditCard";
import { Icon } from "@/components/Icon";
import { PhotoUploader } from "@/components/PhotoUploader";
import { InspectionSummary, inspectionSummarySelect } from "@/components/InspectionView";
import { startInspection } from "@/lib/inspections";
import { StatusStepper } from "@/components/StatusStepper";
import { TagBadges } from "@/components/Tags";
import { jobTitle } from "@/components/JobCard";
import { PaymentsTab } from "./PaymentsTab";
import { PayoutsCard } from "./PayoutsCard";
import { TextAction } from "@/components/TextAction";
import { textsLive } from "@/lib/sms";
import { appointmentPath, appointmentToken } from "@/lib/appointment";
import type { TemplateKey } from "@/lib/messages";
import { autoOn, REMINDERS } from "@/lib/reminders";
import { ReminderRow } from "@/components/ReminderRow";
import {
  addAdjustment, addLineItem, deleteJob, removeAdjustment, saveLineItems, setJobStatus,
  saveJobChecklist, setJobTags, updateJobNotes, updateJobSchedule,
} from "../../actions";
import { setChecklistItem } from "@/app/worker/actions";
import { ChecklistEditor } from "@/components/ChecklistEditor";
import { JobChecklist } from "@/components/JobChecklist";
import { checkItems, checklistInclude } from "@/lib/checklistView";
import { checklistBlockMessage, parseChecklist } from "@/lib/checklist";

export const dynamic = "force-dynamic";

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; add?: string; pf?: string; sqerr?: string; sqok?: string; adjerr?: string; ckerr?: string }> }) {
  const { id } = await params;
  const me = await getSession();
  const sp = await searchParams;
  const tab = sp.tab ?? "overview";
  const job = await db.job.findUnique({
    where: { id },
    include: {
      customer: { include: { vehicles: true } },
      lineItems: { include: { vehicle: true, service: { select: { description: true } } }, orderBy: { sort: "asc" } },
      payments: { orderBy: { paidAt: "asc" } },
      assignments: { include: { user: true } },
      checklist: checklistInclude,
      notes: { include: { author: true }, orderBy: { createdAt: "desc" } },
      photos: { select: { id: true, kind: true, uploadedBy: true, createdAt: true }, orderBy: { createdAt: "asc" } },
      adjustments: true,
      tags: true,
      inspections: inspectionSummarySelect,
    },
  });
  if (!job) notFound();
  const [services, workers, settings, allTags, presets, taxRates, h] = await Promise.all([
    db.service.findMany({ where: { active: true }, orderBy: [{ category: { sort: "asc" } }, { sort: "asc" }] }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    getSettings(),
    db.tag.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    db.feeDiscount.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    db.taxRate.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    headers(),
  ]);
  const t = jobTotals(job);
  const c = job.customer;
  const local = job.scheduledAt ? toLocal(job.scheduledAt) : null;
  const end = job.scheduledAt ? new Date(job.scheduledAt.getTime() + job.durationMins * 60000) : null;
  const doneCount = job.checklist.filter((i) => i.done).length;
  const checkLeft = job.checklist.length - doneCount;
  const origin = `https://${h.get("host")}`;
  const apptPath = job.scheduledAt || job.confirmToken ? appointmentPath(await appointmentToken(job)) : null;
  const ctx = { businessName: settings.businessName, customerName: c.name, scheduledAt: job.scheduledAt, total: money(t.due || t.total), link: `${origin}/i/${job.id}`, review: settings.reviewUrl, confirm: apptPath ? `${origin}${apptPath}` : "" };
  const tpl = templates(settings);
  const live = textsLive() && Boolean(c.phone) && c.smsConsent;
  const sentTexts = await db.textMessage.findMany({ where: { jobId: job.id, direction: "out" }, orderBy: { createdAt: "desc" }, take: 20 });
  const lastSent = (kind: string) => sentTexts.find((m) => m.kind === kind && m.status !== "failed");
  const base = `/admin/jobs/${job.id}`;
  const sections = [
    { key: "overview", label: "Overview", href: base },
    { key: "payments", label: "Payments", href: `${base}?tab=payments`, count: job.payments.length },
    { key: "inspections", label: "Inspections", href: `${base}?tab=inspections`, count: job.inspections.length },
    { key: "photos", label: "Photos", href: `${base}?tab=photos`, count: job.photos.length },
    { key: "notes", label: "Notes", href: `${base}?tab=notes`, count: job.notes.length + (job.customerNotes || job.internalNotes ? 1 : 0) },
  ];
  const groups = [...new Map(job.lineItems.map((l) => [l.vehicleId ?? "none", l.vehicle])).entries()];
  // Urable's job Reminders: each one's Automatic Deployment follows Preferences unless switched for this job.
  const canSend = (key: TemplateKey) => key === "msgScheduled" || key === "reminder" ? Boolean(job.scheduledAt) : job.status === "COMPLETED";

  const menu = (
    <details className="relative">
      <summary className="list-none rounded-full p-2 hover:bg-slate-100" aria-label="More"><svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" /></svg></summary>
      <div className="absolute right-0 top-11 z-50 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white text-ink shadow-xl">
        <Link href={`/i/${job.id}`} target="_blank" className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 hover:bg-slate-50"><Icon name="doc" className="h-5 w-5 text-slate-500" /> View {job.status === "QUOTE" ? "quote" : "invoice"}</Link>
        {apptPath && <Link href={apptPath} target="_blank" className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 hover:bg-slate-50"><Icon name="calendar" className="h-5 w-5 text-slate-500" /> View appointment page</Link>}
        {c.phone && <TextAction live={live} href={smsHref(c.phone, fill(tpl.invoice, ctx))} jobId={job.id} tkey="invoice" body={fill(tpl.invoice, ctx)} to={c.name} className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 hover:bg-slate-50"><Icon name="send" className="h-5 w-5 text-slate-500" /> Text {job.status === "QUOTE" ? "quote" : "invoice"} link</TextAction>}
        {job.status !== "CANCELED" ? (
          <form action={setJobStatus}><input type="hidden" name="id" value={job.id} /><input type="hidden" name="status" value="CANCELED" />
            <ConfirmButton message="Cancel this job?" className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50"><Icon name="close" className="h-5 w-5 text-slate-500" /> Cancel job</ConfirmButton></form>
        ) : (
          <form action={setJobStatus}><input type="hidden" name="id" value={job.id} /><input type="hidden" name="status" value={job.scheduledAt ? "SCHEDULED" : "QUOTE"} />
            <button className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50"><Icon name="back" className="h-5 w-5 text-slate-500" /> Restore job</button></form>
        )}
        <form action={deleteJob}><input type="hidden" name="id" value={job.id} />
          <ConfirmButton message="Delete this job permanently? This can't be undone." className="flex w-full items-center gap-3 px-4 py-3 text-left text-rose-600 hover:bg-rose-50"><Icon name="trash" className="h-5 w-5" /> Delete job</ConfirmButton></form>
      </div>
    </details>
  );

  return (
    <div>
      <DetailHeader
        title={jobTitle(job)}
        back={job.status === "QUOTE" ? "/admin/jobs?status=QUOTE" : "/admin/jobs"}
        sections={sections}
        current={tab}
        actions={<>{c.phone && <a href={smsHref(c.phone)} className="rounded-full p-2 hover:bg-slate-100" aria-label="Text customer"><Icon name="chat" className="h-6 w-6" /></a>}{menu}</>}
      />

      {tab === "overview" && (
        <div className="mx-auto max-w-5xl space-y-3">
          <StatusStepper status={job.status} id={job.id} action={setJobStatus} />
          <p className="text-center text-[15px] text-muted">
            {job.status === "COMPLETED" && job.completedAt ? <>Completed: <b className="text-ink">{fmtDate(job.completedAt, "M/d/yy")}, {fmtTime(job.completedAt)}</b></>
              : job.scheduledAt ? <>Scheduled: <b className="text-ink">{fmtDate(job.scheduledAt, "EEE M/d/yy")}, {fmtTime(job.scheduledAt)}</b></> : "Not scheduled yet"}
            {settings.confirmOn && job.status === "SCHEDULED" && job.scheduledAt && (job.confirmedAt
              ? <span className="chip ml-2 bg-emerald-100 text-emerald-800"><Icon name="check" className="h-3.5 w-3.5" /> Customer confirmed {fmtDate(job.confirmedAt, "M/d")}, {fmtTime(job.confirmedAt)}</span>
              : <span className="chip ml-2 bg-slate-100 text-slate-600">{job.confirmViewedAt ? "Opened, not confirmed yet" : "Not confirmed yet"}</span>)}
            {job.source === "online" && <span className="chip ml-2 bg-gold/30 text-navy">Booked online</span>}
            {job.source === "urable" && <span className="chip ml-2 bg-slate-100 text-slate-600">From Urable</span>}
          </p>

          <div className="grid items-start gap-3 lg:grid-cols-[3fr_2fr]">
            <div className="space-y-3">
              {/* Customer */}
              <section className="card">
                <div className="card-head flex items-center gap-2 px-4 py-2.5">
                  <h2 className="h-card flex-1">Customer</h2>
                  {c.phone && <TextAction live={live} href={smsHref(c.phone, fill(tpl.onMyWay, ctx))} jobId={job.id} tkey="onMyWay" body={fill(tpl.onMyWay, ctx)} to={c.name} className="btn-text"><Icon name="send" className="h-5 w-5" /> On my way</TextAction>}
                </div>
                <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
                  <Icon name="user" className="h-6 w-6 text-slate-500" />
                  <Link href={`/admin/customers/${c.id}`} className="min-w-0 flex-1 pl-2">
                    <div className="text-[15px] font-semibold text-ink">{c.name}</div>
                    <div className="text-sm text-muted">{c.phone}</div>
                  </Link>
                  {c.phone && <a href={telHref(c.phone)} className="rounded-full p-2 text-brand hover:bg-brand/10" aria-label="Call"><Icon name="phone" /></a>}
                  {c.phone && <a href={smsHref(c.phone)} className="rounded-full p-2 text-brand hover:bg-brand/10" aria-label="Text"><Icon name="chat" /></a>}
                  <Link href={`/admin/customers/${c.id}`} aria-label="Open customer"><Icon name="chevron" className="h-5 w-5 text-slate-400" /></Link>
                </div>
                {job.address && (
                  <div className="flex items-center gap-2 px-4 py-2.5">
                    <Icon name="pin" className="h-6 w-6 text-slate-500" />
                    <div className="min-w-0 flex-1 pl-2"><div className="kv-label">{job.mobile ? "Service address" : "In shop"}</div><div className="kv-value">{job.address}</div></div>
                    <a href={mapsHref(job.address)} target="_blank" className="rounded-full p-2 text-brand hover:bg-brand/10" aria-label="Directions"><Icon name="pin" /></a>
                  </div>
                )}
              </section>

              {/* Line items */}
              <EditCard
                title="Line Items"
                action={saveLineItems}
                bodyClass="pb-2"
                view={
                  <>
                    {groups.map(([vid, v]) => (
                      <div key={vid}>
                        <div className="flex items-center gap-2 border-y border-[var(--line-strong)] bg-[#f4f4f5] px-4 py-2.5 text-[15px] font-semibold text-[#09090b]">
                          <Icon name="caret" className="h-4 w-4 text-brand" /> {v ? vehicleLabel(v) : "Other items"}
                          {v?.size === "LARGE" && <span className="chip bg-gold text-ink">Large SUV</span>}
                        </div>
                        <div className="col-head grid grid-cols-[1fr_36px_80px_80px] gap-2 border-b border-slate-100 px-4 py-2"><span>Line Item</span><span className="text-center">Qty</span><span className="text-right">Unit Price</span><span className="text-right">Total</span></div>
                        {job.lineItems.filter((l) => (l.vehicleId ?? "none") === vid).map((li) => (
                          <div key={li.id} className="border-b border-slate-100 px-4 py-2.5">
                            <div className="grid grid-cols-[1fr_36px_80px_80px] items-start gap-2 text-[15px]">
                              <span className={`font-semibold leading-snug ${li.unitPrice ? "text-[#09090b]" : "text-muted"}`}>{li.name}</span><span className="text-center text-[#52525b]">{li.qty}</span><span className="text-right tabular-nums text-[#52525b]">{money(li.unitPrice)}</span><span className="text-right font-semibold tabular-nums text-[#09090b]">{money(li.qty * li.unitPrice)}</span>
                            </div>
                            {li.service?.description && (
                              <details className="mt-1 text-sm text-slate-600">
                                <summary className="cursor-pointer list-none text-brand">Show description</summary>
                                <p className="mt-1 whitespace-pre-line">{li.service.description}</p>
                              </details>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                    {!job.lineItems.length && <p className="px-4 py-4 text-sm text-muted">No line items yet.</p>}
                    <details className="border-b border-slate-100">
                      <summary className="flex cursor-pointer list-none items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-brand hover:bg-slate-50"><Icon name="plus" className="h-4 w-4" /> Add line item</summary>
                      <form action={addLineItem} className="grid gap-3 bg-slate-50 px-4 py-4 sm:grid-cols-2">
                        <input type="hidden" name="jobId" value={job.id} />
                        <Field label="Product/Service" className="sm:col-span-2">
                          <select name="serviceId"><option value="">Custom item…</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name} ({money(s.priceStandard)}{s.priceLarge != null ? ` / ${money(s.priceLarge)}` : ""})</option>)}</select>
                        </Field>
                        <Field label="Vehicle" className="sm:col-span-2">
                          <select name="vehicleId"><option value="">No vehicle</option>{c.vehicles.map((v) => <option key={v.id} value={v.id}>{vehicleLabel(v)}{v.size === "LARGE" ? " (Large SUV)" : ""}</option>)}</select>
                        </Field>
                        <Field label="Custom item name"><input name="name" /></Field>
                        <Field label="Custom price ($)"><input name="price" inputMode="decimal" /></Field>
                        <button className="btn-primary sm:col-span-2">Add</button>
                      </form>
                    </details>
                    <div className="flex gap-4 px-4 pt-3">
                      <div className="flex gap-3 self-start pt-1">
                        <Link href={`/i/${job.id}`} target="_blank" className="text-brand" aria-label="View PDF"><Icon name="download" className="h-6 w-6" /></Link>
                        {c.phone && <TextAction live={live} href={smsHref(c.phone, fill(tpl.invoice, ctx))} jobId={job.id} tkey="invoice" body={fill(tpl.invoice, ctx)} to={c.name} className="text-brand"><Icon name="send" className="h-6 w-6" /></TextAction>}
                      </div>
                      <div className="ml-auto w-full max-w-[260px] space-y-1.5 text-[15px]">
                        <Row label="Subtotal" value={money(t.subtotal)} />
                        {job.adjustments.map((a) => (
                          <div key={a.id} className="flex items-center justify-between gap-2">
                            <form action={removeAdjustment}><input type="hidden" name="id" value={a.id} /><button className="text-rose-500" aria-label={`Remove ${a.name}`}><Icon name="close" className="h-4 w-4" /></button></form>
                            <span className="flex-1 text-right text-slate-600">{adjustmentLabel(a)}</span>
                            <span className={adjustmentAmount(a, t.subtotal) < 0 ? "text-rose-600" : ""}>{adjustmentAmount(a, t.subtotal) < 0 ? "−" : "+"}{money(Math.abs(adjustmentAmount(a, t.subtotal)))}</span>
                          </div>
                        ))}
                        {job.discount > 0 && <Row label="Discount" value={`−${money(job.discount)}`} />}
                        {sp.adjerr && <p className="rounded bg-rose-50 px-2 py-1 text-sm text-rose-700">{sp.adjerr}</p>}
                        <details key={`adj-${job.adjustments.length}-${sp.adjerr ?? ""}`} className="text-right" open={Boolean(sp.adjerr)}>
                          <summary className="btn-text cursor-pointer list-none justify-end"><Icon name="plus" className="h-4 w-4" /> Apply adjustment</summary>
                          <AdjustmentForm action={addAdjustment} jobId={job.id} presets={presets} meId={me?.uid} people={[...workers].sort((x, y) => (x.role === "OWNER" ? -1 : y.role === "OWNER" ? 1 : x.name.localeCompare(y.name))).map((w) => ({ id: w.id, name: w.name }))} />
                        </details>
                        {(t.tax > 0 || job.taxRate > 0) && <Row label={`Tax (${job.taxRate / 100}%)${c.taxExempt ? " exempt" : ""}`} value={money(t.tax)} />}
                        <Row label="Total" value={money(t.total)} bold green />
                        <Link href={`${base}?tab=payments`} className="flex justify-between font-bold"><span className="flex items-center gap-1"><Icon name="chevron" className="h-4 w-4 text-brand" /> Amount paid</span><span className="text-ok">{money(t.paid)}</span></Link>
                        <Row label="Amount due" value={money(t.due)} bold green={!t.due} />
                        {t.tips > 0 && <Row label="Tip" value={money(t.tips)} bold green />}
                      </div>
                    </div>
                  </>
                }
                form={
                  <>
                    <input type="hidden" name="jobId" value={job.id} />
                    {job.lineItems.map((li) => (
                      <div key={li.id} className="space-y-3 rounded border border-slate-200 p-3">
                        <input type="hidden" name="li" value={li.id} />
                        <Field label="Name"><input name={`name_${li.id}`} defaultValue={li.name} /></Field>
                        <div className="grid grid-cols-[80px_1fr] gap-2">
                          <Field label="Qty"><input name={`qty_${li.id}`} type="number" min={1} defaultValue={li.qty} /></Field>
                          <Field label="Unit price ($)"><input name={`price_${li.id}`} inputMode="decimal" defaultValue={(li.unitPrice / 100).toFixed(2)} /></Field>
                        </div>
                        <Field label="Vehicle"><select name={`vehicle_${li.id}`} defaultValue={li.vehicleId ?? ""}><option value="">No vehicle</option>{c.vehicles.map((v) => <option key={v.id} value={v.id}>{vehicleLabel(v)}</option>)}</select></Field>
                        <label className="flex items-center gap-2 text-sm text-rose-600"><input type="checkbox" name={`remove_${li.id}`} /> Remove this item</label>
                      </div>
                    ))}
                    <Field label="Tax rate">
                      <select name="taxRate" defaultValue={String(job.taxRate)}>
                        <option value="0">No tax</option>
                        {taxRates.map((r) => <option key={r.id} value={r.rate}>{r.name} ({r.rate / 100}%)</option>)}
                        {job.taxRate > 0 && !taxRates.some((r) => r.rate === job.taxRate) && <option value={job.taxRate}>{job.taxRate / 100}%</option>}
                      </select>
                    </Field>
                    {job.discount > 0 && <Field label="Old-style discount ($)"><input name="discount" inputMode="decimal" defaultValue={(job.discount / 100).toFixed(2)} /></Field>}
                  </>
                }
              />
              {/* Equipment checklist (Urable: Checklist with a Required switch) */}
              <div id="checklist" className="scroll-mt-20">
                {sp.ckerr && checkLeft > 0 && job.checklistRequired && <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{checklistBlockMessage(checkLeft)}</p>}
                <EditCard
                  key={job.checklist.map((i) => i.id + i.label + i.indent).join("|")}
                  title="Equipment checklist"
                  action={saveJobChecklist}
                  bodyClass="px-4 pb-2"
                  right={job.checklist.length > 0 && <>
                    <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${job.checklistRequired ? "bg-ink text-white" : "bg-white text-[#52525b] ring-1 ring-[#d4d4d8]"}`}>{job.checklistRequired ? "Required" : "Optional"}</span>
                    <span className="text-sm font-semibold tabular-nums text-[#09090b]">{doneCount}/{job.checklist.length}</span>
                  </>}
                  view={job.checklist.length
                    ? <JobChecklist items={checkItems(job.checklist)} toggle={setChecklistItem} meName={me?.name?.split(" ")[0] ?? "You"} />
                    : <p className="py-2.5 text-[15px] text-muted">No checklist on this job. Tap Edit to add items or load the default list.</p>}
                  form={
                    <>
                      <input type="hidden" name="jobId" value={job.id} />
                      <Toggle name="checklistRequired" label="Required" hint="Crew can't complete the job until every item is checked." defaultChecked={job.checklistRequired} />
                      <ChecklistEditor name="checklist" initial={job.checklist.map((i) => ({ id: i.id, label: i.label, indent: i.indent }))} defaults={parseChecklist(settings.defaultChecklist)} />
                    </>
                  }
                />
              </div>
            </div>

            <div className="space-y-3">
              {/* Schedule */}
              <EditCard
                title="Schedule"
                hint="(Optional)"
                action={updateJobSchedule}
                view={
                  <>
                    <div className="mb-1 rounded-full bg-slate-50 px-3 py-1.5 text-center text-sm text-muted">{job.allDay ? "All day" : `Estimated duration (${dur(job.durationMins)})`}</div>
                    <div className="flex items-baseline gap-3 border-b border-slate-100 py-2.5"><span className="kv-label w-14">Start</span><span className="kv-value">{job.scheduledAt ? `${fmtDate(job.scheduledAt, "M/d/yy")}, ${job.allDay ? "All day" : fmtTime(job.scheduledAt)}` : <span className="text-muted">Not scheduled</span>}</span></div>
                    <div className="flex items-baseline gap-3 border-b border-slate-100 py-2.5"><span className="kv-label w-14">End</span><span className="kv-value">{end && !job.allDay ? `${fmtDate(end, "M/d/yy")}, ${fmtTime(end)}` : <span className="text-muted">—</span>}</span></div>
                    {job.address && <div className="flex items-baseline gap-3 border-b border-slate-100 py-2.5"><span className="kv-label w-14">Where</span><span className="kv-value">{job.address}</span></div>}
                    <div className="band -mx-4 mt-2 px-4 py-1.5">Assigned</div>
                    {job.assignments.length ? job.assignments.map((a) => (
                      <div key={a.userId} className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-0">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: a.user.color }}>{a.user.name.slice(0, 1)}</span>{a.user.name}
                      </div>
                    )) : <p className="py-2.5 text-[15px] text-muted">Nobody yet</p>}
                  </>
                }
                form={
                  <>
                    <input type="hidden" name="id" value={job.id} />
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Start date"><input type="date" name="date" defaultValue={local ? format(local, "yyyy-MM-dd") : ""} /></Field>
                      <Field label="Start time"><input type="time" name="time" step={900} defaultValue={local ? format(local, "HH:mm") : ""} /></Field>
                    </div>
                    <Field label="Estimated duration (minutes)"><input name="durationMins" type="number" step={15} defaultValue={job.durationMins} /></Field>
                    <Toggle name="allDay" label="All day" defaultChecked={job.allDay} />
                    <Toggle name="mobile" label="Mobile (we go to them)" defaultChecked={job.mobile} />
                    <AddressInput label="Address" name="address" defaultValue={job.address ?? ""} />
                    {job.status === "COMPLETED" && (
                      <Field label="Completed on"><input type="datetime-local" name="completedAt" defaultValue={job.completedAt ? format(toLocal(job.completedAt), "yyyy-MM-dd'T'HH:mm") : ""} /></Field>
                    )}
                    <div>
                      <div className="label">Assigned</div>
                      {workers.map((w) => (
                        <label key={w.id} className="flex items-center gap-3 border-b border-slate-100 py-2 text-[15px] last:border-0">
                          <input type="checkbox" name="assignee" value={w.id} defaultChecked={job.assignments.some((a) => a.userId === w.id)} className="h-5 w-5 accent-[var(--color-brand)]" />
                          <span className="h-3 w-3 rounded-full" style={{ background: w.color }} /> {w.name}
                        </label>
                      ))}
                    </div>
                  </>
                }
              />

              <PayoutsCard job={job} />

              {/* Tags */}
              <EditCard
                title="Tags"
                action={setJobTags}
                view={job.tags.length ? <TagBadges tags={job.tags} /> : <p className="text-[15px] text-muted">None</p>}
                form={
                  <>
                    <input type="hidden" name="id" value={job.id} />
                    <div className="flex flex-wrap gap-2">
                      {allTags.map((tg) => (
                        <label key={tg.id} className="flex cursor-pointer items-center gap-2 rounded border border-slate-200 px-3 py-1.5 text-sm has-[:checked]:border-transparent has-[:checked]:text-white" style={{ ["--c" as string]: tg.color }}>
                          <input type="checkbox" name="tag" value={tg.id} defaultChecked={job.tags.some((x) => x.id === tg.id)} className="peer sr-only" />
                          <span className="h-2.5 w-2.5 rounded-full peer-checked:bg-white" style={{ background: tg.color }} /> {tg.name}
                        </label>
                      ))}
                    </div>
                    <Link href="/admin/preferences/tags" className="btn-text">Manage tags</Link>
                  </>
                }
              />

              {/* Messages: Urable's job Reminders, with a per-job Automatic Deployment switch, preview and Send */}
              <section className="card">
                <h2 className="h-card px-4 pb-2 pt-4">Messages</h2>
                {REMINDERS.map((r) => {
                  const sent = lastSent(r.kind);
                  const body = fill(tpl[r.key], ctx);
                  const off = !c.remindersOn ? "Not sent automatically: this customer has reminders off." : r.key === "msgReview" && !c.reviewsOn ? "Not sent automatically: this customer has review requests off." : null;
                  return (
                    <ReminderRow
                      key={r.key} rkey={r.key} label={r.label} info={r.info} body={body} jobId={job.id}
                      on={autoOn(r, settings, job)} defaultOn={settings[r.setting]} overridden={job[r.jobField] !== null}
                      note={<>
                        {sent && <p className="mt-1 text-xs text-muted">Sent {fmtDate(sent.createdAt, "M/d")} {fmtTime(sent.createdAt)}</p>}
                        {off && <p className="mt-1 text-xs text-muted">{off}</p>}
                      </>}
                      send={c.phone && canSend(r.key) ? (
                        <TextAction live={live} href={smsHref(c.phone, body)} jobId={job.id} tkey={r.key} body={body} to={c.name} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-slate-100">
                          {sent ? "Resend" : "Send"}
                        </TextAction>
                      ) : undefined}
                    />
                  );
                })}
                {c.phone && job.status === "CANCELED" && (
                  <TextAction live={live} href={smsHref(c.phone, fill(tpl.msgCanceled, ctx))} jobId={job.id} tkey="msgCanceled" body={fill(tpl.msgCanceled, ctx)} to={c.name} className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-[15px] hover:bg-slate-50">
                    <Icon name="chat" className="h-5 w-5 text-slate-500" />
                    <span className="flex-1">Canceled{lastSent("canceled") && <span className="block text-xs text-muted">Sent {fmtDate(lastSent("canceled")!.createdAt, "M/d")} {fmtTime(lastSent("canceled")!.createdAt)}</span>}</span>
                    <span className="btn-text">{lastSent("canceled") ? "Resend" : "Send"}</span>
                  </TextAction>
                )}
                {!c.phone && <p className="border-t border-slate-100 px-4 py-2 text-xs text-muted">No phone number on file, so nothing can be texted.</p>}
                {!settings.autoTexts && <p className="border-t border-slate-100 px-4 py-2 text-xs text-muted">Automatic sending is paused for every job in <Link href="/admin/preferences/notifications" className="underline">Preferences › Notifications</Link>.</p>}
                {textsLive() && c.phone && !c.smsConsent && <p className="border-t border-slate-100 px-4 py-2 text-xs text-muted">Texts are off for this customer (they replied STOP or were turned off), so Send opens your phone&apos;s Messages app.</p>}
              </section>

              {/* Notes */}
              <EditCard
                title="Notes"
                action={updateJobNotes}
                view={
                  <>
                    <InfoRow label="From the customer">{job.customerNotes}</InfoRow>
                    <InfoRow label="Internal (team only)">{job.internalNotes}</InfoRow>
                  </>
                }
                form={
                  <>
                    <input type="hidden" name="id" value={job.id} />
                    <Field label="From the customer"><textarea name="customerNotes" defaultValue={job.customerNotes ?? ""} rows={3} /></Field>
                    <Field label="Internal (team only)"><textarea name="internalNotes" defaultValue={job.internalNotes ?? ""} rows={3} /></Field>
                  </>
                }
              />
            </div>
          </div>
        </div>
      )}

      {tab === "payments" && (
        <PaymentsTab job={job} t={t} add={sp.add} filter={sp.pf} err={sp.sqerr} ok={sp.sqok} invoiceTemplate={tpl.invoice} methods={settings.customMethods} ctx={{ businessName: settings.businessName, customerName: c.name }} />
      )}

      {tab === "inspections" && (
        <div className="mx-auto max-w-5xl space-y-3">
          <p className="px-1 text-sm text-muted">Walk around the car before you start and again when you&apos;re done: photos, damage marked on the car and the customer&apos;s signature. Your crew can do them from the crew app.</p>
          <div className="grid gap-3 md:grid-cols-2">
            {(["before", "after"] as const).map((k) => {
              const list = job.inspections.filter((i) => i.kind === k);
              return (
                <section key={k} className="card p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="h-card">{k === "before" ? "Before (check-in)" : "After (check-out)"}</h2>
                    <form action={startInspection}><input type="hidden" name="jobId" value={job.id} /><input type="hidden" name="kind" value={k} />
                      <button className={list.length ? "btn-text" : "btn-primary"}><Icon name="plus" className="h-4 w-4" /> {list.length ? "Add another" : `Start ${k} inspection`}</button></form>
                  </div>
                  <div className="space-y-2">
                    {list.map((i) => <InspectionSummary key={i.id} insp={i} href={`${base}/inspections/${i.id}`} />)}
                    {!list.length && <p className="py-4 text-center text-sm text-muted">No {k} inspection yet.</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {tab === "photos" && (
        <div className="mx-auto max-w-5xl space-y-3">
          <section className="card p-4"><PhotoUploader jobId={job.id} /></section>
          {(["before", "after", "damage", "other"] as const).map((k) => {
            const ps = job.photos.filter((p) => p.kind === k);
            if (!ps.length) return null;
            return (
              <section key={k} className="card p-4">
                <h2 className="h-card mb-3 capitalize">{k}</h2>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {ps.map((p) => (
                    <div key={p.id} className="group relative">
                      <a href={`/api/photos/${p.id}`} target="_blank"><img src={`/api/photos/${p.id}`} alt={`${k} photo`} className="aspect-square w-full rounded object-cover" loading="lazy" /></a>
                      <form action={deletePhoto} className="absolute right-1 top-1 sm:opacity-0 sm:group-hover:opacity-100"><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Delete this photo?" className="rounded bg-white/90 p-1 text-rose-600"><Icon name="trash" className="h-4 w-4" /></ConfirmButton></form>
                      <div className="mt-0.5 text-[11px] text-muted">{p.uploadedBy} · {fmtDate(p.createdAt, "M/d h:mm a")}</div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {!job.photos.length && <p className="py-8 text-center text-sm text-muted">No photos yet. Your crew can add them from the crew app too.</p>}
        </div>
      )}

      {tab === "notes" && (
        <div className="mx-auto max-w-3xl space-y-3">
          <EditCard
            title="Notes"
            action={updateJobNotes}
            view={<><InfoRow label="From the customer">{job.customerNotes}</InfoRow><InfoRow label="Internal (team only)">{job.internalNotes}</InfoRow></>}
            form={<><input type="hidden" name="id" value={job.id} /><Field label="From the customer"><textarea name="customerNotes" defaultValue={job.customerNotes ?? ""} rows={3} /></Field><Field label="Internal (team only)"><textarea name="internalNotes" defaultValue={job.internalNotes ?? ""} rows={3} /></Field></>}
          />
          {job.notes.length > 0 && (
            <section className="card">
              <h2 className="h-card px-4 pb-2 pt-4">From the crew</h2>
              {job.notes.map((n) => (
                <div key={n.id} className="border-t border-slate-100 px-4 py-3 text-[15px]">
                  <div className="text-xs text-muted">{n.author?.name ?? "Team"} · {fmtDate(n.createdAt, "M/d h:mm a")}</div>
                  {n.body}
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

const dur = (m: number) => `${Math.floor(m / 60) ? `${Math.floor(m / 60)} hour${Math.floor(m / 60) > 1 ? "s" : ""}` : ""}${m % 60 ? ` ${m % 60} mins` : ""}`.trim();

function Row({ label, value, bold, green }: { label: string; value: string; bold?: boolean; green?: boolean }) {
  return (
    <div className={`flex justify-between tabular-nums ${bold ? "font-bold text-[#09090b]" : ""} ${label === "Total" ? "border-t border-[var(--line-strong)] pt-1.5 text-[17px]" : ""}`}>
      <span className={bold ? "" : "text-[#71717a]"}>{label}</span><span className={green ? "text-ok" : bold ? "" : "text-[#09090b]"}>{value}</span>
    </div>
  );
}
