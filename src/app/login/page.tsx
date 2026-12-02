"use client";
import { useActionState } from "react";
import { login } from "./actions";
import { Badge, Logo } from "@/components/Logo";

export default function LoginPage() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-navy px-4">
      <form action={action} className="card w-full max-w-sm space-y-4 p-8">
        <div className="text-center">
          <Badge className="mx-auto mb-3 h-20 w-20" /><Logo className="mx-auto h-8" />
          <p className="mt-1 text-sm text-slate-500">Team login</p>
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">Looking to book a detail? <a href="/book" className="font-semibold text-brand">Book online</a></p>
    </main>
  );
}
