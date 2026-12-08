import Link from "next/link";
import { format, parseISO } from "date-fns";
import { money } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { buildReport, earliestDay, PAYMENT_STATUS, RANGES, REPORTS, resolveRange, usedMethods, type Params, type ReportKey, type Row } from "@/lib/reports";
import { StatusFilter } from "@/components/StatusFilter";
import { Icon } from "@/components/Icon";
import { BarChart } from "./BarChart";

export const dynamic = "force-dynamic";

const KEEP = ["r", "range", "from", "to", "group", "source", "type", "method", "status"] as const;

/** Link to this page with some params changed (empty string = remove). */
function href(p: Params, change: Partial<Params>, base = "/admin/reports") {
  const q = new URLSearchParams();
  for (const k of KEEP) {
    const v = k in change ? change[k] : p[k];
    if (v) q.set(k, v);
  }
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

const showDay = (s: string) => format(parseISO(`${s}T12:00:00`), "MMM d, yyyy");

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const key: ReportKey = REPORTS.some((x) => x.key === p.r) ? (p.r as ReportKey) : "completed";
  const [s, earliest, methods] = await Promise.all([getSettings(), earliestDay(), key === "payments" ? usedMethods() : Promise.resolve([])]);
  const w = (s.weekStartsOn === 0 ? 0 : 1) as 0 | 1;
  const range = resolveRange(p, w, earliest);
  const rep = await buildReport(key, range, p, w);
  const ranges = RANGES.filter((x) => x.key !== "next_30" || key === "pipeline");

  const pill = (label: string, on: boolean, to: string) => (
    <Link key={label} href={to} className={`shrink-0 rounded-full border px-3 py-1 text-[13px] font-medium transition ${on ? "border-ink bg-ink text-white" : "border-[#eaeaea] bg-white text-[#6f6f6f] hover:border-[#d4d4d4] hover:text-ink"}`}>{label}</Link>
  );
  const pills = (title: string, items: { key: string; label: string }[], cur: string, param: keyof Params) => (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-xs font-medium text-muted">{title}</span>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">{items.map((it) => pill(it.label, cur === it.key, href(p, { [param]: it.key === "all" ? "" : it.key })))}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <div className="mr-auto">
          <h1 className="page-title">Reports</h1>
          <p className="text-sm text-muted">{showDay(range.from)} – {showDay(range.to)}</p>
        </div>
        <a href={href(p, { r: key }, "/api/reports/csv")} className="btn-ghost"><Icon name="download" className="h-4 w-4" /> Export CSV</a>
      </div>

      <StatusFilter current={key} tabs={REPORTS.map((x) => ({ key: x.key, label: x.label, href: href(p, { r: x.key }) }))} />

      <div className="card space-y-3 p-3">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {ranges.map((x) => pill(x.label, range.key === x.key, x.key === "custom" ? href(p, { range: "custom", from: range.from, to: range.to }) : href(p, { range: x.key, from: "", to: "" })))}
        </div>
        {range.key === "custom" && (
          <form action="/admin/reports" className="flex flex-wrap items-end gap-2">
            {KEEP.filter((k) => !["range", "from", "to"].includes(k)).map((k) => p[k] ? <input key={k} type="hidden" name={k} value={p[k]} /> : null)}
            <input type="hidden" name="range" value="custom" />
            <label className="text-xs font-medium text-muted">From<input type="date" name="from" defaultValue={range.from} className="input mt-1 py-1.5" /></label>
            <label className="text-xs font-medium text-muted">To<input type="date" name="to" defaultValue={range.to} className="input mt-1 py-1.5" /></label>
            <button className="btn-primary py-2">Apply</button>
          </form>
        )}
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {key !== "payments" && pills("Booked", [{ key: "all", label: "All" }, { key: "online", label: "Online bookings" }], p.source === "online" ? "online" : "all", "source")}
          {key !== "payments" && pills("Type", [{ key: "all", label: "All" }, { key: "field", label: "Field" }, { key: "shop", label: "Shop" }], p.type === "field" || p.type === "shop" ? p.type : "all", "type")}
          {key === "payments" && pills("Method", [{ key: "all", label: "All" }, ...methods], p.method || "all", "method")}
          {key === "payments" && pills("Status", [{ key: "all", label: "All" }, ...Object.entries(PAYMENT_STATUS).map(([k, label]) => ({ key: k, label }))], p.status || "all", "status")}
          {rep.chart && pills("Group by", [{ key: "day", label: "Day" }, { key: "week", label: "Week" }, { key: "month", label: "Month" }], range.group, "group")}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {rep.tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <div className="text-[13px] font-medium text-muted">{t.label}</div>
            <div className="mt-1 truncate text-xl font-bold tracking-tight text-ink sm:text-2xl">{t.value}</div>
            {t.sub && <div className="mt-0.5 text-xs text-muted">{t.sub}</div>}
          </div>
        ))}
      </div>

      {(rep.chart || rep.breakdown) && (
        <div className={`grid gap-3 ${rep.chart && rep.breakdown ? "lg:grid-cols-[2fr_1fr]" : ""}`}>
          {rep.chart && (
            <section className="card p-4">
              <h2 className="h-card mb-2">{rep.chart.title}</h2>
              <BarChart bars={rep.chart.bars} isMoney={rep.chart.money} />
            </section>
          )}
          {rep.breakdown && (
            <section className="card p-4">
              <h2 className="h-card mb-3">{rep.breakdown.title}</h2>
              <Breakdown items={rep.breakdown.items} isMoney={rep.breakdown.money} />
            </section>
          )}
        </div>
      )}

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-[#eaeaea] bg-[#fafafa] text-xs font-medium text-muted">
              <tr>{rep.columns.map((c) => <th key={c.key} className={`whitespace-nowrap px-3 py-2 font-medium ${c.align === "right" ? "text-right" : "text-left"}`}>{c.label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rep.rows.map((row, i) => <TableRow key={i} row={row} columns={rep.columns} />)}
              {!rep.rows.length && <tr><td colSpan={rep.columns.length} className="px-4 py-10 text-center text-muted">Nothing in this range</td></tr>}
            </tbody>
            {rep.totals && rep.rows.length > 0 && (
              <tfoot className="border-t border-[#d4d4d4] bg-[#fafafa] font-semibold">
                <TableRow row={rep.totals} columns={rep.columns} />
              </tfoot>
            )}
          </table>
        </div>
      </section>
      {rep.note && <p className="px-1 text-xs text-muted">{rep.note}</p>}
    </div>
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

function Breakdown({ items, isMoney }: { items: { label: string; value: number; sub?: string }[]; isMoney: boolean }) {
  const max = Math.max(1, ...items.map((x) => x.value));
  if (!items.length) return <p className="py-6 text-center text-sm text-muted">Nothing in this range</p>;
  return (
    <ul className="space-y-3">
      {items.map((x) => (
        <li key={x.label} title={`${x.label}: ${isMoney ? money(x.value) : x.value}`}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate font-medium text-ink">{x.label}</span>
            <span className="shrink-0 tabular-nums text-ink">{isMoney ? money(x.value) : x.value}{x.sub && <span className="ml-1.5 text-xs text-muted">{x.sub}</span>}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-[#2f6fd6]" style={{ width: `${(x.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
