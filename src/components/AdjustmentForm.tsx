"use client";
import { useState } from "react";

type Preset = { id: string; name: string; kind: string; mode: string; value: number };
type Person = { id: string; name: string };
const TYPES = [
  ["comp", "Comp"],
  ["discount", "Discount"],
  ["fee", "Fee"],
  ["coupon", "Coupon"],
  ["preset", "Saved"],
] as const;
const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/**
 * Urable's "Apply adjustment" menu. A comp is a discount that names who gave it ("COMP - Niko"),
 * shows on the invoice, and is remembered against that person.
 */
export function AdjustmentForm({ action, jobId, presets, people, meId }: { action: (fd: FormData) => void | Promise<void>; jobId: string; presets: Preset[]; people: Person[]; meId?: string }) {
  const [type, setType] = useState<(typeof TYPES)[number][0]>("comp");
  const types = TYPES.filter(([k]) => k !== "preset" || presets.length);
  return (
    <form action={action} className="mt-2 space-y-3 rounded bg-slate-50 p-3 text-left">
      <input type="hidden" name="jobId" value={jobId} />
      <input type="hidden" name="type" value={type} />
      <div className="flex flex-wrap gap-1">
        {types.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setType(k)} className={`chip ${type === k ? "bg-brand text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{label}</button>
        ))}
      </div>
      {type === "comp" && (
        <label className="field"><span>Comped by</span>
          <select name="compById" defaultValue={meId}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
      )}
      {(type === "discount" || type === "fee") && (
        <label className="field"><span>Name</span><input name="name" placeholder={type === "fee" ? "Fee" : "Discount"} /></label>
      )}
      {type === "coupon" && <label className="field"><span>Coupon code</span><input name="coupon" className="uppercase" required /></label>}
      {type === "preset" && (
        <label className="field"><span>Saved fee/discount</span>
          <select name="presetId">{presets.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.kind === "fee" ? "+" : "−"}{p.mode === "percent" ? `${p.value / 100}%` : money(p.value)})</option>)}</select>
        </label>
      )}
      {(type === "comp" || type === "discount" || type === "fee") && (
        <div className="grid grid-cols-[1fr_80px] gap-2">
          <label className="field"><span>Amount</span><input name="value" inputMode="decimal" placeholder="30" required /></label>
          <label className="field"><span>In</span><select name="mode"><option value="fixed">$</option><option value="percent">%</option></select></label>
        </div>
      )}
      {type !== "coupon" && <label className="field"><span>Note (shows on the invoice)</span><input name="note" placeholder={type === "comp" ? "e.g. scratch on bumper" : "Optional"} /></label>}
      <button className="btn-primary w-full">Apply {TYPES.find(([k]) => k === type)?.[1].toLowerCase()}</button>
    </form>
  );
}
