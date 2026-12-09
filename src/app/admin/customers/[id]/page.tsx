import { AddressInput } from "@/components/AddressInput";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { isSettled, jobInclude, jobTotals, vehicleLabel } from "@/lib/jobs";
import { smsHref, telHref } from "@/lib/links";
import { STAGES } from "@/lib/stages";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DetailHeader } from "@/components/DetailHeader";
import { EditCard, Field, FlagRow, InfoRow, Toggle } from "@/components/EditCard";
import { Icon } from "@/components/Icon";
import { Pipeline } from "@/components/Pipeline";
import { JobRow } from "@/components/JobCard";
import { TagBadges } from "@/components/Tags";
import { CustomerTextBox } from "@/components/CustomerTextBox";
import { textsLive } from "@/lib/sms";
import { METHOD } from "../../jobs/[id]/PaymentsTab";
import { deleteCustomer, deleteVehicle, saveCustomerInfo, saveVehicle, setCustomerStage } from "../../actions";

export const dynamic = "force-dynamic";

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  const [c, allTags, texts] = await Promise.all([
    db.customer.findUnique({
      where: { id },
      include: { vehicles: true, tags: true, jobs: { include: jobInclude, orderBy: [{ number: "desc" }] } },
    }),
    db.tag.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    db.textMessage.findMany({ where: { customerId: id }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const live = textsLive() && Boolean(c?.phone) && Boolean(c?.smsConsent);
  if (!c) notFound();
  const payments = c.jobs.flatMap((j) => j.payments.map((p) => ({ ...p, jobNumber: j.number, jobId: j.id }))).sort((a, b) => +b.paidAt - +a.paidAt);
  const spent = payments.filter(isSettled).reduce((s, p) => s + p.amount - p.refunded, 0);
  const owed = c.jobs.filter((j) => j.status === "COMPLETED").reduce((s, j) => s + jobTotals(j).due, 0);
  const base = `/admin/customers/${c.id}`;
  const sections = [
    { key: "overview", label: "Overview", href: base },
    { key: "vehicles", label: "Vehicles", href: `${base}?tab=vehicles`, count: c.vehicles.length },
    { key: "jobs", label: "Jobs", href: `${base}?tab=jobs`, count: c.jobs.length },
    { key: "payments", label: "Payments", href: `${base}?tab=payments`, count: payments.length },
    ...(texts.length || live ? [{ key: "texts", label: "Texts", href: `${base}?tab=texts`, count: texts.length }] : []),
  ];

  return (
    <div>
      <DetailHeader
        title={c.name}
        back="/admin/customers"
        sections={sections}
        current={tab}
        actions={<>
          {c.phone && <a href={telHref(c.phone)} className="rounded-full p-2 hover:bg-slate-100" aria-label="Call"><Icon name="phone" className="h-6 w-6" /></a>}
          {c.phone && <a href={smsHref(c.phone)} className="rounded-full p-2 hover:bg-slate-100" aria-label="Text"><Icon name="chat" className="h-6 w-6" /></a>}
        </>}
      />

      {tab === "overview" && (
        <div className="mx-auto max-w-5xl space-y-3">
          <Pipeline steps={STAGES.map((s) => ({ ...s, dark: s.key === "CONTACTED" }))} current={c.stage} id={c.id} field="stage" action={setCustomerStage} />

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Stat label="Amount Spent" value={money(spent)} />
            <Stat label="Credit Balance" value={money(c.creditBalance)} />
            <Stat label="Amount Owed" value={money(owed)} warn={owed > 0} />
          </div>

          <div className="grid items-start gap-3 lg:grid-cols-2">
            <EditCard
              title="Customer Info"
              action={saveCustomerInfo}
              view={
                <>
                  <InfoRow label="Type">{c.kind === "business" ? "Business" : "Person"}</InfoRow>
                  <InfoRow label="Name">{c.name}</InfoRow>
                  {c.kind === "business" && <InfoRow label="Company">{c.company}</InfoRow>}
                  <InfoRow label="Address">{c.address}</InfoRow>
                  <InfoRow label="Phone">{c.phone && <a href={telHref(c.phone)} className="text-brand">{c.phone}</a>}</InfoRow>
                  <InfoRow label="Email">{c.email && <a href={`mailto:${c.email}`} className="text-brand">{c.email}</a>}</InfoRow>
                  <InfoRow label="How they found us">{c.source}</InfoRow>
                  <div className="border-b border-slate-100 py-2.5"><div className="mb-1 text-[13px] text-muted">Tags</div>{c.tags.length ? <TagBadges tags={c.tags} /> : <span className="text-muted">None</span>}</div>
                  <FlagRow label="Tax exempt" on={c.taxExempt} />
                  <FlagRow label="Receive automated reminders" on={c.remindersOn} />
                  <FlagRow label="Gets texts" on={c.smsConsent} />
                  {c.smsConsentAt && <p className="-mt-1 pb-2 text-xs text-muted">{c.smsConsent ? "On since" : "Off since"} {fmtDate(c.smsConsentAt, "M/d/yy")}{c.smsConsentSource ? ` (${c.smsConsentSource})` : ""}</p>}
                  <FlagRow label="Receive exclusive offers and news" on={c.offersOn} />
                  <FlagRow label="Receive rate/review requests" on={c.reviewsOn} />
                </>
              }
              form={
                <>
                  <input type="hidden" name="id" value={c.id} />
                  <Field label="Type"><select name="kind" defaultValue={c.kind}><option value="person">Person</option><option value="business">Business</option></select></Field>
                  <Field label="Name"><input name="name" defaultValue={c.name} required /></Field>
                  <Field label="Company (for businesses)"><input name="company" defaultValue={c.company ?? ""} /></Field>
                  <AddressInput label="Address" name="address" defaultValue={c.address ?? ""} />
                  <Field label="Phone"><input name="phone" type="tel" defaultValue={c.phone ?? ""} /></Field>
                  <Field label="Email"><input name="email" type="email" defaultValue={c.email ?? ""} /></Field>
                  <Field label="How they found us"><input name="source" defaultValue={c.source ?? ""} placeholder="Instagram, referral, Google…" /></Field>
                  <Field label="Credit balance ($)"><input name="creditBalance" inputMode="decimal" defaultValue={(c.creditBalance / 100).toFixed(2)} /></Field>
                  <div>
                    <div className="label">Tags</div>
                    <div className="flex flex-wrap gap-2">
                      {allTags.map((tg) => (
                        <label key={tg.id} className="flex cursor-pointer items-center gap-2 rounded border border-slate-200 px-3 py-1.5 text-sm has-[:checked]:bg-slate-100 has-[:checked]:font-medium">
                          <input type="checkbox" name="tag" value={tg.id} defaultChecked={c.tags.some((x) => x.id === tg.id)} className="h-4 w-4 accent-[var(--color-brand)]" />
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: tg.color }} /> {tg.name}
                        </label>
                      ))}
                    </div>
                  </div>
                  <Toggle name="taxExempt" label="Tax exempt" defaultChecked={c.taxExempt} />
                  <Toggle name="remindersOn" label="Receive automated reminders" defaultChecked={c.remindersOn} />
                  <Toggle name="smsConsent" label="Gets texts" hint="Turn off if the customer doesn't want texts. Replying STOP turns this off by itself." defaultChecked={c.smsConsent} />
                  <Toggle name="offersOn" label="Receive exclusive offers and news" defaultChecked={c.offersOn} />
                  <Toggle name="reviewsOn" label="Receive rate/review requests" defaultChecked={c.reviewsOn} />
                </>
              }
            />

            <div className="space-y-3">
              <EditCard
                title="Notes"
                action={saveCustomerInfo}
                view={<p className="whitespace-pre-line text-[15px]">{c.notes || <span className="text-muted">None</span>}</p>}
                form={<><input type="hidden" name="id" value={c.id} /><input type="hidden" name="notesOnly" value="1" /><Field label="Notes"><textarea name="notes" rows={5} defaultValue={c.notes ?? ""} /></Field></>}
              />
              <section className="card">
                <div className="flex items-center px-4 pb-2 pt-4"><h2 className="h-card flex-1">Vehicles</h2><Link href={`${base}?tab=vehicles`} className="btn-text">Manage</Link></div>
                {c.vehicles.map((v) => (
                  <div key={v.id} className="flex items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-[15px]">
                    <Icon name="jobs" className="h-5 w-5 text-slate-500" /> <span className="flex-1">{vehicleLabel(v)}</span>{v.size === "LARGE" && <span className="chip bg-gold text-ink">Large SUV</span>}
                  </div>
                ))}
                {!c.vehicles.length && <p className="border-t border-slate-100 px-4 py-3 text-sm text-muted">None</p>}
              </section>
              <Link href={`/admin/jobs/new?customer=${c.id}`} className="btn-primary w-full"><Icon name="plus" className="h-4 w-4" /> New quote/job</Link>
              {c.jobs.length === 0 && (
                <form action={deleteCustomer}><input type="hidden" name="id" value={c.id} />
                  <ConfirmButton message="Delete this customer permanently?" className="btn-danger w-full">Delete customer</ConfirmButton></form>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "vehicles" && (
        <div className="mx-auto max-w-3xl space-y-3">
          {c.vehicles.map((v) => (
            <EditCard
              key={v.id}
              title={vehicleLabel({ ...v, color: null })}
              action={saveVehicle}
              view={
                <>
                  <InfoRow label="Color">{v.color}</InfoRow>
                  <InfoRow label="Size">{v.size === "LARGE" ? "Large SUV / truck" : "Sedan/SUV"}</InfoRow>
                  <InfoRow label="Notes">{v.notes}</InfoRow>
                </>
              }
              form={<VehicleFields v={v} customerId={c.id} />}
            />
          ))}
          <EditCard title="Add a vehicle" action={saveVehicle} view={<p className="text-sm text-muted">Tap the pencil to add one.</p>} form={<VehicleFields customerId={c.id} />} />
          {c.vehicles.length > 0 && (
            <section className="card p-4">
              <h2 className="h-card mb-2">Remove a vehicle</h2>
              {c.vehicles.map((v) => (
                <form key={v.id} action={deleteVehicle} className="flex items-center justify-between border-t border-slate-100 py-2 text-[15px]">
                  <input type="hidden" name="id" value={v.id} />{vehicleLabel(v)}
                  <ConfirmButton message="Remove this vehicle? Past jobs keep their line items." className="btn-text text-rose-600">Remove</ConfirmButton>
                </form>
              ))}
            </section>
          )}
        </div>
      )}

      {tab === "jobs" && (
        <div className="card mx-auto max-w-5xl overflow-hidden">
          {c.jobs.length ? c.jobs.map((j) => <JobRow key={j.id} job={j} href={`/admin/jobs/${j.id}`} />) : <p className="px-4 py-10 text-center text-sm text-muted">No jobs yet.</p>}
        </div>
      )}

      {tab === "texts" && (
        <div className="card mx-auto max-w-3xl overflow-hidden">
          {live && <CustomerTextBox customerId={c.id} />}
          {texts.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">No texts yet.</p>}
          <ul className="space-y-2 p-4">
            {texts.map((m) => (
              <li key={m.id} className={`flex ${m.direction === "in" ? "justify-start" : "justify-end"}`}>
                <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] ${m.direction === "in" ? "bg-slate-100 text-ink" : "bg-ink text-white"}`}>
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  <p className={`mt-1 text-[11px] ${m.direction === "in" ? "text-muted" : "text-white/60"}`}>
                    {fmtDate(m.createdAt, "M/d")} {fmtTime(m.createdAt)}
                    {m.direction === "out" && ` · ${m.status === "failed" ? "Failed" : m.status === "delivered" ? "Delivered" : "Sent"}`}
                  </p>
                  {m.status === "failed" && m.error && <p className="mt-0.5 text-[11px] text-rose-300">{m.error}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "payments" && (
        <div className="card mx-auto max-w-5xl overflow-hidden">
          {payments.map((p) => (
            <Link key={p.id} href={`/admin/jobs/${p.jobId}?tab=payments`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
              <div className="w-[68px] shrink-0 text-[13px] leading-tight text-muted">{fmtDate(p.paidAt, "M/d/yy")}<br />{fmtTime(p.paidAt)}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{p.title || `Payment - Job ${p.jobNumber}`}</div>
                <div className="truncate text-sm text-muted">{METHOD[p.method] ?? p.method}{p.cardLabel ? ` · ${p.cardLabel}` : ""}</div>
              </div>
              <div className="text-right"><div className="font-bold">{money(p.amount)}</div><div className="text-xs capitalize text-muted">{p.status.replace("_", " ")}</div></div>
            </Link>
          ))}
          {!payments.length && <p className="px-4 py-10 text-center text-sm text-muted">No payments yet.</p>}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="card px-3 py-3 sm:px-4">
      <div className="text-xs font-medium leading-tight text-muted sm:text-[13px]">{label}</div>
      <div className={`mt-1 text-lg font-bold tracking-tight sm:text-2xl ${warn ? "text-rose-600" : "text-ink"}`}>{value}</div>
    </div>
  );
}

function VehicleFields({ v, customerId }: { v?: { id: string; year: string | null; make: string; model: string; color: string | null; size: string; notes: string | null }; customerId: string }) {
  return (
    <>
      {v && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="customerId" value={customerId} />
      <div className="grid grid-cols-[90px_1fr] gap-3">
        <Field label="Year"><input name="year" inputMode="numeric" defaultValue={v?.year ?? ""} /></Field>
        <Field label="Make"><input name="make" required defaultValue={v?.make ?? ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Model"><input name="model" defaultValue={v?.model ?? ""} /></Field>
        <Field label="Color"><input name="color" defaultValue={v?.color ?? ""} /></Field>
      </div>
      <Field label="Size (sets the price)"><select name="size" defaultValue={v?.size ?? "STANDARD"}><option value="STANDARD">Sedan/SUV</option><option value="LARGE">Large SUV / truck</option></select></Field>
      <Field label="Notes"><textarea name="notes" rows={2} defaultValue={v?.notes ?? ""} /></Field>
    </>
  );
}
