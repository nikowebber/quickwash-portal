import Link from "next/link";
import { Icon } from "./Icon";

export type Section = { key: string; label: string; href: string; count?: number };

/**
 * Blue page header for a record (job, customer, service…): back arrow and title, then its sections.
 * Phones get Urable's "OVERVIEW ▾" dropdown; wider screens get tabs.
 */
export function DetailHeader({ title, back, sections, current, actions, sub }: {
  title: React.ReactNode; back: string; sections?: Section[]; current?: string; actions?: React.ReactNode; sub?: React.ReactNode;
}) {
  const cur = sections?.find((s) => s.key === current) ?? sections?.[0];
  return (
    <div className="pt-safe sticky top-0 z-20 -mx-2 mb-3 bg-brand text-white shadow-[0_2px_4px_rgba(0,0,0,0.15)] sm:-mx-3 md:static md:-mx-4 md:shadow-none">
      <div className="flex min-h-14 items-center gap-1 px-2 py-1 md:px-4">
        <Link href={back} className="rounded-full p-2 hover:bg-white/15" aria-label="Back"><Icon name="back" className="h-6 w-6" /></Link>
        <div className="min-w-0 flex-1 px-1">
          <h1 className="truncate text-lg font-medium md:text-xl">{title}</h1>
          {sub && <div className="truncate text-sm text-white/80">{sub}</div>}
        </div>
        {actions}
      </div>
      {sections && sections.length > 1 && (
        <>
          <details className="group relative px-2 pb-2 md:hidden">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded px-2 py-1.5 text-sm font-medium uppercase tracking-wide hover:bg-white/10">
              {cur?.label}{cur?.count ? ` (${cur.count})` : ""} <Icon name="caret" className="h-4 w-4" />
            </summary>
            <div className="absolute left-2 top-11 z-50 w-56 overflow-hidden rounded-md bg-white text-ink shadow-xl ring-1 ring-black/5">
              {sections.map((s) => (
                <Link key={s.key} href={s.href} className={`flex justify-between border-b border-slate-100 px-4 py-3 text-[15px] last:border-0 hover:bg-slate-50 ${s.key === cur?.key ? "font-medium text-brand" : ""}`}>
                  {s.label}{s.count ? <span className="text-muted">{s.count}</span> : null}
                </Link>
              ))}
            </div>
          </details>
          <nav className="hidden overflow-x-auto px-2 md:flex">
            {sections.map((s) => (
              <Link key={s.key} href={s.href} className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium uppercase tracking-wide ${s.key === cur?.key ? "border-white" : "border-transparent text-white/70 hover:text-white"}`}>
                {s.label}{s.count ? <span className="ml-1.5 rounded bg-white/20 px-1.5 text-xs">{s.count}</span> : null}
              </Link>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}

/** White list panel with a title row, like Urable's Jobs / Customers pages. */
export function ListPanel({ title, actions, filters, head, children }: { title: string; actions?: React.ReactNode; filters?: React.ReactNode; head?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 pb-2 pt-4">
        <h1 className="mr-auto text-2xl font-bold text-ink">{title}</h1>
        {actions}
      </div>
      {filters}
      {head && <div className="flex items-center gap-3 border-y border-slate-200 bg-[#f4f5f8] px-4 py-2.5 text-sm text-muted">{head}</div>}
      <div>{children}</div>
    </div>
  );
}
