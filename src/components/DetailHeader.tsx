import Link from "next/link";
import { Icon } from "./Icon";

export type Section = { key: string; label: string; href: string; count?: number };

/** Header for a record (job, customer, service…): back, title, actions, then its sections as tabs. */
export function DetailHeader({ title, back, sections, current, actions, sub }: {
  title: React.ReactNode; back: string; sections?: Section[]; current?: string; actions?: React.ReactNode; sub?: React.ReactNode;
}) {
  const cur = sections?.find((s) => s.key === current) ?? sections?.[0];
  return (
    <div className="pt-safe sticky top-0 z-20 -mx-3 mb-4 border-b border-slate-200/80 bg-white/95 backdrop-blur sm:-mx-4 md:top-16 md:-mx-6 md:px-2">
      <div className="flex min-h-14 items-center gap-1 px-1.5 py-1.5 md:min-h-16 md:px-4">
        <Link href={back} className="rounded-full p-2 text-ink hover:bg-slate-100" aria-label="Back"><Icon name="back" className="h-[22px] w-[22px]" /></Link>
        <div className="min-w-0 flex-1 px-1">
          <h1 className="truncate font-display text-[17px] font-bold tracking-tight text-ink md:text-xl">{title}</h1>
          {sub && <div className="truncate text-[13px] text-muted">{sub}</div>}
        </div>
        <div className="flex items-center text-slate-600">{actions}</div>
      </div>
      {sections && sections.length > 1 && (
        <nav className="no-scrollbar -mb-px flex overflow-x-auto px-3 md:px-4">
          {sections.map((s) => (
            <Link key={s.key} href={s.href} className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-sm font-semibold ${s.key === cur?.key ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`}>
              {s.label}{s.count ? <span className={`rounded-full px-1.5 text-[11px] leading-[18px] ${s.key === cur?.key ? "bg-brand/10" : "bg-slate-100"}`}>{s.count}</span> : null}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

/** A page with a title, search/actions, filter tabs and a list card. */
export function ListPanel({ title, actions, filters, head, children }: { title: string; actions?: React.ReactNode; filters?: React.ReactNode; head?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <h1 className="page-title mr-auto">{title}</h1>
        {actions}
      </div>
      {filters}
      <div className="card overflow-hidden">
        {head && <div className="hidden items-center gap-3 border-b border-slate-200/80 bg-slate-50/80 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted md:flex">{head}</div>}
        <div className="divide-y divide-slate-100">{children}</div>
      </div>
    </div>
  );
}
