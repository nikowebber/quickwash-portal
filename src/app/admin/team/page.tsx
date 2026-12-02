import Link from "next/link";
import { db } from "@/lib/db";
import { saveUser } from "../actions";
import type { User } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  const users = await db.user.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }], include: { _count: { select: { jobs: true } } } });
  const editing = users.find((u) => u.id === edit);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="hidden text-2xl font-bold text-ink md:block">Team</h1>
        <Link href="/admin/team?edit=new" className="btn-primary">+ Team member</Link>
      </div>
      {edit && (
        <section className="card p-5">
          <h2 className="mb-3 font-bold text-ink">{editing ? `Edit ${editing.name}` : "New team member"}</h2>
          <UserForm u={editing} />
        </section>
      )}
      <div className="card overflow-hidden">
        {users.map((u) => (
          <Link key={u.id} href={`/admin/team?edit=${u.id}`} className={`flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50 ${u.active ? "" : "opacity-50"}`}>
            <span className="h-3 w-3 rounded-full" style={{ background: u.color }} />
            <span className="flex-1"><span className="font-semibold text-ink">{u.name}</span> <span className="text-sm text-slate-500">{u.email}</span></span>
            <span className="text-sm text-slate-500">{u._count.jobs} jobs</span>
            {u.payRate > 0 && <span className="chip bg-emerald-50 text-emerald-700">{u.payRate}% pay</span>}
            <span className={`chip ${u.role === "OWNER" ? "bg-gold/30 text-ink" : "bg-brand/15 text-ink"}`}>{u.role === "OWNER" ? "Admin" : "Worker"}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function UserForm({ u }: { u?: User }) {
  return (
    <form action={saveUser} className="grid gap-3 sm:grid-cols-3">
      {u && <input type="hidden" name="id" value={u.id} />}
      <div><label className="label">Name</label><input name="name" defaultValue={u?.name} required className="input" /></div>
      <div><label className="label">Email (login)</label><input name="email" type="email" defaultValue={u?.email} required className="input" /></div>
      <div><label className="label">Phone</label><input name="phone" defaultValue={u?.phone ?? ""} className="input" /></div>
      <div><label className="label">{u ? "New password (optional)" : "Password"}</label><input name="password" type="password" required={!u} minLength={6} className="input" autoComplete="new-password" /></div>
      <div><label className="label">Role</label><select name="role" defaultValue={u?.role ?? "WORKER"} className="input"><option value="WORKER">Worker</option><option value="OWNER">Admin</option></select></div>
      <div><label className="label">Pay (% of job)</label><input name="payRate" type="number" min={0} max={100} defaultValue={u?.payRate ?? 0} className="input" /></div>
      <div><label className="label">Calendar color</label><input name="color" type="color" defaultValue={u?.color ?? "#6EC1E4"} className="input h-10 p-1" /></div>
      <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={u?.active ?? true} /> Active (can log in)</label>
      <div className="flex gap-2 sm:col-span-3"><button className="btn-primary">Save</button><Link href="/admin/team" className="btn-ghost">Cancel</Link></div>
    </form>
  );
}
