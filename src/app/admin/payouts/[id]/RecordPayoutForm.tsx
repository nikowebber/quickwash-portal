"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { recordPayout } from "../../actions";

/** "Mark paid" button that opens a small form: amount (defaults to what's owed), date, method, note. */
export function RecordPayoutForm({ userId, owed, today, methods }: { userId: string; owed: number; today: string; methods: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-primary w-full justify-center">
        <Icon name="check" className="h-4 w-4" /> Mark paid{owed > 0 ? ` · $${(owed / 100).toFixed(2)}` : ""}
      </button>
    );
  }
  return (
    <form
      className="card space-y-3 border-[#a1a1a1] p-4 ring-4 ring-black/[0.04]"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError("");
        start(async () => {
          const res = await recordPayout(fd);
          if (res?.error) { setError(res.error); return; }
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <h2 className="h-card">Record a payout</h2>
      <input type="hidden" name="userId" value={userId} />
      <div className="grid grid-cols-2 gap-3">
        <label className="field"><span>Amount ($)</span><input name="amount" inputMode="decimal" required defaultValue={owed > 0 ? (owed / 100).toFixed(2) : ""} /></label>
        <label className="field"><span>Date</span><input name="date" type="date" defaultValue={today} /></label>
      </div>
      <label className="field"><span>Paid with</span><select name="method" defaultValue="cash">{Object.entries(methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="field"><span>Note (optional)</span><input name="note" placeholder="e.g. Week of 12/1" /></label>
      {error && <p className="rounded bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => { setOpen(false); setError(""); }} className="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-slate-100">Cancel</button>
        <button disabled={pending} className="btn-primary">{pending ? "Saving…" : "Save payout"}</button>
      </div>
    </form>
  );
}
