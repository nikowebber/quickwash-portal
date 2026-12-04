"use client";
import { useActionState } from "react";
import { createFirstAdmin } from "./actions";
import { Badge, Logo } from "@/components/Logo";

export function SetupForm() {
  const [error, action, pending] = useActionState(createFirstAdmin, null);
  return (
    <main className="theme-mono flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10 font-sans text-ink">
      <div className="mb-8 flex items-center gap-2.5">
        <Badge className="h-9 w-9" />
        <Logo className="h-6" />
      </div>
      <form action={action} className="card w-full max-w-[380px] space-y-5 bg-white p-6 sm:p-8">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Set up your portal</h1>
          <p className="mt-1 text-sm text-muted">Create the owner login. Your services load automatically.</p>
        </div>
        <div className="space-y-4">
          <div><label className="label" htmlFor="name">Your name</label><input id="name" name="name" required className="input" autoComplete="name" /></div>
          <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required className="input" autoComplete="email" /></div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" minLength={8} required className="input" autoComplete="new-password" />
            <p className="mt-1.5 text-xs text-muted">At least 8 characters.</p>
          </div>
        </div>
        {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Setting up…" : "Create owner account"}</button>
      </form>
    </main>
  );
}
