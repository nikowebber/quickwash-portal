import { SaveButton } from "@/components/SaveButton";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { fmtDate, fmtTime, localDay, money, toLocal } from "@/lib/format";
import { jobTotals, vehicleLabel } from "@/lib/jobs";
import { mapsHref, smsHref, telHref } from "@/lib/links";
import { fill, templates } from "@/lib/messages";
import { deletePhoto } from "@/lib/photos";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Icon } from "@/components/Icon";
import { PhotoUploader } from "@/components/PhotoUploader";
import { StatusStepper } from "@/components/StatusStepper";
import {
  addLineItem, addPayment, deleteJob, removeLineItem, removePayment, setJobStatus,
  updateDiscount, updateJobNotes, updateJobSchedule, updateLineItem,
} from "../../actions";

export const dynamic = "force-dynamic";

const NEXT = {
  QUOTE: { to: "SCHEDULED", label: "Schedule" },
  SCHEDULED: { to: "IN_PROGRESS", label: "Start job" },
  IN_PROGRESS: { to: "COMPLETED", label: "Complete" },
} as const;

const TABS = ["overview", "payments", "photos", "notes"] as const;

export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const tab = ((await searchParams).tab ?? "overview") as (typeof TABS)[number];
  const job = await db.job.findUnique({
    where: { id },
    include: {
      customer: { include: { vehicles: true } },
      lineItems: { include: { vehicle: true }, orderBy: { sort: "asc" } },
      payments: { orderBy: { paidAt: "asc" } },
      assignments: { include: { user: true } },
      checklist: { orderBy: { sort: "asc" } },
      notes: { include: { author: true }, orderBy: { createdAt: "desc" } },
      photos: { select: { id: true, kind: true, uploadedBy: true, createdAt: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!job) notFound();
  const [services, workers, settings, h] = await Promise.all([
    db.service.findMany({ where: { active: true }, orderBy: [{ category: { sort: "asc" } }, { sort: "asc" }] }),
    db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    getSettings(),
    headers(),
  ]);
  const t = jobTotals(job);
  const c = job.customer;
  const vehicles = [...new Map(job.lineItems.filter((l) => l.vehicle).map((l) => [l.vehicle!.id, l.vehicle!])).values()];
  const title = vehicles.map((v) => vehicleLabel({ ...v, color: null })).join(", ") || c.name;
  const next = job.status in NEXT ? NEXT[job.status as keyof typeof NEXT] : null;
  const local = job.scheduledAt ? toLocal(job.scheduledAt) : null;
  const doneCount = job.checklist.filter((i) => i.done).length;
  const origin = `https://${h.get("host")}`;
  const ctx = { businessName: settings.businessName, customerName: c.name, scheduledAt: job.scheduledAt, total: money(t.due || t.total), link: `${origin}/i/${job.id}` };
  const tpl = templates(settings);
  const tabHref = (k: string) => (k === "overview" ? `/admin/jobs/${job.id}` : `/admin/jobs/${job.id}?tab=${k}`);
  const counts: Record<string, number> = { payments: job.payments.length, photos: job.photos.length, notes: job.notes.length };

  return (
    <div className="space-y-4">
      {/* Blue job header with tabs, like Urable */}
      <div className="-mx-3 -mt-4 bg-brand text-white sm:-mx-4 md:-mt-6 md:rounded-b-lg">
        <div className="flex flex-wrap items-center gap-3 px-4 pb-2 pt-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold">{job.number} - {title}</h1>
            {job.address && <a href={mapsHref(job.address)} target="_blank" className="flex items-center gap-1 truncate text-sm text-white/80 hover:text-white"><Icon name="pin" className="h-4 w-4 shrink-0" />{job.address}</a>}
          </div>
          <Link href={`/i/${job.id}`} target="_blank" className="rounded-md bg-white/15 px-3 py-1.5 text-sm font-medium hover:bg-white/25">{job.status === "QUOTE" ? "Quote" : "Invoice"}</Link>
          {next && (
            <form action={setJobStatus}>
              <input type="hidden" name="id" value={job.id} /><input type="hidden" name="status" value={next.to} />
              <button className="rounded-md bg-white px-3 py-1.5 text-sm font-semibold text-brand shadow hover:bg-white/90">{next.label}</button>
            </form>
          )}
        </div>
        <nav className="flex overflow-x-auto px-2">
          {TABS.map((k) => (
            <Link key={k} href={tabHref(k)} className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium uppercase tracking-wide ${tab === k ? "border-white bg-white/10" : "border-transparent text-white/70 hover:text-white"}`}>
              {k}{counts[k] ? <span className="ml-1.5 rounded bg-white/20 px-1.5 text-xs">{counts[k]}</span> : null}
            </Link>
          ))}
        </nav>
      </div>

      {tab === "overview" && (
        <>
          <StatusStepper status={job.status} />
          <p className="text-center text-sm text-slate-500">
            {job.status === "COMPLETED" && job.completedAt ? `Completed: ${fmtDate(job.completedAt, "M/d/yy")}, ${fmtTime(job.completedAt)}` : job.scheduledAt ? `${fmtDate(job.scheduledAt, "EEEE, MMM d")} at ${fmtTime(job.scheduledAt)} · ${job.durationMins} min` : "Not scheduled yet"}
            {job.source === "online" && <span className="chip ml-2 bg-gold/30 text-ink">Booked online</span>}
          </p>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <section className="card">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <h2 className="font-semibold">Customer</h2>
                  {c.phone && <a href={smsHref(c.phone, fill(tpl.onMyWay, ctx))} className="flex items-center gap-1.5 text-sm font-semibold uppercase text-brand"><Icon name="send" className="h-4 w-4" /> On my way</a>}
                </div>
                <div className="flex items-center gap-1 px-4 py-3">
                  <Link href={`/admin/customers/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Icon name="customers" className="h-5 w-5 text-slate-400" />
                    <div className="min-w-0 flex-1"><div className="font-medium">{c.name}</div><div className="text-sm text-slate-500">{c.phone}</div></div>
                  </Link>
                  {c.phone && <>
                    <a href={telHref(c.phone)} className="rounded-full p-2 text-brand hover:bg-brand/10" aria-label="Call"><Icon name="phone" /></a>
                    <a href={smsHref(c.phone)} className="rounded-full p-2 text-brand hover:bg-brand/10" aria-label="Text"><Icon name="chat" /></a>
                  </>}
                  <Link href={`/admin/customers/${c.id}`} aria-label="Open customer" className="p-1"><Icon name="chevron" className="h-4 w-4 text-slate-300" /></Link>
                </div>
                {job.address && (
                  <a href={mapsHref(job.address)} target="_blank" className="flex items-center gap-3 border-t border-slate-100 px-4 py-3 hover:bg-slate-50">
                    <Icon name="pin" className="h-5 w-5 text-slate-400" /><div className="flex-1"><div className="text-xs text-slate-400">Service address</div>{job.address}</div>
                  </a>
                )}
                {c.phone && job.scheduledAt && (
                  <a href={smsHref(c.phone, fill(tpl.reminder, ctx))} className="flex items-center gap-3 border-t border-slate-100 px-4 py-3 text-sm text-brand hover:bg-slate-50"><Icon name="chat" className="h-5 w-5" /> Send appointment reminder</a>
                )}
                {c.phone && job.lineItems.length > 0 && (
                  <a href={smsHref(c.phone, fill(tpl.invoice, ctx))} className="flex items-center gap-3 border-t border-slate-100 px-4 py-3 text-sm text-brand hover:bg-slate-50"><Icon name="send" className="h-5 w-5" /> Text {job.status === "QUOTE" ? "quote" : "invoice"} link</a>
                )}
              </section>

              <section className="card">
                <h2 className="border-b border-slate-100 px-4 py-3 font-semibold">Line Items</h2>
                {job.lineItems.map((li) => (
                  <details key={li.id} className="group border-b border-slate-100">
                    <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3 hover:bg-slate-50">
                      <div className="flex-1">
                        <div className="font-medium">{li.name}</div>
                        {li.vehicle && <div className="text-xs text-slate-500">{vehicleLabel(li.vehicle)}</div>}
                      </div>
                      <div className="text-right"><div className="font-semibold">{money(li.qty * li.unitPrice)}</div>{li.qty > 1 && <div className="text-xs text-slate-500">{li.qty} × {money(li.unitPrice)}</div>}</div>
                      <Icon name="edit" className="mt-0.5 h-4 w-4 text-slate-300 group-open:text-brand" />
                    </summary>
                    <div className="flex flex-wrap items-end gap-2 bg-slate-50 px-4 py-3">
                      <form action={updateLineItem} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="id" value={li.id} />
                        <label className="text-xs text-slate-500">Qty<input name="qty" type="number" min={1} defaultValue={li.qty} className="input mt-1 w-16" /></label>
                        <label className="text-xs text-slate-500">Price<input name="price" inputMode="decimal" defaultValue={(li.unitPrice / 100).toFixed(2)} className="input mt-1 w-28" /></label>
                        <button className="btn-primary">Save</button>
                      </form>
                      <form action={removeLineItem}><input type="hidden" name="id" value={li.id} /><button className="btn-danger">Remove</button></form>
                    </div>
                  </details>
                ))}
                <details className="border-b border-slate-100">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold uppercase text-brand hover:bg-slate-50"><Icon name="plus" className="h-4 w-4" /> Add line item</summary>
                  <form action={addLineItem} className="grid gap-2 bg-slate-50 px-4 py-3 sm:grid-cols-2">
                    <input type="hidden" name="jobId" value={job.id} />
                    <select name="serviceId" className="input sm:col-span-2">
                      <option value="">Custom item…</option>
                      {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({money(s.priceStandard)}{s.priceLarge != null ? ` / ${money(s.priceLarge)}` : ""})</option>)}
                    </select>
                    <select name="vehicleId" className="input sm:col-span-2">
                      <option value="">No vehicle</option>
                      {c.vehicles.map((v) => <option key={v.id} value={v.id}>{vehicleLabel(v)}{v.size === "LARGE" ? " (Large SUV)" : ""}</option>)}
                    </select>
                    <input name="name" placeholder="Custom item name" className="input" />
                    <input name="price" inputMode="decimal" placeholder="Custom price $" className="input" />
                    <button className="btn-primary sm:col-span-2">Add</button>
                  </form>
                </details>
                <div className="space-y-1 px-4 py-3 text-sm">
                  <Row label="Subtotal" value={money(t.subtotal)} />
                  {job.discount > 0 && <Row label="Discount" value={`−${money(job.discount)}`} />}
                  {t.tax > 0 && <Row label={`Tax (${job.taxRate / 100}%)`} value={money(t.tax)} />}
                  <Row label="Total" value={money(t.total)} bold />
                  <Row label="Paid" value={money(t.paid)} />
                  <Row label="Due" value={money(t.due)} bold warn={t.due > 0} />
                  <details className="pt-1 text-right">
                    <summary className="cursor-pointer list-none text-xs text-brand">Discount / tax</summary>
                    <form action={updateDiscount} className="mt-2 flex flex-wrap items-center justify-end gap-2">
                      <input type="hidden" name="id" value={job.id} />
                      <label className="text-slate-500">Discount $ <input name="discount" inputMode="decimal" defaultValue={(job.discount / 100).toFixed(2)} className="input w-24" /></label>
                      <label className="text-slate-500">Tax % <input name="taxRate" inputMode="decimal" defaultValue={(job.taxRate / 100).toString()} className="input w-16" /></label>
                      <button className="btn-ghost">Apply</button>
                    </form>
                  </details>
                </div>
              </section>
            </div>

            <div className="space-y-4">
              <section className="card p-4">
                <h2 className="font-semibold">Schedule & crew</h2>
                <form action={updateJobSchedule} className="mt-3 space-y-3">
                  <input type="hidden" name="id" value={job.id} />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" name="date" defaultValue={local ? format(local, "yyyy-MM-dd") : ""} className="input" min={localDay()} />
                    <input type="time" name="time" step={900} defaultValue={local ? format(local, "HH:mm") : ""} className="input" />
                  </div>
                  <label className="label">Length (minutes)<input name="durationMins" type="number" step={15} defaultValue={job.durationMins} className="input mt-1 normal-case" /></label>
                  <label className="label">Address<input name="address" defaultValue={job.address ?? ""} className="input mt-1 normal-case" /></label>
                  <div className="label">Assigned</div>
                  <div className="space-y-1">
                    {workers.map((w) => (
                      <label key={w.id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="assignee" value={w.id} defaultChecked={job.assignments.some((a) => a.userId === w.id)} />
                        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: w.color }} /> {w.name}
                      </label>
                    ))}
                  </div>
                  <button className="btn-primary w-full">Save</button>
                </form>
              </section>

              <section className="card p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Checklist</h2>
                  <span className="text-sm text-slate-500">{doneCount}/{job.checklist.length}</span>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {job.checklist.map((i) => (
                    <li key={i.id} className={`flex items-center gap-2 ${i.done ? "text-slate-400 line-through" : ""}`}>
                      <span className={`flex h-4 w-4 items-center justify-center rounded border ${i.done ? "border-ok bg-ok text-white" : "border-slate-300"}`}>{i.done && <Icon name="check" className="h-3 w-3" />}</span>{i.label}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="card space-y-2 p-4">
                <h2 className="font-semibold">Status</h2>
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
        </>
      )}

      {tab === "payments" && (
        <div className="mx-auto max-w-3xl space-y-4">
          <section className="card">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 className="font-semibold">Payments</h2>
              <div className="text-right text-sm"><span className="text-slate-500">Due </span><span className={`font-semibold ${t.due ? "text-rose-600" : "text-ok"}`}>{money(t.due)}</span><span className="text-slate-400"> of {money(t.total)}</span></div>
            </div>
            {job.payments.map((p) => (
              <div key={p.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                <div className="w-16 text-xs text-slate-500">{fmtDate(p.paidAt, "M/d/yy")}<br />{fmtTime(p.paidAt)}</div>
                <div className="flex-1 border-l-4 border-ok pl-3">
                  <div className="font-medium">Payment - Job {job.number}</div>
                  <div className="text-sm capitalize text-slate-500">{p.method}{p.note ? ` · ${p.note}` : ""}</div>
                  <div className="text-sm font-semibold text-ok">{money(p.amount)}{p.tip > 0 && <span className="font-normal"> + {money(p.tip)} tip</span>}</div>
                </div>
                <span className="chip bg-ok text-white">Paid</span>
                <form action={removePayment}><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Remove this payment record?" className="rounded p-1 text-slate-300 hover:text-rose-500"><Icon name="trash" className="h-4 w-4" /></ConfirmButton></form>
              </div>
            ))}
            {!job.payments.length && <p className="px-4 py-8 text-center text-sm text-slate-400">No payments yet.</p>}
          </section>
          <section className="card p-4">
            <h2 className="mb-3 font-semibold">Record a payment</h2>
            <form action={addPayment} className="grid gap-2 sm:grid-cols-2">
              <input type="hidden" name="jobId" value={job.id} />
              <label className="label">Amount<input name="amount" inputMode="decimal" defaultValue={t.due ? (t.due / 100).toFixed(2) : ""} className="input mt-1" required /></label>
              <label className="label">Tip<input name="tip" inputMode="decimal" placeholder="0.00" className="input mt-1" /></label>
              <label className="label">Method
                <select name="method" className="input mt-1 normal-case">{["cash", "check", "card", "square", "venmo", "zelle", "other"].map((m) => <option key={m}>{m}</option>)}</select>
              </label>
              <label className="label">Note<input name="note" className="input mt-1 normal-case" /></label>
              <button className="btn-primary sm:col-span-2">Record payment</button>
            </form>
            <p className="mt-3 text-xs text-slate-400">Square payments (payable invoices, card entry, cards on file) arrive in the next update.</p>
          </section>
        </div>
      )}

      {tab === "photos" && (
        <div className="space-y-4">
          <section className="card p-4"><PhotoUploader jobId={job.id} /></section>
          {(["before", "after", "damage", "other"] as const).map((k) => {
            const ps = job.photos.filter((p) => p.kind === k);
            if (!ps.length) return null;
            return (
              <section key={k} className="card p-4">
                <h2 className="mb-3 font-semibold capitalize">{k}</h2>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {ps.map((p) => (
                    <div key={p.id} className="group relative">
                      <a href={`/api/photos/${p.id}`} target="_blank"><img src={`/api/photos/${p.id}`} alt={`${k} photo`} className="aspect-square w-full rounded-md object-cover" loading="lazy" /></a>
                      <form action={deletePhoto} className="absolute right-1 top-1 opacity-0 group-hover:opacity-100"><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Delete this photo?" className="rounded bg-white/90 p-1 text-rose-600"><Icon name="trash" className="h-4 w-4" /></ConfirmButton></form>
                      <div className="mt-0.5 text-[11px] text-slate-400">{p.uploadedBy} · {fmtDate(p.createdAt, "M/d h:mm a")}</div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {!job.photos.length && <p className="py-8 text-center text-sm text-slate-400">No photos yet. Your crew can add them from the worker app too.</p>}
        </div>
      )}

      {tab === "notes" && (
        <div className="mx-auto max-w-3xl space-y-4">
          <section className="card p-4">
            <form action={updateJobNotes} className="space-y-2">
              <input type="hidden" name="id" value={job.id} />
              <label className="label">From the customer</label>
              <textarea name="customerNotes" defaultValue={job.customerNotes ?? ""} rows={3} className="input" />
              <label className="label">Internal (team only)</label>
              <textarea name="internalNotes" defaultValue={job.internalNotes ?? ""} rows={3} className="input" />
              <SaveButton label="Save notes" />
            </form>
          </section>
          {job.notes.length > 0 && (
            <section className="card divide-y divide-slate-100">
              {job.notes.map((n) => (
                <div key={n.id} className="px-4 py-3 text-sm">
                  <div className="text-xs text-slate-400">{n.author?.name ?? "Team"} · {fmtDate(n.createdAt, "M/d h:mm a")}</div>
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

function Row({ label, value, bold, warn }: { label: string; value: string; bold?: boolean; warn?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-semibold" : ""} ${warn ? "text-rose-600" : ""}`}>
      <span className="text-slate-500">{label}</span><span>{value}</span>
    </div>
  );
}
