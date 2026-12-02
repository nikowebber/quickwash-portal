"use client";
import { useActionState } from "react";
import { createFirstAdmin } from "./actions";
import { Badge, Logo } from "@/components/Logo";

export function SetupForm() {
  const [error, action, pending] = useActionState(createFirstAdmin, null);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-navy px-4">
      <form action={action} className="card w-full max-w-sm space-y-4 p-8">
        <div className="text-center">
          <Badge className="mx-auto mb-3 h-20 w-20" /><Logo className="mx-auto h-8" />
          <p className="mt-1 text-sm text-slate-500">Welcome! Create your admin login.</p>
        </div>
        <div><label className="label" htmlFor="name">Your name</label><input id="name" name="name" required className="input" autoComplete="name" /></div>
        <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required className="input" autoComplete="email" /></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" minLength={8} required className="input" autoComplete="new-password" /></div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Setting up…" : "Create admin & load services"}</button>
      </form>
    </main>
  );
}
