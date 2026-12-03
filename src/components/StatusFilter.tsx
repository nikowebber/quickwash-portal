import Link from "next/link";

export type FilterTab = { key: string; label: string; href: string; count?: number };

/** Filter pills that scroll sideways on phones. */
export function StatusFilter({ tabs, current }: { tabs: FilterTab[]; current: string }) {
  const cur = tabs.find((t) => t.key === current) ?? tabs[0];
  return (
    <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:px-0">
      {tabs.map((t) => {
        const on = t.key === cur.key;
        return (
          <Link key={t.key} href={t.href} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${on ? "border-ink bg-ink text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-ink"}`}>
            {t.label}{t.count != null && <span className={`text-xs ${on ? "text-white/70" : "text-muted"}`}>{t.count}</span>}
          </Link>
        );
      })}
    </div>
  );
}
