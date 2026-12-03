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
    >
      {customers.map((c) => {
        const pays = c.jobs.flatMap((j) => j.payments).filter(isSettled);
        const spent = pays.reduce((s, p) => s + p.amount - p.refunded, 0);
        const first = pays.reduce<Date | null>((m, p) => (!m || p.paidAt < m ? p.paidAt : m), null);
        const st = stageOf(c.stage);
        return (
          <Link key={c.id} href={`/admin/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy/5 text-sm font-bold text-navy">{initials(c.name)}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold text-ink">{c.name}{c.company ? <span className="font-normal text-muted"> · {c.company}</span> : null}</div>
              <div className="truncate text-[13px] text-muted">{[c.phone, c.email].filter(Boolean).join(" · ") || "No contact info"}</div>
              {(spent > 0 || c.tags.length > 0) && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                  {spent > 0 && <span><b className="font-semibold text-ink">{money(spent)}</b> spent{first ? ` since ${fmtDate(first, "MMM yyyy")}` : ""}</span>}
                  {c.tags.length > 0 && <TagBadges tags={c.tags} small />}
                </div>
              )}
            </div>
            <span className={`chip shrink-0 ${st.cls}`}><span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />{st.label}</span>
            <Icon name="chevron" className="hidden h-4 w-4 shrink-0 text-slate-300 sm:block" />
          </Link>
        );
      })}
      {!customers.length && <p className="px-4 py-12 text-center text-sm text-muted">No customers match.</p>}
    </ListPanel>
  );
}

function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase() || "?";
}
