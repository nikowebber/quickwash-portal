"use client";
import { useState } from "react";
import { squareAppLinks } from "@/lib/squareActions";
import { AmountPicker } from "./AmountPicker";

/** "Pay with Square > Square app": opens the Square app with the amount filled in; the sale comes back to this job. */
export function SquareAppButton({ jobId, due }: { jobId: string; due: number }) {
  const [amount, setAmount] = useState(due);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [desktop, setDesktop] = useState(false);

  async function go() {
    setError(null);
    const ua = navigator.userAgent;
    const android = /Android/i.test(ua);
    const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!android && !ios) { setDesktop(true); return; }
    setBusy(true);
    const r = await squareAppLinks({ jobId, amount, title });
    setBusy(false);
    if ("error" in r && r.error) { setError(r.error); return; }
    if ("ok" in r) window.location.href = android ? r.android : r.ios;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <AmountPicker due={due} onChange={setAmount} />
      <label className="label sm:col-span-2">Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Payment" className="input mt-1 normal-case" /></label>
      <p className="text-xs text-slate-500 sm:col-span-2">Opens the Square app with the amount filled in. Tap, insert or swipe the card (or take cash) there, and the sale is added to this job automatically.</p>
      {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700 sm:col-span-2">{error}</p>}
      {desktop && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-ink sm:col-span-2">Open this job on your phone (with the Square app installed) to charge with the reader. Or take the sale in Square and use &quot;Link Square sale to job&quot;.</p>}
      <button type="button" onClick={go} disabled={busy || !(amount > 0)} className="btn-primary sm:col-span-2">{busy ? "Opening Square…" : "Open Square app"}</button>
    </div>
  );
}
