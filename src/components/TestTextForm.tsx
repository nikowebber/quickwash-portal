"use client";
import { useActionState } from "react";
import { sendTestText } from "@/lib/textActions";

export function TestTextForm({ defaultTo }: { defaultTo: string }) {
  const [state, action, pending] = useActionState(async (_: unknown, fd: FormData) => sendTestText(fd), null as null | { ok: boolean; error?: string });
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="label flex-1">Send a test text to
        <input name="to" defaultValue={defaultTo} inputMode="tel" className="input mt-1 normal-case" />
      </label>
      <button className="btn-ghost" disabled={pending}>{pending ? "Sending…" : "Send test"}</button>
      {state && <p className={`w-full text-sm ${state.ok ? "text-emerald-700" : "text-rose-600"}`}>{state.ok ? "Sent. Check your phone." : state.error}</p>}
    </form>
  );
}
