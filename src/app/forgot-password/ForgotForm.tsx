"use client";
import { useActionState } from "react";
import { requestReset } from "@/app/invite/actions";
import { AuthError } from "@/components/AuthShell";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestReset, null);
  if (state?.sent)
    return (
      <div className="card w-full max-w-[380px] space-y-3 bg-white p-6 sm:p-8">
        <h1 className="text-xl font-semibold tracking-tight">Check your email</h1>
        <p className="text-sm text-muted">If that email has a Quickwash Portal login, a link to choose a new password is on its way. It works for 1 hour. Check your spam folder if you don&apos;t see it in a few minutes.</p>
      </div>
    );
  return (
    <form action={action} className="card w-full max-w-[380px] space-y-5 bg-white p-6 sm:p-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Forgot your password?</h1>
        <p className="mt-1 text-sm text-muted">Enter the email you sign in with and we&apos;ll email you a link to choose a new one.</p>
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" placeholder="you@quickwashct.com" />
      </div>
      {state?.error && <AuthError>{state.error}</AuthError>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Sending…" : "Email me a link"}</button>
    </form>
  );
}
