"use client";
import { useState } from "react";

/** Urable's amount choice: "Amount due" or "Custom amount". Submits as `amount` (dollars). */
export function AmountPicker({ due, name = "amount", onChange, showTip }: { due: number; name?: string; onChange?: (cents: number) => void; showTip?: boolean }) {
  const dueStr = (due / 100).toFixed(2);
  const [mode, setMode] = useState<"due" | "custom">(due > 0 ? "due" : "custom");
  const [custom, setCustom] = useState("");
  const value = mode === "due" ? dueStr : custom;
  const tip = Math.max(0, (Math.round(parseFloat(value.replace(/[$,]/g, "")) * 100) || 0) - due);
  const report = (v: string) => onChange?.(Math.round(parseFloat(v.replace(/[$,]/g, "")) * 100) || 0);
  return (
    <fieldset className="sm:col-span-2">
      <legend className="label">Amount</legend>
      <input type="hidden" name={name} value={value} />
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        <label className={`flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/10 ${due > 0 ? "" : "opacity-40"}`}>
          <input type="radio" checked={mode === "due"} disabled={!(due > 0)} onChange={() => { setMode("due"); report(dueStr); }} />
          Amount due <b className="ml-auto">${dueStr}</b>
        </label>
        <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/10">
          <input type="radio" checked={mode === "custom"} onChange={() => { setMode("custom"); report(custom); }} />
          Custom
          <input
            inputMode="decimal" placeholder="0.00" value={custom} aria-label="Custom amount"
            onFocus={() => { setMode("custom"); report(custom); }}
            onChange={(e) => { setCustom(e.target.value); setMode("custom"); report(e.target.value); }}
            className="input ml-auto w-28 py-1"
          />
        </label>
      </div>
      {showTip && tip > 0 && <p className="mt-1 text-right text-sm text-slate-500">${(tip / 100).toFixed(2)} tip</p>}
    </fieldset>
  );
}
