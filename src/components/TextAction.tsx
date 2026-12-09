"use client";
import { useState, useTransition } from "react";
import type { TemplateKey } from "@/lib/messages";
import { sendJobText } from "@/lib/textActions";

/**
 * A "send this text" control. With texting connected (live) it sends straight from the portal after a confirm;
 * otherwise it's the old sms: link that opens the phone's Messages app.
 */
export function TextAction({ live, href, jobId, tkey, body, to, className, children }: {
  live: boolean; href?: string; jobId: string; tkey: TemplateKey; body: string; to: string; className?: string; children: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!live) return href ? <a href={href} className={className}>{children}</a> : null;
  return (
    <>
      <button
        type="button"
        disabled={pending}
        className={`${className ?? ""} text-left disabled:opacity-60`}
        onClick={() => {
          if (!window.confirm(`Text ${to}?\n\n${body}`)) return;
          setNote(null);
          start(async () => {
            const r = await sendJobText(jobId, tkey);
            setNote(r.ok ? { ok: true, text: "Sent" } : { ok: false, text: r.error ?? "Didn't send" });
          });
        }}
      >
        {children}
        {pending && <span className="ml-auto text-xs text-muted">Sending…</span>}
        {!pending && note && <span className={`ml-auto text-xs ${note.ok ? "text-emerald-700" : "text-rose-600"}`}>{note.text}</span>}
      </button>
    </>
  );
}
