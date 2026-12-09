import { AddressInput } from "@/components/AddressInput";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { fromLocal, localDay, money } from "@/lib/format";
import { fill, PLACEHOLDERS, templates } from "@/lib/messages";
import { REMINDERS } from "@/lib/reminders";
import { ReminderRow } from "@/components/ReminderRow";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DetailHeader } from "@/components/DetailHeader";
import { EditCard, Field, FlagRow, InfoRow, Toggle } from "@/components/EditCard";
import { Icon } from "@/components/Icon";
import {
  deleteFeeDiscount, deleteTag, deleteTaxRate, saveFeeDiscount, savePrefs, saveTag, saveTaxRate, uploadLogo,
} from "../../actions";
import { PREF_SECTIONS } from "../sections";
import { requireOwner } from "@/lib/auth";
import { pushConfig } from "@/lib/push";
import { savePushPrefs } from "@/lib/pushActions";
import { smsConfig } from "@/lib/sms";
import { PushCard } from "@/components/PushSetup";
import { ChecklistEditor } from "@/components/ChecklistEditor";
import { parseChecklist } from "@/lib/checklist";
import { PAGE_DEFAULTS, PAGE_PLACEHOLDERS, appointmentPath, appointmentToken } from "@/lib/appointment";

export const dynamic = "force-dynamic";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hour = (h: number) => (h === 0 || h === 24 ? "12 am" : h === 12 ? "12 pm" : h > 12 ? `${h - 12} pm` : `${h} am`);

/** Hidden list of the switches in a card, so savePrefs can turn off the unticked ones. */
const Bools = ({ names }: { names: string[] }) => <input type="hidden" name="_bools" value={names.join(",")} />;

export default async function PrefSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const meta = PREF_SECTIONS.find((s) => s.key === section);
  if (!meta) notFound();
  const s = await getSettings();
  const t = templates(s);
  const tabs = PREF_SECTIONS.map((p) => ({ key: p.key, label: p.title, href: `/admin/preferences/${p.key}` }));

  return (
    <div>
      <DetailHeader title="Preferences" back="/admin/preferences" sections={tabs} current={section} />
      <div className="mx-auto max-w-3xl space-y-3">
        {section === "branding" && <Branding s={s} />}
        {section === "calendar" && <Calendar s={s} />}
        {section === "job" && <Job s={s} t={t} />}
        {section === "appointment" && <Appointment s={s} t={t} />}
        {section === "notifications" && <Notifications s={s} />}
        {section === "proposal" && <Proposal s={s} t={t} />}
        {section === "payment" && <Payment s={s} />}
        {section === "tags" && <Tags />}
        {section === "pdf" && <Pdf s={s} />}
        {section === "tax" && <Tax />}
        {section === "urls" && <Urls s={s} />}
      </div>
    </div>
  );
}

type S = Awaited<ReturnType<typeof getSettings>>;
type T = ReturnType<typeof templates>;

function Branding({ s }: { s: S }) {
  return (
    <>
      <EditCard
        title="Business"
        action={savePrefs}
        view={<>
          <InfoRow label="Business Name">{s.businessName}</InfoRow>
          <InfoRow label="Business Phone Number">{s.phone}</InfoRow>
          <InfoRow label="Email">{s.email}</InfoRow>
          <InfoRow label="Address">{s.address}</InfoRow>
          <InfoRow label="Website">{s.website}</InfoRow>
          <InfoRow label="Tagline">{s.tagline}</InfoRow>
        </>}
        form={<>
          <Field label="Business Name"><input name="businessName" defaultValue={s.businessName} /></Field>
          <Field label="Business Phone Number"><input name="phone" type="tel" defaultValue={s.phone} /></Field>
          <Field label="Email"><input name="email" type="email" defaultValue={s.email} /></Field>
          <AddressInput label="Address" name="address" defaultValue={s.address} />
          <Field label="Website"><input name="website" defaultValue={s.website} /></Field>
          <Field label="Tagline"><input name="tagline" defaultValue={s.tagline} /></Field>
        </>}
      />
      <EditCard
        title="Design Elements"
        action={savePrefs}
        view={<div className="flex items-center justify-between py-2 text-[15px]"><span>Primary Color</span><span className="flex items-center gap-2 font-mono text-sm">{s.primaryColor}<span className="h-7 w-7 rounded-full ring-1 ring-black/10" style={{ background: s.primaryColor }} /></span></div>}
        form={<>
          <Field label="Primary Color (header, buttons)"><input name="primaryColor" type="color" defaultValue={s.primaryColor} className="h-12 !p-1" /></Field>
          <p className="text-xs text-muted">Urable blue is #3a87de.</p>
        </>}
      />
      <section className="card p-4">
        <h2 className="h-card mb-3">Logo/Icon</h2>
        <div className="flex flex-wrap items-center gap-4">
          <img src={`/api/media/logo?v=${Date.now()}`} alt="Logo" className="h-20 w-20 rounded-full object-cover ring-1 ring-slate-200" />
          <form action={uploadLogo} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <input type="file" name="logo" accept="image/*" required className="min-w-0 flex-1 text-sm file:mr-3 file:rounded file:border-0 file:bg-brand/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-brand" />
            <button className="btn-ghost">Upload</button>
          </form>
          {s.logoMime && <form action={uploadLogo}><input type="hidden" name="remove" value="1" /><button className="btn-text text-rose-600">Use the Quickwash badge</button></form>}
        </div>
        <p className="mt-2 text-xs text-muted">Shows on your quotes and invoices.</p>
      </section>
    </>
  );
}

function Calendar({ s }: { s: S }) {
  const open = s.openDays.split(",").map(Number);
  return (
    <>
      <EditCard
        title="Internal calendar"
        action={savePrefs}
        view={<>
          <InfoRow label="Default View">{s.calDefaultView === "day" ? "Day" : s.calDefaultView === "agenda" ? "Agenda" : "Week"}</InfoRow>
          <InfoRow label="Week starts on">{DAYS[s.weekStartsOn]}</InfoRow>
          <FlagRow label="Hide revenue totals" on={s.hideRevenue} />
        </>}
        form={<>
          <Bools names={["hideRevenue"]} />
          <Field label="Default View"><select name="calDefaultView" defaultValue={s.calDefaultView}><option value="agenda">Agenda</option><option value="week">Week</option><option value="day">Day</option></select></Field>
          <Field label="Week starts on"><select name="weekStartsOn" defaultValue={s.weekStartsOn}><option value={0}>Sunday</option><option value={1}>Monday</option></select></Field>
          <Toggle name="hideRevenue" label="Hide revenue totals" defaultChecked={s.hideRevenue} />
        </>}
      />
      <EditCard
        title="Operating hours & online booking"
        action={savePrefs}
        view={<>
          <InfoRow label="Hours">{hour(s.openHour)} to {hour(s.closeHour)}</InfoRow>
          <InfoRow label="Days">{open.sort().map((d) => DAYS[d].slice(0, 3)).join(", ")}</InfoRow>
          <InfoRow label="Booking time step">{s.slotMins} minutes</InfoRow>
          <InfoRow label="Drive buffer between jobs">{s.bufferMins} minutes</InfoRow>
          <InfoRow label="Customers can book up to">{s.bookingDaysOut} days ahead</InfoRow>
        </>}
        form={<>
          <input type="hidden" name="_openDays" value="1" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="First start"><select name="openHour" defaultValue={s.openHour}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hour(h)}</option>)}</select></Field>
            <Field label="Must finish by"><select name="closeHour" defaultValue={s.closeHour}>{Array.from({ length: 24 }, (_, h) => <option key={h + 1} value={h + 1}>{hour(h + 1)}</option>)}</select></Field>
          </div>
          <div>
            <div className="label">Days</div>
            <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => (
              <label key={d} className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-white">
                <input type="checkbox" name="openDays" value={i} defaultChecked={open.includes(i)} className="sr-only" /> {d.slice(0, 3)}
              </label>
            ))}</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Booking time step (min)"><input name="slotMins" type="number" step={15} min={15} defaultValue={s.slotMins} /></Field>
            <Field label="Drive buffer (min)"><input name="bufferMins" type="number" step={5} min={0} defaultValue={s.bufferMins} /></Field>
          </div>
          <Field label="Book up to (days ahead)"><input name="bookingDaysOut" type="number" min={1} defaultValue={s.bookingDaysOut} /></Field>
        </>}
      />
    </>
  );
}

function Template({ name, label, value }: { name: string; label: string; value: string }) {
  return (
    <div className="space-y-2 border-b border-slate-100 pb-4 last:border-0">
      <div className="text-[15px] font-medium">{label}</div>
      <Field label="Message"><textarea name={name} rows={3} defaultValue={value} /></Field>
    </div>
  );
}

function Msg({ label, body, on }: { label: string; body: string; on?: boolean }) {
  return (
    <div className="flex items-start gap-3 border-b border-slate-100 py-2.5 last:border-0">
      <Icon name="chat" className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-[15px]">{label}{on !== undefined && <span className={on ? "text-sm font-medium text-ok" : "text-sm text-muted"}>{on ? "On" : "Off"}</span>}</div>
        <p className="mt-0.5 line-clamp-2 text-sm text-muted">{body}</p>
      </div>
    </div>
  );
}

async function Job({ s, t }: { s: S; t: T }) {
  const presets = await db.feeDiscount.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] });
  return (
    <>
      <EditCard
        title="Reminders"
        hint={`Placeholders: ${PLACEHOLDERS}`}
        action={savePrefs}
        bodyClass="pb-1"
        view={<div className="[&>div:first-child]:border-t-0">
          {REMINDERS.map((r) => (
            <ReminderRow key={r.key} rkey={r.key} label={r.label} info={r.info} on={s[r.setting]} body={fill(t[r.key], sample(s))} />
          ))}
          <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-muted">
            Automatic Deployment is the default for every job. You can turn a reminder on or off for one job from that job&apos;s Messages card.
            {!s.autoTexts && <> Automatic sending is paused right now under <Link href="/admin/preferences/notifications" className="underline">Customer texts</Link>.</>}
          </p>
        </div>}
        form={<>
          {REMINDERS.map((r) => <Template key={r.key} name={r.key} label={r.label} value={t[r.key]} />)}
        </>}
      />
      <EditCard
        title="Message Templates"
        hint={`Placeholders: ${PLACEHOLDERS}`}
        action={savePrefs}
        view={<>
          <Msg label="On My Way" body={t.onMyWay} />
          <Msg label="Canceled" body={t.msgCanceled} />
          <Msg label="Ready For Pickup" body={t.msgReady} />
        </>}
        form={<>
          <Template name="onMyWay" label="On My Way" value={t.onMyWay} />
          <Template name="msgCanceled" label="Canceled" value={t.msgCanceled} />
          <Template name="msgReady" label="Ready For Pickup" value={t.msgReady} />
        </>}
      />
      <section className="card">
        <h2 className="h-card px-4 pb-2 pt-4">Fees/Discounts</h2>
        {presets.map((p) => (
          <details key={p.id} className="group border-t border-slate-100">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-slate-50">
              <span className="flex-1 text-[15px]">{p.name}</span>
              <span className={`text-[15px] font-medium ${p.kind === "fee" ? "text-ink" : "text-rose-600"}`}>{p.kind === "fee" ? "+" : "−"}{p.mode === "percent" ? `${p.value / 100}%` : money(p.value)}</span>
              <Icon name="chevron" className="h-4 w-4 text-slate-400 transition group-open:rotate-90" />
            </summary>
            <div className="space-y-3 bg-slate-50 px-4 py-3">
              <FeeForm p={p} />
              <form action={deleteFeeDiscount}><input type="hidden" name="id" value={p.id} /><ConfirmButton message="Delete this fee/discount?" className="btn-text text-rose-600">Delete</ConfirmButton></form>
            </div>
          </details>
        ))}
        <details className="border-t border-slate-100">
          <summary className="flex cursor-pointer list-none items-center justify-center gap-2 px-4 py-3 font-medium text-brand hover:bg-slate-50">Add a fee/discount</summary>
          <div className="bg-slate-50 px-4 py-3"><FeeForm /></div>
        </details>
      </section>
      <EditCard
        title="Equipment checklist"
        hint="(copied onto every new job; change it per job on the job page)"
        action={savePrefs}
        view={<>
          <FlagRow label="Required on new jobs" on={s.checklistRequired} />
          <ul className="mt-1 text-[15px]">
            {parseChecklist(s.defaultChecklist).map((l, i) => (
              <li key={i} className={`border-b border-slate-100 py-1.5 last:border-0 ${l.indent ? "pl-6 text-[#3f3f46]" : "font-semibold text-[#09090b]"}`}>{l.indent ? "↳ " : ""}{l.label}</li>
            ))}
          </ul>
          {!parseChecklist(s.defaultChecklist).length && <p className="py-2 text-[15px] text-muted">No default checklist. New jobs start without one.</p>}
        </>}
        form={<>
          <Bools names={["checklistRequired"]} />
          <Toggle name="checklistRequired" label="Required on new jobs" hint="The crew can't complete a job until every item is checked. Whoever makes the job can switch this per job." defaultChecked={s.checklistRequired} />
          <ChecklistEditor name="defaultChecklist" format="text" initial={parseChecklist(s.defaultChecklist)} />
        </>}
      />
    </>
  );
}

async function Appointment({ s, t }: { s: S; t: T }) {
  // Preview with the next upcoming appointment, so the owner sees exactly what customers see.
  const next = await db.job.findFirst({ where: { status: "SCHEDULED", scheduledAt: { gte: new Date() } }, orderBy: { scheduledAt: "asc" }, select: { id: true, confirmToken: true } });
  const preview = next ? appointmentPath(await appointmentToken(next)) : null;
  const inScheduled = t.msgScheduled.includes("{confirm}");
  const inReminder = t.reminder.includes("{confirm}");
  const linked = inScheduled || inReminder;
  return (
    <>
      <section className="card px-4 py-4">
        <h2 className="h-card">How it works</h2>
        <p className="mt-1 text-[15px] text-[#3f3f46]">Every scheduled job gets its own private link. Put <code className="rounded bg-slate-100 px-1 font-mono text-[13px]">{"{confirm}"}</code> in a text and it becomes that link. Customers see their appointment and tap Confirm, no login needed. The job then shows <b>Customer confirmed</b>, and you get an alert. Moving the appointment to a new time asks them to confirm again.</p>
        <p className={`mt-2 text-sm ${linked ? "text-muted" : "font-medium text-amber-700"}`}>
          {inScheduled && inReminder ? "Your Job Scheduled and Job Reminder texts both include the link." : linked ? `Only your ${inScheduled ? "Job Scheduled" : "Job Reminder"} text includes the link.` : "Your Job Scheduled and Job Reminder texts don't include {confirm} yet, so customers won't get the link."}{" "}
          <Link href="/admin/preferences/job" className="text-brand underline">Edit texts</Link>
        </p>
        {preview && <Link href={preview} target="_blank" className="btn btn-ghost mt-3"><Icon name="link" className="h-4 w-4" /> Preview with your next appointment</Link>}
      </section>
      <EditCard
        title="Page wording"
        hint={`Placeholders: ${PAGE_PLACEHOLDERS}`}
        action={savePrefs}
        view={<>
          <InfoRow label="Title">{s.confirmTitle || PAGE_DEFAULTS.confirmTitle}</InfoRow>
          <InfoRow label="Message at the top">{s.confirmIntro}</InfoRow>
          <InfoRow label="Button">{s.confirmButton || PAGE_DEFAULTS.confirmButton}</InfoRow>
          <InfoRow label="After they confirm">{s.confirmThanks || PAGE_DEFAULTS.confirmThanks}</InfoRow>
          <InfoRow label="Contact note at the bottom">{s.confirmFooter}</InfoRow>
        </>}
        form={<>
          <Field label="Title"><input name="confirmTitle" defaultValue={s.confirmTitle} placeholder={PAGE_DEFAULTS.confirmTitle} /></Field>
          <Field label="Message at the top"><textarea name="confirmIntro" rows={3} defaultValue={s.confirmIntro} /></Field>
          <Field label="Button"><input name="confirmButton" defaultValue={s.confirmButton} placeholder={PAGE_DEFAULTS.confirmButton} /></Field>
          <Field label="After they confirm"><textarea name="confirmThanks" rows={2} defaultValue={s.confirmThanks} placeholder={PAGE_DEFAULTS.confirmThanks} /></Field>
          <Field label="Contact note at the bottom (leave blank to hide)"><textarea name="confirmFooter" rows={2} defaultValue={s.confirmFooter} /></Field>
        </>}
      />
      <EditCard
        title="What the page shows"
        action={savePrefs}
        view={<>
          <FlagRow label="Ask the customer to confirm" on={s.confirmOn} />
          <FlagRow label="Prices and estimated total" on={s.confirmShowPrices} />
          <FlagRow label="Crew first names" on={s.confirmShowCrew} />
          <FlagRow label="The customer's own notes" on={s.confirmShowNotes} />
          <p className="pt-2 text-sm text-muted">Date and time, address, vehicles, services and your contact info always show.</p>
        </>}
        form={<>
          <Bools names={["confirmOn", "confirmShowPrices", "confirmShowCrew", "confirmShowNotes"]} />
          <Toggle name="confirmOn" label="Ask the customer to confirm" hint="Off: the page only shows the details, with no Confirm button." defaultChecked={s.confirmOn} />
          <Toggle name="confirmShowPrices" label="Prices and estimated total" defaultChecked={s.confirmShowPrices} />
          <Toggle name="confirmShowCrew" label="Crew first names" hint="Who's coming, e.g. “Your detailer: Mike”" defaultChecked={s.confirmShowCrew} />
          <Toggle name="confirmShowNotes" label="The customer's own notes" hint="Notes they left when booking. Internal notes never show." defaultChecked={s.confirmShowNotes} />
        </>}
      />
    </>
  );
}

function FeeForm({ p }: { p?: { id: string; name: string; kind: string; mode: string; value: number } }) {
  return (
    <form action={saveFeeDiscount} className="grid grid-cols-2 gap-3">
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field label="Name" className="col-span-2"><input name="name" required defaultValue={p?.name} placeholder="Pet hair removal" /></Field>
      <Field label="Type"><select name="kind" defaultValue={p?.kind ?? "fee"}><option value="fee">Fee (+)</option><option value="discount">Discount (−)</option></select></Field>
      <Field label="In"><select name="mode" defaultValue={p?.mode ?? "fixed"}><option value="fixed">Dollars ($)</option><option value="percent">Percent (%)</option></select></Field>
      <Field label="Amount" className="col-span-2"><input name="value" inputMode="decimal" required defaultValue={p ? (p.value / 100).toString() : ""} /></Field>
      <button className="btn-primary col-span-2">{p ? "Save" : "Add"}</button>
    </form>
  );
}

function Proposal({ s, t }: { s: S; t: T }) {
  return (
    <>
      <EditCard
        title="Quote"
        action={savePrefs}
        view={<>
          <InfoRow label="Comment (shown on every quote)">{s.quoteComment}</InfoRow>
          <InfoRow label="Deposit to book">{s.depositType === "percent" ? `${s.depositValue}% of total` : s.depositType === "fixed" ? money(s.depositValue) : "No deposit"}</InfoRow>
          <InfoRow label="Quote/invoice link text">{t.invoice}</InfoRow>
        </>}
        form={<>
          <Field label="Comment (shown on every quote)"><textarea name="quoteComment" rows={3} defaultValue={s.quoteComment} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Deposit to book"><select name="depositType" defaultValue={s.depositType}><option value="none">No deposit</option><option value="percent">Percent of total</option><option value="fixed">Fixed amount</option></select></Field>
            <Field label="Deposit (% or $)"><input name="depositValue" inputMode="decimal" defaultValue={s.depositType === "fixed" ? (s.depositValue / 100).toFixed(2) : String(s.depositValue)} /></Field>
          </div>
          <Field label={`Quote/invoice link text (${PLACEHOLDERS})`}><textarea name="invoice" rows={3} defaultValue={t.invoice} /></Field>
        </>}
      />
    </>
  );
}

function Payment({ s }: { s: S }) {
  return (
    <>
      <EditCard
        title="Payment Request"
        action={savePrefs}
        view={<>
          <InfoRow label="Comment (shown on invoices)">{s.paymentComment}</InfoRow>
          <FlagRow label="Automatically send the payment receipt when paid (Square)" on={s.autoReceipt} />
        </>}
        form={<>
          <Bools names={["autoReceipt"]} />
          <Field label="Comment (shown on invoices)"><textarea name="paymentComment" rows={3} defaultValue={s.paymentComment} /></Field>
          <Toggle name="autoReceipt" label="Automatically send the payment receipt when paid" hint="Square emails or texts the receipt" defaultChecked={s.autoReceipt} />
        </>}
      />
      <EditCard
        title="Custom Payment Methods"
        action={savePrefs}
        view={<div className="flex flex-wrap gap-2">{["Cash", "Check", "Other", ...s.customMethods.split("\n").filter((m) => m.trim())].map((m) => <span key={m} className="rounded bg-slate-100 px-2.5 py-1 text-sm">{m}</span>)}</div>}
        form={<Field label="Extra methods, one per line (Cash, Check and Other are always there)"><textarea name="customMethods" rows={4} defaultValue={s.customMethods} /></Field>}
      />
      <EditCard
        title="Tipping"
        action={savePrefs}
        view={<>
          <FlagRow label="Ask for a tip on the payment form" on={s.tipsOn} />
          <InfoRow label="Tipping Percentages">{s.tipPercents.split(",").filter(Boolean).map((p) => `${p}%`).join(", ")}</InfoRow>
        </>}
        form={<>
          <Bools names={["tipsOn"]} />
          <Toggle name="tipsOn" label="Ask for a tip on the payment form" defaultChecked={s.tipsOn} />
          <Field label="Tipping Percentages (comma separated)"><input name="tipPercents" defaultValue={s.tipPercents} /></Field>
        </>}
      />
    </>
  );
}

async function Tags() {
  const tags = await db.tag.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }], include: { _count: { select: { customers: true, jobs: true, services: true } } } });
  return (
    <section className="card">
      <h2 className="h-card px-4 pb-2 pt-4">Tags</h2>
      {tags.map((t) => (
        <details key={t.id} className="group border-t border-slate-100">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-slate-50">
            <span className="rounded px-2 py-0.5 text-[13px] font-medium text-white" style={{ background: t.color }}>{t.name}</span>
            <span className="flex-1 text-right text-xs text-muted">{t._count.customers} customers · {t._count.jobs} jobs</span>
            <Icon name="chevron" className="h-4 w-4 text-slate-400 transition group-open:rotate-90" />
          </summary>
          <div className="flex flex-wrap items-end gap-2 bg-slate-50 px-4 py-3">
            <form action={saveTag} className="flex flex-1 flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={t.id} />
              <Field label="Name" className="min-w-0 flex-1"><input name="name" defaultValue={t.name} required /></Field>
              <Field label="Color" className="w-20"><input name="color" type="color" defaultValue={t.color} className="h-[46px] !p-1" /></Field>
              <button className="btn-primary h-[46px]">Save</button>
            </form>
            <form action={deleteTag}><input type="hidden" name="id" value={t.id} /><ConfirmButton message={`Delete the ${t.name} tag? It's removed from everything that has it.`} className="btn-text h-[46px] text-rose-600">Delete</ConfirmButton></form>
          </div>
        </details>
      ))}
      <form action={saveTag} className="flex flex-wrap items-end gap-2 border-t border-slate-100 px-4 py-4">
        <Field label="Add a tag" className="min-w-0 flex-1"><input name="name" required placeholder="e.g. Fleet" /></Field>
        <Field label="Color" className="w-20"><input name="color" type="color" defaultValue="#3a87de" className="h-[46px] !p-1" /></Field>
        <button className="btn-primary h-[46px]">Add</button>
      </form>
    </section>
  );
}

function Pdf({ s }: { s: S }) {
  return (
    <EditCard
      title="PDF"
      action={savePrefs}
      view={<>
        <InfoRow label="Memo">{s.pdfMemo}</InfoRow>
        <InfoRow label="Terms / note at the bottom">{s.invoiceTerms}</InfoRow>
        <FlagRow label="Hide business address" on={s.pdfHideAddress} />
        <FlagRow label="Hide customer info" on={s.pdfHideCustomer} />
        <FlagRow label="Hide pricing" on={s.pdfHidePricing} />
        <FlagRow label="Hide each line item's quantity and unit price" on={s.pdfHideQty} />
        <FlagRow label="Hide description" on={s.pdfHideDescription} />
      </>}
      form={<>
        <Bools names={["pdfHideAddress", "pdfHideCustomer", "pdfHidePricing", "pdfHideQty", "pdfHideDescription"]} />
        <Field label="Memo"><textarea name="pdfMemo" rows={3} defaultValue={s.pdfMemo} placeholder="Zelle and Venmo are also accepted." /></Field>
        <Field label="Terms / note at the bottom"><textarea name="invoiceTerms" rows={3} defaultValue={s.invoiceTerms} /></Field>
        <Toggle name="pdfHideAddress" label="Hide business address" defaultChecked={s.pdfHideAddress} />
        <Toggle name="pdfHideCustomer" label="Hide customer info" defaultChecked={s.pdfHideCustomer} />
        <Toggle name="pdfHidePricing" label="Hide pricing" defaultChecked={s.pdfHidePricing} />
        <Toggle name="pdfHideQty" label="Hide each line item's quantity and unit price" defaultChecked={s.pdfHideQty} />
        <Toggle name="pdfHideDescription" label="Hide description" defaultChecked={s.pdfHideDescription} />
      </>}
    />
  );
}

async function Tax() {
  const rates = await db.taxRate.findMany({ orderBy: { name: "asc" } });
  return (
    <section className="card">
      <h2 className="h-card px-4 pb-1 pt-4">Tax Rates</h2>
      <p className="px-4 pb-3 text-sm text-muted">The default rate is added to new jobs. You can change it on any job.</p>
      <div className="grid grid-cols-[1fr_70px_70px] border-y border-slate-200 bg-slate-50 px-4 py-2 text-sm text-muted"><span>Tax Rate</span><span className="text-right">Rate</span><span className="text-right">Status</span></div>
      {rates.map((r) => (
        <details key={r.id} className="group border-b border-slate-100">
          <summary className="grid cursor-pointer list-none grid-cols-[1fr_70px_70px] items-center px-4 py-3 text-[15px] hover:bg-slate-50">
            <span>{r.name}{r.isDefault && <span className="chip ml-2 bg-brand/10 text-brand">Default</span>}</span><span className="text-right">{r.rate / 100}%</span>
            <span className={`text-right text-sm ${r.active ? "text-ok" : "text-muted"}`}>{r.active ? "Active" : "Off"}</span>
          </summary>
          <div className="space-y-2 bg-slate-50 px-4 py-3">
            <TaxForm r={r} />
            <form action={deleteTaxRate}><input type="hidden" name="id" value={r.id} /><ConfirmButton message="Delete this tax rate? Jobs keep the rate they already have." className="btn-text text-rose-600">Delete</ConfirmButton></form>
          </div>
        </details>
      ))}
      <details>
        <summary className="flex cursor-pointer list-none items-center justify-center px-4 py-3 font-medium text-brand hover:bg-slate-50">Add a tax rate</summary>
        <div className="bg-slate-50 px-4 py-3"><TaxForm /></div>
      </details>
    </section>
  );
}

function TaxForm({ r }: { r?: { id: string; name: string; rate: number; active: boolean; isDefault: boolean } }) {
  return (
    <form action={saveTaxRate} className="grid grid-cols-2 gap-3">
      {r && <input type="hidden" name="id" value={r.id} />}
      <Field label="Name"><input name="name" required defaultValue={r?.name ?? "CT sales tax"} /></Field>
      <Field label="Rate (%)"><input name="rate" inputMode="decimal" required defaultValue={r ? String(r.rate / 100) : ""} placeholder="6.35" /></Field>
      <div className="col-span-2"><Toggle name="isDefault" label="Default for new jobs" defaultChecked={r?.isDefault} /><Toggle name="active" label="Active" defaultChecked={r?.active ?? true} /></div>
      <button className="btn-primary col-span-2">{r ? "Save" : "Add"}</button>
    </form>
  );
}

function Urls({ s }: { s: S }) {
  const rows: [string, string, string][] = [
    ["website", "Website", s.website], ["termsUrl", "Terms & Conditions", s.termsUrl], ["privacyUrl", "Privacy Policy", s.privacyUrl], ["reviewUrl", "Rate/Review", s.reviewUrl],
  ];
  const social: [string, string, string][] = [
    ["facebookUrl", "Facebook", s.facebookUrl], ["instagramUrl", "Instagram", s.instagramUrl], ["googleUrl", "Google", s.googleUrl],
    ["yelpUrl", "Yelp", s.yelpUrl], ["youtubeUrl", "YouTube", s.youtubeUrl], ["tiktokUrl", "TikTok", s.tiktokUrl],
  ];
  return (
    <EditCard
      title="URLs"
      action={savePrefs}
      view={<>
        {rows.map(([, l, v]) => <InfoRow key={l} label={l}>{v && <a href={v.startsWith("http") ? v : `https://${v}`} target="_blank" className="break-all text-brand">{v}</a>}</InfoRow>)}
        <div className="-mx-4 mt-2 bg-slate-50 px-4 py-1.5 text-sm text-muted">Social</div>
        {social.map(([, l, v]) => <InfoRow key={l} label={l}>{v && <a href={v} target="_blank" className="break-all text-brand">{v}</a>}</InfoRow>)}
        <p className="pt-2 text-xs text-muted">The Rate/Review link fills in {"{review}"} in your review request text. <Link href="/admin/preferences/job" className="text-brand">Edit texts</Link></p>
      </>}
      form={<>
        {rows.map(([k, l, v]) => <Field key={k} label={l}><input name={k} inputMode="url" defaultValue={v} placeholder="https://" /></Field>)}
        {social.map(([k, l, v]) => <Field key={k} label={l}><input name={k} inputMode="url" defaultValue={v} placeholder="https://" /></Field>)}
      </>}
    />
  );
}

const PUSH_PREFS = [
  { key: "pushBookings", label: "New online bookings" },
  { key: "pushSchedule", label: "Jobs assigned to me, moved or canceled" },
  { key: "pushCrew", label: "Crew is on the way, started or finished" },
  { key: "pushPayments", label: "Payments received" },
  { key: "pushTexts", label: "Customer texted back" },
  { key: "pushConfirms", label: "Customer confirmed their appointment" },
] as const;

async function Notifications({ s }: { s: S }) {
  const me = await requireOwner();
  const user = await db.user.findUniqueOrThrow({ where: { id: me.uid }, include: { pushSubs: { orderBy: { createdAt: "desc" } } } });
  const push = pushConfig();
  const sms = smsConfig();
  return (
    <>
      <section className="card px-4 pb-4 pt-4">
        <h2 className="h-card mb-1">Push alerts on this phone</h2>
        <p className="mb-3 text-sm text-muted">Free alerts from the Quickwash home-screen app, like Urable had. Turn them on on each phone or computer you use.</p>
        <PushCard publicKey={push.publicKey} isOwner />
        {user.pushSubs.length > 0 && (
          <div className="mt-3 border-t border-slate-100 pt-2 text-sm text-muted">
            Getting alerts on: {user.pushSubs.map((d) => d.device || "Device").join(", ")}
          </div>
        )}
      </section>
      <EditCard
        title="Alert me about"
        action={savePushPrefs}
        view={<>{PUSH_PREFS.map((p) => <FlagRow key={p.key} label={p.label} on={user[p.key]} />)}</>}
        form={<>{PUSH_PREFS.map((p) => (
          <div key={p.key}><input type="hidden" name={`has_${p.key}`} value="1" /><Toggle name={p.key} label={p.label} defaultChecked={user[p.key]} /></div>
        ))}</>}
      />
      <EditCard
        title="Customer texts"
        action={savePrefs}
        hint={sms.configured ? undefined : "Texts open your phone's Messages app until your business number is connected (Quo)."}
        view={<>
          <InfoRow label="Texting">{sms.configured ? `${sms.provider} connected` : "Not connected yet"}</InfoRow>
          <FlagRow label="Send switched-on messages automatically" on={s.autoTexts} />
          <p className="pt-2 text-sm text-muted">Which messages go out (Job Scheduled, Job Reminder the day before, Job Completed, Rate/Review) is set under <Link href="/admin/preferences/job" className="text-brand underline">Job › Reminders</Link>. Customers with reminders turned off never get automatic texts.</p>
        </>}
        form={<>
          <Bools names={["autoTexts"]} />
          <Toggle name="autoTexts" label="Send switched-on messages automatically" hint="Only once texting is connected. Turn off to send every text by hand." defaultChecked={s.autoTexts} />
        </>}
      />
    </>
  );
}

/** Made-up customer and time for the message previews in Preferences. */
function sample(s: S) {
  const at = fromLocal(localDay(new Date(Date.now() + 24 * 3600 * 1000)), 10 * 60);
  return { businessName: s.businessName, customerName: "Alex Smith", scheduledAt: at, total: "$185.00", link: "https://quickwash.example/i/…", review: s.reviewUrl };
}
