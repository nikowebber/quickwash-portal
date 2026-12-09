"use client";
import { useRef, useState } from "react";

type Opt = { key: string; label: string };

/** Urable's analytics filter row: Online Bookings, Type, Sold By, View and Date Range. Changes apply right away. */
export function Filters({ tab, values, employees, ranges, methods }: {
  tab: string;
  values: { online: boolean; type: string; emp: string; view: string; range: string; from: string; to: string; method: string };
  employees: Opt[];
  ranges: Opt[];
  methods?: Opt[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const [range, setRange] = useState(values.range);
  const submit = () => form.current?.requestSubmit();
  const field = "h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-ink outline-none focus:border-ink";
  const box = (label: string, el: React.ReactNode) => (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted">{label}{el}</label>
  );

  return (
    <form ref={form} action="/admin/reports" className="flex flex-wrap items-end gap-x-3 gap-y-2">
      <input type="hidden" name="tab" value={tab} />
      <label className="flex h-10 items-center gap-2 text-sm text-ink">
        <input type="checkbox" name="online" value="1" defaultChecked={values.online} onChange={submit} className="h-4 w-4 accent-[#171717]" /> Online Bookings
      </label>
      {box("Type", (
        <select name="type" defaultValue={values.type} onChange={submit} className={field}>
          <option value="">All</option><option value="field">Field</option><option value="shop">Shop</option>
        </select>
      ))}
      {box("Sold By", (
        <select name="emp" defaultValue={values.emp} onChange={submit} className={field}>
          <option value="">All Employees</option>
          {employees.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
        </select>
      ))}
      {methods && box("Method", (
        <select name="method" defaultValue={values.method} onChange={submit} className={field}>
          <option value="">All</option>
          {methods.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
      ))}
      {box("View", (
        <select name="view" defaultValue={values.view} onChange={submit} className={field}>
          <option value="day">Days</option><option value="week">Weeks</option><option value="month">Months</option>
        </select>
      ))}
      {box("Date Range", (
        <select name="range" value={range} onChange={(e) => { setRange(e.target.value); if (e.target.value !== "custom") setTimeout(submit); }} className={field}>
          {ranges.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
        </select>
      ))}
      {range === "custom" && (
        <>
          {box("From", <input type="date" name="from" defaultValue={values.from} className={field} />)}
          {box("To", <input type="date" name="to" defaultValue={values.to} className={field} />)}
          <button className="btn-primary h-10">Apply</button>
        </>
      )}
    </form>
  );
}
