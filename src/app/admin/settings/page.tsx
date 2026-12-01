import { db } from "@/lib/db";
import { saveSettings } from "../actions";

export const dynamic = "force-dynamic";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function SettingsPage() {
  const s = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const open = s.openDays.split(",").map(Number);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold text-navy">Settings</h1>
      <form action={saveSettings} className="space-y-4">
        <section className="card grid gap-3 p-5 sm:grid-cols-3">
          <h2 className="font-bold text-navy sm:col-span-3">Business</h2>
          <div><label className="label">Name</label><input name="businessName" defaultValue={s.businessName} className="input" /></div>
          <div><label className="label">Phone</label><input name="phone" defaultValue={s.phone} className="input" /></div>
          <div><label className="label">Email</label><input name="email" defaultValue={s.email} className="input" /></div>
        </section>
        <section className="card grid gap-3 p-5 sm:grid-cols-3">
          <h2 className="font-bold text-navy sm:col-span-3">Online booking</h2>
          <div><label className="label">First start (hour, 24h)</label><input name="openHour" type="number" min={0} max={23} defaultValue={s.openHour} className="input" /></div>
          <div><label className="label">Must finish by (hour)</label><input name="closeHour" type="number" min={1} max={24} defaultValue={s.closeHour} className="input" /></div>
          <div><label className="label">Time slot step (min)</label><input name="slotMins" type="number" step={15} defaultValue={s.slotMins} className="input" /></div>
          <div><label className="label">Drive buffer between jobs (min)</label><input name="bufferMins" type="number" step={5} defaultValue={s.bufferMins} className="input" /></div>
          <div><label className="label">Book up to (days ahead)</label><input name="bookingDaysOut" type="number" defaultValue={s.bookingDaysOut} className="input" /></div>
          <div className="sm:col-span-3">
            <div className="label">Open days</div>
            <div className="flex flex-wrap gap-3">{DAYS.map((d, i) => <label key={d} className="flex items-center gap-1 text-sm"><input type="checkbox" name="openDays" value={i} defaultChecked={open.includes(i)} /> {d}</label>)}</div>
          </div>
        </section>
        <section className="card space-y-2 p-5">
          <h2 className="font-bold text-navy">Default job checklist</h2>
          <p className="text-sm text-slate-500">One step per line. New jobs get this checklist in the worker app.</p>
          <textarea name="defaultChecklist" defaultValue={s.defaultChecklist} rows={9} className="input font-mono" />
        </section>
        <button className="btn-primary">Save settings</button>
      </form>
    </div>
  );
}
