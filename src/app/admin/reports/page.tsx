import Link from "next/link";
import { format, parseISO } from "date-fns";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { buildTab, earliestDay, RANGES, resolveRange, TABS, usedMethods, type Card, type Params, type Row, type TabKey } from "@/lib/reports";
import { Icon } from "@/components/Icon";
import { BarChart } from "./BarChart";
import { Filters } from "./Filters";

export const dynamic = "force-dynamic";

const KEEP = ["tab", "range", "from", "to", "view", "online", "type", "emp", "method"] as const;

function href(p: Params, change: Partial<Params>, base = "/admin/reports") {
  const q = new URLSearchParams();
  for (const k of [...KEEP, "card" as const]) {
    const v = k in change ? change[k] : p[k];
    if (v) q.set(k, v);
  }
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

const showDay = (s: string) => format(parseISO(`${s}T12:00:00`), "M/d/yy");

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const tab: TabKey = TABS.some((x) => x.key === p.tab) ? (p.tab as TabKey) : "jobs";
  const [s, earliest, users, methods] = await Promise.all([
    getSettings(),
    earliestDay(),
    db.user.findMany({ where: { OR: [{ active: true }, { jobs: { some: {} } }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    tab === "payments" ? usedMethods() : Promise.resolve(undefined),
  ]);
  const range = resolveRange(p, s.weekStartsOn === 0 ? 0 : 1, earliest);
  const cards = await buildTab(tab, range, p);
  const q = { ...p, tab, view: range.view, range: range.key, ...(range.key === "custom" ? { from: range.from, to: range.to } : { from: "", to: "" }) };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 pt-1">
        <h1 className="page-title mr-auto">Reports</h1>
        <span className="text-sm text-muted">{showDay(range.from)} – {showDay(range.to)}</span>
      </div>

      <nav className="no-scrollbar -mx-3 flex overflow-x-auto border-b border-[#eaeaea] px-3 sm:mx-0 sm:px-0">
        {TABS.map((t) => (
          <Link key={t.key} href={href(q, { tab: t.key, method: "" })} className={`whitespace-nowrap border-b-2 px-4 pb-2.5 pt-1 text-[13px] font-semibold uppercase tracking-wide ${t.key === tab ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="card p-3">
        <Filters
          key={JSON.stringify(q)}
          tab={tab}
          values={{ online: p.online === "1", type: p.type ?? "", emp: p.emp ?? "", view: range.view, range: range.key, from: range.from, to: range.to, method: p.method ?? "" }}
          employees={users.map((u) => ({ key: u.id, label: u.name }))}
          ranges={RANGES.map((r) => ({ key: r.key, label: r.label }))}
          methods={methods}
        />
      </div>

      {cards.map((c, i) => <ReportCard key={c.title} card={c} csv={href({ ...q, card: String(i) }, {}, "/api/reports/csv")} />)}
    </div>
  );
}

function ReportCard({ card, csv }: { card: Card; csv: string }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-4">
        <h2 className="text-lg font-bold tracking-tight text-ink">{card.title}</h2>
        <a href={csv} className="btn-text text-[13px]"><Icon name="download" className="h-4 w-4" /> CSV</a>
      </div>
      {card.charts.length > 0 && (
        <div className={`grid gap-6 px-4 py-3 ${card.charts.length > 1 ? "lg:grid-cols-2" : ""}`}>
          {card.charts.map((ch) => <BarChart key={ch.title} chart={ch} />)}
        </div>
      )}
      {card.totals.length > 0 && (
        <div className="border-t border-[#eaeaea]">
          <div className="bg-[#fafafa] px-4 py-2 text-xs font-medium text-muted">Totals</div>
          <dl className="divide-y divide-slate-100">
            {card.totals.map((t) => (
              <div key={t.label} className={`flex items-baseline justify-between gap-3 px-4 py-2.5 text-[15px] ${t.strong ? "font-semibold" : ""}`}>
                <dt className="text-ink">{t.label}</dt><dd className="tabular-nums text-ink">{t.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {card.table && (
        <details className="group border-t border-[#eaeaea]">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-sm font-semibold text-ink hover:bg-slate-50">
            <Icon name="chevron" className="h-4 w-4 text-muted transition group-open:rotate-90" />
            {card.table.rows.length ? `Show all ${card.table.rows.length} rows` : "No rows"}
          </summary>
          {card.table.rows.length > 0 && (
            <div className="overflow-x-auto border-t border-[#eaeaea]">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b border-[#eaeaea] bg-[#fafafa] text-xs font-medium text-muted">
                  <tr>{card.table.columns.map((c) => <th key={c.key} className={`whitespace-nowrap px-3 py-2 font-medium ${c.align === "right" ? "text-right" : "text-left"}`}>{c.label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {card.table.rows.map((row, i) => <TableRow key={i} row={row} columns={card.table!.columns} />)}
                </tbody>
                {card.table.totals && (
                  <tfoot className="border-t border-[#d4d4d4] bg-[#fafafa] font-semibold"><TableRow row={card.table.totals} columns={card.table.columns} /></tfoot>
                )}
              </table>
            </div>
          )}
        </details>
      )}
      {card.note && <p className="border-t border-[#eaeaea] px-4 py-2.5 text-xs text-muted">{card.note}</p>}
    </section>
  );
}

function TableRow({ row, columns }: { row: Row; columns: { key: string; align?: "right"; money?: boolean }[] }) {
  return (
    <tr className="hover:bg-slate-50">
      {columns.map((c, i) => {
        const v = row[c.key];
        const text = v == null ? "" : c.money && typeof v === "number" ? money(v) : String(v);
        return (
          <td key={c.key} className={`whitespace-nowrap px-3 py-2 ${c.align === "right" ? "text-right tabular-nums" : ""}`}>
            {i === 0 && row._href ? <Link href={row._href} className="font-medium text-ink underline-offset-2 hover:underline">{text}</Link> : text}
          </td>
        );
      })}
    </tr>
  );
}
