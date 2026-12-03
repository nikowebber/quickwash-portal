import Link from "next/link";
import { db } from "@/lib/db";
import { Icon } from "@/components/Icon";
import { StatusFilter } from "@/components/StatusFilter";

export const dynamic = "force-dynamic";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "enabled" } = await searchParams;
  const users = await db.user.findMany({ where: { active: show !== "disabled" }, orderBy: [{ name: "asc" }], include: { _count: { select: { jobs: true } } } });
  const groups = [
    { label: "Admin", list: users.filter((u) => u.role === "OWNER") },
    { label: "Crew", list: users.filter((u) => u.role === "WORKER") },
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <div className="flex items-center gap-2 pt-1"><h1 className="page-title mr-auto">Employees</h1><Link href="/admin/team/new" className="btn-ghost"><Icon name="plus" className="h-4 w-4" /> Employee</Link></div>
      <StatusFilter current={show} tabs={[{ key: "enabled", label: "Enabled", href: "/admin/team" }, { key: "disabled", label: "Disabled", href: "/admin/team?show=disabled" }]} />
      <div className="card overflow-hidden">
      {groups.map((g) => (
        <div key={g.label}>
          <div className="flex justify-between border-b border-slate-200/80 bg-slate-50/80 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted"><span>{g.label}</span><span>{g.list.length}</span></div>
          {g.list.map((u) => (
            <Link key={u.id} href={`/admin/team/${u.id}`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ background: u.color }}>{u.name.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{u.name}</div>
                <div className="truncate text-sm text-muted">{[u.phone, u.email].filter(Boolean).join(" | ")}</div>
              </div>
              <span className="hidden text-sm text-muted sm:block">{u._count.jobs} jobs</span>
              <Icon name="chevron" className="h-5 w-5 text-slate-400" />
            </Link>
          ))}
          {!g.list.length && <p className="px-4 py-3 text-sm text-muted">None</p>}
        </div>
      ))}
      </div>
    </div>
  );
}
