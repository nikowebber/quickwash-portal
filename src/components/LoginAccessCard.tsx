"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendEmployeeLink } from "@/app/admin/actions";
import { Icon } from "./Icon";

const SUBJECT = "You've been added to the Quickwash Portal";

/**
 * Employee page card: shows whether they've created their password, and makes a one-time
 * invite link (or reset link). Emails it when email is set up; otherwise it's copied by hand.
 */
export function LoginAccessCard({ userId, name, email, pending, active, emailOn, notice, lastLink }: {
  userId: string; name: string; email: string; pending: boolean; active: boolean; emailOn: boolean;
  notice?: string; lastLink?: string | null;
}) {
  const first = name.split(" ")[0];
  const router = useRouter();
  const [busy, start] = useTransition();
  const [result, setResult] = useState<{ url: string; emailed: boolean; emailError: string | null } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const make = () => {
    setError(""); setCopied(false);
    start(async () => {
      const r = await sendEmployeeLink(userId);
      if ("error" in r && r.error) { setError(r.error); return; }
      if ("url" in r) setResult({ url: r.url, emailed: r.emailed, emailError: r.emailError });
      router.refresh();
    });
  };
  const copy = async () => {
    if (!result) return;
    try { await navigator.clipboard.writeText(result.url); setCopied(true); } catch { setCopied(false); }
  };
  const body = result && (pending
    ? `Hi ${first},\n\nYou've been added to the Quickwash Portal. Tap this link to create your password (it works once and expires in 7 days):\n\n${result.url}\n\nAfter that, sign in with this email address.`
    : `Hi ${first},\n\nHere's a link to choose a new password for the Quickwash Portal (it works once and expires in 1 hour):\n\n${result.url}`);
  const mailto = result ? `mailto:${email}?subject=${encodeURIComponent(pending ? SUBJECT : "Reset your Quickwash Portal password")}&body=${encodeURIComponent(body ?? "")}` : "";
  const button = pending ? (emailOn ? "Email invite" : "Create invite link") : (emailOn ? "Email password reset link" : "Create password reset link");

  return (
    <section className={`card ${notice === "new" && !result ? "border-[#a1a1a1] ring-4 ring-black/[0.04]" : ""}`}>
      <div className="flex items-center gap-2 px-4 pb-2 pt-3.5">
        <h2 className="h-card flex-1">Login</h2>
        {pending
          ? <span className="chip bg-amber-50 text-amber-800">Invite pending</span>
          : <span className="chip bg-emerald-50 text-emerald-700">Password set</span>}
      </div>
      <div className="space-y-3 px-4 pb-4 text-[15px]">
        {notice === "sent" && !result && <p className="rounded-md bg-ok/10 px-3 py-2 text-sm font-medium text-ok">Invite emailed to {email}.</p>}
        {notice === "failed" && !result && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">The invite email didn&apos;t go through. Use the button below to try again or copy the link.</p>}
        <p className="text-muted">
          {pending
            ? `${first} creates their own password from a one-time invite link${lastLink ? ` (last link made ${lastLink})` : ""}. It expires in 7 days; making a new one cancels the old one.`
            : `${first} signs in with ${email}. If they forget their password, they can tap "Forgot password?" on the sign-in page, or you can make them a reset link here.`}
        </p>
        {!active && <p className="text-sm text-muted">Turn on &quot;Enabled (can log in)&quot; to send a link.</p>}
        {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        {result && (
          <div className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50 p-3">
            {result.emailed
              ? <p className="text-sm font-medium text-ok">Emailed to {email}. You can also copy the link below.</p>
              : result.emailError
                ? <p className="text-sm text-rose-700">The email didn&apos;t go through: {result.emailError} Copy the link and send it yourself.</p>
                : <p className="text-sm text-muted">Copy this link and send it to {first} (email or text).</p>}
            <input readOnly value={result.url} onFocus={(e) => e.currentTarget.select()} className="input w-full bg-white font-mono text-[13px]" aria-label="Invite link" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={copy} className="btn-primary"><Icon name="copy" className="h-4 w-4" /> {copied ? "Copied" : pending ? "Copy invite link" : "Copy reset link"}</button>
              <a href={mailto} className="btn-ghost"><Icon name="send" className="h-4 w-4" /> Open in my email</a>
            </div>
          </div>
        )}
        {active && (
          <button type="button" onClick={make} disabled={busy} className={result ? "btn-ghost" : "btn-primary"}>
            <Icon name={emailOn ? "send" : "link"} className="h-4 w-4" /> {busy ? "Working…" : result ? "Make a new link" : button}
          </button>
        )}
      </div>
    </section>
  );
}
