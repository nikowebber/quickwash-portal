"use client";
import Link from "next/link";
import { useActionState } from "react";
import { login } from "./actions";
import { Badge, Logo } from "@/components/Logo";

export default function LoginPage() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <main className="theme-mono flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10 font-sans text-ink">
      <div className="mb-8 flex items-center gap-2.5">
        <Badge className="h-9 w-9" />
        <Logo className="h-6" />
      </div>
      <form action={action} className="card w-full max-w-[380px] space-y-5 bg-white p-6 sm:p-8">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 text-sm text-muted">Team login for owners and crew.</p>
        </div>
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required className="input" placeholder="you@quickwashct.com" />
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <label className="label" htmlFor="password">Password</label>
              <Link href="/forgot-password" className="text-[13px] text-muted underline decoration-[var(--line)] underline-offset-4 hover:text-ink">Forgot password?</Link>
            </div>
            <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
          </div>
        </div>
        {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">New to the team? Open the invite link you were sent to create your password.</p>
      <p className="mt-2 text-center text-sm text-muted">
        Looking to book a detail?{" "}
        <a href="/book" className="font-medium text-ink underline decoration-[var(--line)] underline-offset-4 hover:decoration-ink">Book online</a>
      </p>
    </main>
  );
}
