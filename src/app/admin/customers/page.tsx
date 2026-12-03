import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { isSettled } from "@/lib/jobs";
import { STAGES, stageOf } from "@/lib/stages";
import { ListPanel } from "@/components/DetailHeader";
import { Icon } from "@/components/Icon";
import { SearchBox } from "@/components/SearchBox";
import { StatusFilter } from "@/components/StatusFilter";
import { TagBadges } from "@/components/Tags";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string; focus?: string }> }) {
  const { q = "", stage = "ALL", focus } = await searchParams;
  const [customers, counts] = await Promise.all([
    db.customer.findMany({
      where: {
        ...(stage !== "ALL" ? { stage } : {}),
        ...(q ? { OR: [
          ...["name", "phone", "email", "address", "company"].map((f) => ({ [f]: { contains: q, mode: "insensitive" as const } })),
          { vehicles: { some: { OR: [{ make: { contains: q, mode: "insensitive" as const } }, { model: { contains: q, mode: "insensitive" as const } }] } } },
        ] } : {}),
      },
      include: { tags: true, jobs: { select: { payments: { select: { amount: true, refunded: true, status: true, paidAt: true } } } } },
      orderBy: { name: "asc" },
    }),
    db.customer.groupBy({ by: ["stage"], _count: true }),
  ]);
  const count = (k: string) => (k === "ALL" ? counts.reduce((s, c) => s + c._count, 0) : counts.find((c) => c.stage === k)?._count ?? 0);
  const tabs = [{ key: "ALL", label: "All" }, ...STAGES].map((s) => ({ key: s.key, label: s.label, count: count(s.key), href: s.key === "ALL" ? "/admin/customers" : `/admin/customers?stage=${s.key}` }));

  return (
    <ListPanel
      title="Customers"
      actions={<SearchBox placeholder="Search name, phone, email, car" defaultValue={q} autoFocus={Boolean(focus)} hidden={stage !== "ALL" ? { stage } : undefined} />}
      filters={<StatusFilter current={stage} tabs={tabs} />}
      head={<><span className="w-10" /><span className="flex-1">Name</span><span className="pr-8">Status</span></>}
    >
      {customers.map((c) => {
        const pays = c.jobs.flatMap((j) => j.payments).filter(isSettled);
        const spent = pays.reduce((s, p) => s + p.amount - p.refunded, 0);
        const first = pays.reduce<Date | null>((m, p) => (!m || p.paidAt < m ? p.paidAt : m), null);
        const st = stageOf(c.stage);
        return (
          <Link key={c.id} href={`/admin/customers/${c.id}`} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
            <Icon name="user" className="h-8 w-8 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1 pl-1">
              <div className="truncate text-[17px] text-ink">{c.name}{c.company ? <span className="text-muted"> · {c.company}</span> : null}</div>
              <div className="truncate text-sm text-muted">{[c.phone, c.email].filter(Boolean).join(" | ") || "No contact info"}</div>
              <div className="text-[13px]"><b className="text-ok">{money(spent)}</b> <span className="text-muted">spent{first ? ` since ${fmtDate(first, "M/d/yy")}` : ""}</span></div>
              {c.tags.length > 0 && <div className="mt-1"><TagBadges tags={c.tags} small /></div>}
            </div>
            <span className={`chip shrink-0 ${st.cls}`}>{st.label}</span>
            <Icon name="chevron" className="h-5 w-5 shrink-0 text-slate-400" />
          </Link>
        );
      })}
      {!customers.length && <p className="px-4 py-10 text-center text-sm text-muted">No results found</p>}
    </ListPanel>
  );
}
