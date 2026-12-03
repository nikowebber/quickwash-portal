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
    <div className="card mx-auto max-w-4xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 pb-2 pt-4"><h1 className="mr-auto text-2xl font-bold text-ink">Employees</h1></div>
      <StatusFilter current={show} tabs={[{ key: "enabled", label: "Enabled", href: "/admin/team" }, { key: "disabled", label: "Disabled", href: "/admin/team?show=disabled" }]} />
      {groups.map((g) => (
        <div key={g.label}>
          <div className="flex justify-between border-y border-slate-200 bg-[#f4f5f8] px-4 py-2 text-sm text-muted"><span>{g.label}</span><span>{g.list.length}</span></div>
          {g.list.map((u) => (
            <Link key={u.id} href={`/admin/team/${u.id}`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ background: u.color }}>{u.name.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[17px]">{u.name}</div>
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
  );
}
