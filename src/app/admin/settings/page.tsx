import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { templates } from "@/lib/messages";
import { SaveForm } from "@/components/SaveForm";
import { saveSettings } from "../actions";

export const dynamic = "force-dynamic";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SECTIONS = [
  ["business", "Business info"],
  ["money", "Tax & deposits"],
  ["texts", "Text templates"],
  ["booking", "Hours & online booking"],
  ["invoice", "Quotes & invoices"],
  ["checklist", "Job checklist"],
] as const;

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-20 p-5">
      <h2 className="font-bold text-ink">{title}</h2>
      {hint && <p className="mt-0.5 text-sm text-slate-500">{hint}</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">{children}</div>
    </section>
  );
}

export default async function SettingsPage() {
  const s = await getSettings();
  const t = templates(s);
  const open = s.openDays.split(",").map(Number);
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-24">
      <h1 className="hidden text-2xl font-bold text-ink md:block">Settings</h1>

      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="chip shrink-0 bg-white text-slate-600 ring-1 ring-slate-200 hover:text-brand">{label}</a>)}
        <Link href="/admin/services" className="chip shrink-0 bg-white text-slate-600 ring-1 ring-slate-200 hover:text-brand">Products / services</Link>
        <Link href="/admin/team" className="chip shrink-0 bg-white text-slate-600 ring-1 ring-slate-200 hover:text-brand">Employees</Link>
      </nav>

      <SaveForm action={saveSettings} label="Save settings" className="space-y-4">
        <Section id="business" title="Business info" hint="Shown on quotes, invoices, texts and the booking page.">
          <div><label className="label">Business name</label><input name="businessName" defaultValue={s.businessName} className="input" /></div>
          <div><label className="label">Phone</label><input name="phone" type="tel" defaultValue={s.phone} className="input" /></div>
          <div><label className="label">Email</label><input name="email" type="email" defaultValue={s.email} className="input" /></div>
          <div className="sm:col-span-2"><label className="label">Address</label><input name="address" defaultValue={s.address} placeholder="Stamford, CT" className="input" /></div>
          <div><label className="label">Website</label><input name="website" defaultValue={s.website} className="input" /></div>
          <div className="sm:col-span-3"><label className="label">Tagline</label><input name="tagline" defaultValue={s.tagline} className="input" /></div>
        </Section>

        <Section id="money" title="Tax & deposits" hint="Tax is added to new jobs automatically; you can still change it on any job. The deposit shows on quotes.">
          <div><label className="label">Default sales tax %</label><input name="defaultTaxRate" inputMode="decimal" defaultValue={(s.defaultTaxRate / 100).toString()} className="input" /></div>
          <div><label className="label">Deposit to book</label>
            <select name="depositType" defaultValue={s.depositType} className="input">
              <option value="none">No deposit</option>
              <option value="percent">Percent of total</option>
              <option value="fixed">Fixed amount ($)</option>
            </select>
          </div>
          <div><label className="label">Deposit amount (% or $)</label><input name="depositValue" inputMode="decimal" defaultValue={s.depositType === "fixed" ? (s.depositValue / 100).toFixed(2) : String(s.depositValue)} className="input" /></div>
        </Section>

        <Section id="texts" title="Text templates" hint="These fill in automatically. Use {first}, {name}, {business}, {date}, {time}, {total} and {link}.">
          <div className="sm:col-span-3"><label className="label">On my way</label><textarea name="onMyWay" defaultValue={t.onMyWay} rows={3} className="input" /></div>
          <div className="sm:col-span-3"><label className="label">Appointment reminder</label><textarea name="reminder" defaultValue={t.reminder} rows={3} className="input" /></div>
          <div className="sm:col-span-3"><label className="label">Quote / invoice link</label><textarea name="invoice" defaultValue={t.invoice} rows={3} className="input" /></div>
        </Section>

        <Section id="booking" title="Hours & online booking" hint="Controls which times customers can pick on your booking page.">
          <div><label className="label">First start (hour, 24h)</label><input name="openHour" type="number" min={0} max={23} defaultValue={s.openHour} className="input" /></div>
          <div><label className="label">Must finish by (hour)</label><input name="closeHour" type="number" min={1} max={24} defaultValue={s.closeHour} className="input" /></div>
          <div><label className="label">Time slot step (min)</label><input name="slotMins" type="number" step={15} defaultValue={s.slotMins} className="input" /></div>
          <div><label className="label">Drive buffer between jobs (min)</label><input name="bufferMins" type="number" step={5} defaultValue={s.bufferMins} className="input" /></div>
          <div><label className="label">Book up to (days ahead)</label><input name="bookingDaysOut" type="number" defaultValue={s.bookingDaysOut} className="input" /></div>
          <div className="sm:col-span-3">
            <div className="label">Open days</div>
            <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => (
              <label key={d} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/10 has-[:checked]:text-brand">
                <input type="checkbox" name="openDays" value={i} defaultChecked={open.includes(i)} className="accent-[var(--color-brand)]" /> {d}
              </label>
            ))}</div>
          </div>
        </Section>

        <Section id="invoice" title="Quotes & invoices" hint="Printed at the bottom of every quote and invoice.">
          <div className="sm:col-span-3"><label className="label">Terms / note</label><textarea name="invoiceTerms" defaultValue={s.invoiceTerms} rows={3} className="input" /></div>
        </Section>

        <Section id="checklist" title="Job checklist" hint="One step per line. New jobs get this checklist in the crew app.">
          <div className="sm:col-span-3"><textarea name="defaultChecklist" defaultValue={s.defaultChecklist} rows={9} className="input" /></div>
        </Section>
      </SaveForm>
    </div>
  );
}
