"use client";
import { useActionState } from "react";
import { setPasswordFromLink } from "./actions";
import { AuthError } from "@/components/AuthShell";

export function SetPasswordForm({ token, email, title, intro, button }: { token: string; email: string; title: string; intro: string; button: string }) {
  const [error, action, pending] = useActionState(setPasswordFromLink, null);
  return (
    <form action={action} className="card w-full max-w-[380px] space-y-5 bg-white p-6 sm:p-8">
      <input type="hidden" name="token" value={token} />
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted">{intro}</p>
      </div>
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Email (you sign in with this)</label>
          <input id="email" name="username" type="email" autoComplete="username" value={email} readOnly className="input bg-slate-50 text-muted" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="input" autoFocus />
          <p className="mt-1.5 text-xs text-muted">At least 8 characters.</p>
        </div>
        <div>
          <label className="label" htmlFor="confirm">Type it again</label>
          <input id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" className="input" />
        </div>
      </div>
      {error && <AuthError>{error}</AuthError>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Saving…" : button}</button>
    </form>
  );
}
