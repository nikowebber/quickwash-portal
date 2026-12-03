import Link from "next/link";
import { Icon } from "./Icon";

export type FilterTab = { key: string; label: string; href: string; count?: number };

/** Status filter: tabs on wide screens, a "ALL 68 ▾" dropdown on phones (Urable). */
export function StatusFilter({ tabs, current }: { tabs: FilterTab[]; current: string }) {
  const cur = tabs.find((t) => t.key === current) ?? tabs[0];
  const count = (n?: number) => (n != null ? <span className="ml-1.5 rounded bg-slate-100 px-1.5 text-xs font-normal text-muted">{n}</span> : null);
  return (
    <>
      <details className="group relative px-4 pb-3 md:hidden">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-2 py-1 text-[15px] font-medium uppercase tracking-wide text-ink">
          {cur.label}{count(cur.count)} <Icon name="caret" className="h-4 w-4" />
        </summary>
        <div className="absolute left-4 top-10 z-30 w-60 overflow-hidden rounded-md bg-white shadow-xl ring-1 ring-black/5">
          {tabs.map((t) => (
            <Link key={t.key} href={t.href} className={`flex justify-between border-b border-slate-100 px-4 py-3 text-[15px] last:border-0 hover:bg-slate-50 ${t.key === cur.key ? "font-medium text-brand" : "text-ink"}`}>
              {t.label}{t.count != null && <span className="text-muted">{t.count}</span>}
            </Link>
          ))}
        </div>
      </details>
      <div className="hidden overflow-x-auto px-2 md:flex">
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium uppercase tracking-wide ${t.key === cur.key ? "border-ink text-ink" : "border-transparent text-slate-500 hover:text-ink"}`}>
            {t.label}{count(t.count)}
          </Link>
        ))}
      </div>
    </>
  );
}
