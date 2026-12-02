import { getSettings } from "@/lib/settings";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { fmtDate, fmtTime, localDay, money, toLocal } from "@/lib/format";
import { jobTotals, vehicleLabel } from "@/lib/jobs";
import { firstName, mapsHref, smsHref, telHref } from "@/lib/links";
import { ConfirmButton } from "@/components/ConfirmButton";
import { StatusStepper } from "@/components/StatusStepper";
import { format } from "date-fns";
import {
  addLineItem, addPayment, deleteJob, removeLineItem, removePayment, setJobStatus,
  updateDiscount, updateJobNotes, updateJobSchedule, updateLineItem,
} from "../../actions";

export const dynamic = "force-dynamic";

const NEXT = {
  QUOTE: { to: "SCHEDULED", label: "Mark scheduled" },
  SCHEDULED: { to: "IN_PROGRESS", label: "Start job" },
  IN_PROGRESS: { to: "COMPLETED", label: "Complete job" },
} as const;

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await db.job.findUnique({
    where: { id },
    include: {
      customer: { include: { vehicles: true } },
      lineItems: { include: { vehicle: true }, orderBy: { sort: "asc" } },
      payments: { orderBy: { paidAt: "asc" } },
      assignments: { include: { user: true } },
      checklist: { orderBy: { sort: "asc" } },
      notes: { include: { author: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!job) notFound();
  const [services, workers, settings] = await Promise.all([
    db.service.findMany({ where: { active: true }, orderBy: [{ category: { sort: "asc" } }, { sort: "asc" }] }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    getSettings(),
  ]);
  const t = jobTotals(job);
  const c = job.customer;
  const vehicles = [...new Map(job.lineItems.filter((l) => l.vehicle).map((l) => [l.vehicle!.id, l.vehicle!])).values()];
  const title = vehicles.map((v) => vehicleLabel({ ...v, color: null })).join(", ") || "Job";
  const next = job.status in NEXT ? NEXT[job.status as keyof typeof NEXT] : null;
  const local = job.scheduledAt ? toLocal(job.scheduledAt) : null;
  const doneCount = job.checklist.filter((i) => i.done).length;
  const onMyWay = `Hi ${firstName(c.name)}, this is ${settings.businessName}! We're on our way to you now. See you soon!`;
  const reminder = `Hi ${firstName(c.name)}, reminder from ${settings.businessName}: your detail is scheduled for ${fmtDate(job.scheduledAt)} at ${fmtTime(job.scheduledAt)}. Reply here with any questions!`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/jobs" className="text-sm text-sky-600">← Jobs</Link>
        <h1 className="flex-1 text-2xl font-bold text-navy">{job.number} · {title}</h1>
        <Link href={`/i/${job.id}`} target="_blank" className="btn-ghost">{job.status === "QUOTE" ? "Quote" : "Invoice"} ↗</Link>
        {next && (
          <form action={setJobStatus}>
            <input type="hidden" name="id" value={job.id} /><input type="hidden" name="status" value={next.to} />
            <button className="btn-gold">{next.label}</button>
          </form>
        )}
      </div>
      <StatusStepper status={job.status} />
      <p className="text-center text-sm text-slate-500">
        {job.status === "COMPLETED" && job.completedAt ? `Completed ${fmtDate(job.completedAt)}, ${fmtTime(job.completedAt)}` : job.scheduledAt ? `${fmtDate(job.scheduledAt, "EEEE, MMM d")} at ${fmtTime(job.scheduledAt)} · ${job.durationMins} min` : "Not scheduled yet"}
        {job.source === "online" && <span className="chip ml-2 bg-gold/30 text-navy">Booked online</span>}
      </p>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Customer */}
          <section className="card p-5">
            <div className="flex items-start justify-between">
              <h2 className="font-bold text-navy">Customer</h2>
              <Link href={`/admin/customers/${c.id}`} className="text-sm text-sky-600">View profile</Link>
            </div>
            <div className="mt-2 text-lg font-semibold">{c.name}</div>
            <div className="text-sm text-slate-500">{[c.phone, c.email].filter(Boolean).join(" · ")}</div>
            {job.address && <a href={mapsHref(job.address)} target="_blank" className="mt-1 block text-sm text-sky-600 hover:underline">📍 {job.address}</a>}
            <div className="mt-3 flex flex-wrap gap-2">
              {c.phone && <a href={telHref(c.phone)} className="btn-ghost">Call</a>}
              {c.phone && <a href={smsHref(c.phone)} className="btn-ghost">Text</a>}
              {c.phone && <a href={smsHref(c.phone, onMyWay)} className="btn-sky">On my way</a>}
              {c.phone && job.scheduledAt && <a href={smsHref(c.phone, reminder)} className="btn-ghost">Send reminder</a>}
            </div>
          </section>

          {/* Line items */}
          <section className="card overflow-hidden">
            <h2 className="border-b border-slate-100 px-5 py-3 font-bold text-navy">Line items</h2>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-2">Item</th><th className="w-16 py-2">Qty</th><th className="w-28 py-2">Price</th><th className="w-24 py-2 text-right">Total</th><th className="w-20" /></tr>
              </thead>
              <tbody>
                {job.lineItems.map((li) => (
                  <tr key={li.id} className="border-t border-slate-100">
                    <td className="px-5 py-2">
                      <div className="font-medium">{li.name}</div>
                      {li.vehicle && <div className="text-xs text-slate-500">{vehicleLabel(li.vehicle)}</div>}
                    </td>
                    <td colSpan={2} className="py-2">
                      <form action={updateLineItem} className="flex gap-1">
                        <input type="hidden" name="id" value={li.id} />
                        <input name="qty" type="number" min={1} defaultValue={li.qty} className="input w-14 px-2 py-1" />
                        <input name="price" defaultValue={(li.unitPrice / 100).toFixed(2)} className="input w-24 px-2 py-1" />
                        <button className="text-xs text-sky-600">Save</button>
                      </form>
                    </td>
                    <td className="py-2 text-right font-semibold">{money(li.qty * li.unitPrice)}</td>
                    <td className="py-2 pr-3 text-right">
                      <form action={removeLineItem}><input type="hidden" name="id" value={li.id} /><button className="text-xs text-rose-500">Remove</button></form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <form action={addLineItem} className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
              <input type="hidden" name="jobId" value={job.id} />
              <select name="serviceId" className="input w-auto flex-1">
                <option value="">Custom item…</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({money(s.priceStandard)})</option>)}
              </select>
              <select name="vehicleId" className="input w-auto">
                <option value="">No vehicle</option>
                {c.vehicles.map((v) => <option key={v.id} value={v.id}>{vehicleLabel({ ...v, color: null })}</option>)}
              </select>
              <input name="name" placeholder="Custom name" className="input w-36" />
              <input name="price" placeholder="$" className="input w-20" />
              <button className="btn-primary">Add</button>
            </form>
            <div className="space-y-1 border-t border-slate-100 px-5 py-4 text-sm">
              <form action={updateDiscount} className="flex flex-wrap items-center justify-end gap-2 pb-2">
                <input type="hidden" name="id" value={job.id} />
                <label className="text-slate-500">Discount $</label>
                <input name="discount" defaultValue={(job.discount / 100).toFixed(2)} className="input w-24 px-2 py-1" />
                <label className="text-slate-500">Tax %</label>
                <input name="taxRate" defaultValue={(job.taxRate / 100).toString()} className="input w-16 px-2 py-1" />
                <button className="text-xs text-sky-600">Apply</button>
              </form>
              <Row label="Subtotal" value={money(t.subtotal)} />
              {job.discount > 0 && <Row label="Discount" value={`−${money(job.discount)}`} />}
              {t.tax > 0 && <Row label={`Tax (${job.taxRate / 100}%)`} value={money(t.tax)} />}
              <Row label="Total" value={money(t.total)} bold />
              <Row label="Paid" value={money(t.paid)} />
              <Row label="Balance due" value={money(t.due)} bold warn={t.due > 0} />
            </div>
          </section>

          {/* Payments */}
          <section className="card p-5">
            <h2 className="font-bold text-navy">Payments</h2>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {job.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2">
                  <span>{fmtDate(p.paidAt, "M/d/yy")} · <span className="capitalize">{p.method}</span>{p.note ? ` · ${p.note}` : ""}</span>
                  <span className="flex items-center gap-3">
                    <span className="font-semibold">{money(p.amount)}</span>
                    {p.tip > 0 && <span className="text-emerald-600">+{money(p.tip)} tip</span>}
                    <form action={removePayment}><input type="hidden" name="id" value={p.id} /><button className="text-xs text-rose-500">✕</button></form>
                  </span>
                </li>
              ))}
              {!job.payments.length && <li className="py-2 text-slate-400">No payments recorded.</li>}
            </ul>
            <form action={addPayment} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="jobId" value={job.id} />
              <input name="amount" placeholder="Amount" defaultValue={t.due ? (t.due / 100).toFixed(2) : ""} className="input w-28" required />
              <input name="tip" placeholder="Tip" className="input w-20" />
              <select name="method" className="input w-auto">
                {["card", "square", "cash", "venmo", "zelle", "check"].map((m) => <option key={m}>{m}</option>)}
              </select>
              <input name="note" placeholder="Note" className="input w-auto flex-1" />
              <button className="btn-primary">Record payment</button>
            </form>
          </section>

          {/* Notes */}
          <section className="card p-5">
            <h2 className="font-bold text-navy">Notes</h2>
            <form action={updateJobNotes} className="mt-2 space-y-2">
              <input type="hidden" name="id" value={job.id} />
              <label className="label">From the customer</label>
              <textarea name="customerNotes" defaultValue={job.customerNotes ?? ""} rows={2} className="input" />
              <label className="label">Internal</label>
              <textarea name="internalNotes" defaultValue={job.internalNotes ?? ""} rows={2} className="input" />
              <button className="btn-ghost">Save notes</button>
            </form>
            {job.notes.length > 0 && (
              <ul className="mt-4 space-y-2">
                {job.notes.map((n) => (
                  <li key={n.id} className="rounded-md bg-slate-50 p-3 text-sm">
                    <div className="text-xs text-slate-500">{n.author?.name ?? "Team"} · {fmtDate(n.createdAt, "M/d h:mm a")}</div>
                    {n.body}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-4">
          {/* Schedule */}
          <section className="card p-5">
            <h2 className="font-bold text-navy">Schedule & crew</h2>
            <form action={updateJobSchedule} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={job.id} />
              <div className="grid grid-cols-2 gap-2">
                <input type="date" name="date" defaultValue={local ? format(local, "yyyy-MM-dd") : ""} className="input" min={localDay()} />
                <input type="time" name="time" step={900} defaultValue={local ? format(local, "HH:mm") : ""} className="input" />
              </div>
              <label className="label">Length (minutes)</label>
              <input name="durationMins" type="number" step={15} defaultValue={job.durationMins} className="input" />
              <label className="label">Address</label>
              <input name="address" defaultValue={job.address ?? ""} className="input" />
              <div className="label">Assigned</div>
              <div className="space-y-1">
                {workers.map((w) => (
                  <label key={w.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="assignee" value={w.id} defaultChecked={job.assignments.some((a) => a.userId === w.id)} />
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: w.color }} /> {w.name}
                  </label>
                ))}
              </div>
              <button className="btn-primary w-full">Save schedule</button>
            </form>
          </section>

          {/* Checklist */}
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-navy">Checklist</h2>
              <span className="text-sm text-slate-500">{doneCount}/{job.checklist.length}</span>
            </div>
            <ul className="mt-2 space-y-1 text-sm">
              {job.checklist.map((i) => (
                <li key={i.id} className={i.done ? "text-slate-400 line-through" : ""}>{i.done ? "☑" : "☐"} {i.label}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-400">The crew checks these off from the worker app.</p>
          </section>

          {/* Status */}
          <section className="card space-y-2 p-5">
            <h2 className="font-bold text-navy">Status</h2>
            <form action={setJobStatus} className="flex gap-2">
              <input type="hidden" name="id" value={job.id} />
              <select name="status" defaultValue={job.status} className="input">
                <option value="QUOTE">Quote</option><option value="SCHEDULED">Scheduled</option><option value="IN_PROGRESS">In progress</option>
                <option value="COMPLETED">Completed</option><option value="CANCELED">Canceled</option>
              </select>
              <button className="btn-ghost">Set</button>
            </form>
            <form action={deleteJob}><input type="hidden" name="id" value={job.id} /><ConfirmButton message="Delete this job permanently?" className="btn-danger w-full">Delete job</ConfirmButton></form>
          </section>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, bold, warn }: { label: string; value: string; bold?: boolean; warn?: boolean }) {
  return (
    <div className={`flex justify-end gap-8 ${bold ? "font-semibold" : ""} ${warn ? "text-rose-600" : ""}`}>
      <span className="text-slate-500">{label}</span><span className="w-24 text-right">{value}</span>
    </div>
  );
}
