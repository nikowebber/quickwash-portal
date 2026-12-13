"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { recordPayout } from "../../actions";

type Props = { userId: string; owed: number; today: string; methods: Record<string, string> };

const dollars = (c: number) => `$${(c / 100).toFixed(2)}`;

/** Full-width "Mark paid" button that opens the payout form (person page). */
export function RecordPayoutForm(p: Props) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-primary w-full justify-center">
        <Icon name="check" className="h-4 w-4" /> Mark paid{p.owed > 0 ? ` · ${dollars(p.owed)}` : ""}
      </button>
    );
  }
  return <PayoutForm {...p} onDone={() => setOpen(false)} />;
}

/** One person on the Payouts list: the row, a small "Mark paid" button, and the form underneath when open. */
export function PayoutRow({ children, ...p }: Props & { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-slate-100 last:border-0">
      <div className="flex items-center gap-2 pr-3 hover:bg-slate-50">
        {children}
        <button type="button" onClick={() => setOpen(!open)} className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm font-semibold ${open ? "border-ink bg-ink text-white" : "border-slate-200 bg-white text-ink hover:bg-slate-50"}`}>
          Mark paid
        </button>
      </div>
      {open && <div className="px-3 pb-3"><PayoutForm {...p} onDone={() => setOpen(false)} /></div>}
    </div>
  );
}

/** Amount (defaults to what's owed), date, method, note. */
function PayoutForm({ userId, owed, today, methods, onDone }: Props & { onDone: () => void }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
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
          onDone();
          router.refresh();
        });
      }}
    >
      <input type="hidden" name="userId" value={userId} />
      <div className="grid grid-cols-2 gap-3">
        <label className="field"><span>Amount ($)</span><input name="amount" inputMode="decimal" required autoFocus defaultValue={owed > 0 ? (owed / 100).toFixed(2) : ""} /></label>
        <label className="field"><span>Date</span><input name="date" type="date" defaultValue={today} /></label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="field"><span>Paid with</span><select name="method" defaultValue="cash">{Object.entries(methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="field"><span>Note</span><input name="note" /></label>
      </div>
      {error && <p className="rounded bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => { onDone(); setError(""); }} className="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-slate-100">Cancel</button>
        <button disabled={pending} className="btn-primary">{pending ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}
