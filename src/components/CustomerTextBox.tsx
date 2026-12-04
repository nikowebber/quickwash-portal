"use client";
import { useActionState, useRef } from "react";
import { sendCustomerText } from "@/lib/textActions";

export function CustomerTextBox({ customerId }: { customerId: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (_: unknown, fd: FormData) => {
    const r = await sendCustomerText(fd);
    if (r.ok) ref.current?.reset();
    return r;
  }, null as null | { ok: boolean; error?: string });
  return (
    <form ref={ref} action={action} className="space-y-2 border-t border-slate-100 p-4">
      <input type="hidden" name="customerId" value={customerId} />
      <textarea name="body" rows={2} required placeholder="Type a text…" className="input w-full" />
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send text"}</button>
        {state && <span className={`text-sm ${state.ok ? "text-emerald-700" : "text-rose-600"}`}>{state.ok ? "Sent" : state.error}</span>}
      </div>
    </form>
  );
}
