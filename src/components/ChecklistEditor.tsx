"use client";
import { useState } from "react";
import { Icon } from "./Icon";
import type { ChecklistLine } from "@/lib/checklist";
import { checklistText } from "@/lib/checklist";

type Row = ChecklistLine & { key: string };
let seq = 0;
const k = () => `r${++seq}`;
const withKeys = (lines: ChecklistLine[]) => lines.map((l) => ({ ...l, key: k() }));

/**
 * Edit a checklist in place: rename, add, remove, move up/down, and make a line a sub-item (indent).
 * Posts the list in a hidden field `name`: JSON lines (with ids, so checked items stay checked),
 * or the plain-text format ("- " = sub-item) when `format="text"` for Preferences.
 */
export function ChecklistEditor({ name, initial, defaults, format = "json" }: { name: string; initial: ChecklistLine[]; defaults?: ChecklistLine[]; format?: "json" | "text" }) {
  const [rows, setRows] = useState<Row[]>(() => withKeys(initial));
  const [focus, setFocus] = useState<string | null>(null);
  const set = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, d: number) => setRows((rs) => {
    const j = i + d;
    if (j < 0 || j >= rs.length) return rs;
    const next = [...rs];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const addAfter = (i: number, indent = 0) => {
    const row = { key: k(), label: "", indent };
    setRows((rs) => [...rs.slice(0, i + 1), row, ...rs.slice(i + 1)]);
    setFocus(row.key);
  };
  const clean = rows.filter((r) => r.label.trim()).map(({ id, label, indent }, i) => ({ id, label: label.trim(), indent: i === 0 ? 0 : indent }));
  const value = format === "text" ? checklistText(clean) : JSON.stringify(clean);

  return (
    <div>
      <input type="hidden" name={name} value={value} />
      <ul className="divide-y divide-slate-100 rounded-md border border-[#e2e2e2]">
        {rows.map((r, i) => (
          <li key={r.key} className={`flex items-center gap-1 py-1 pr-1 ${r.indent ? "pl-7" : "pl-1"}`}>
            <button
              type="button"
              onClick={() => set(r.key, { indent: r.indent ? 0 : 1 })}
              disabled={i === 0 && !r.indent}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#52525b] hover:bg-slate-100 disabled:opacity-30"
              aria-label={r.indent ? `Make "${r.label}" a main item` : `Make "${r.label}" a sub-item`}
              title={r.indent ? "Make main item" : "Make sub-item"}
            >
              <span aria-hidden className="text-base leading-none">{r.indent ? "←" : "↳"}</span>
            </button>
            <input
              value={r.label}
              autoFocus={focus === r.key}
              onChange={(e) => set(r.key, { label: e.target.value.slice(0, 200) })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addAfter(i, r.indent); } }}
              placeholder={r.indent ? "Sub-item" : "Item"}
              aria-label={`Checklist item ${i + 1}`}
              className={`w-0 min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 py-1.5 text-base outline-none focus:border-[#a1a1a1] focus:bg-white sm:text-[15px] ${r.indent ? "" : "font-semibold"}`}
            />
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="h-8 w-7 shrink-0 rounded text-[#52525b] hover:bg-slate-100 disabled:opacity-30" aria-label={`Move "${r.label}" up`}>↑</button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} className="h-8 w-7 shrink-0 rounded text-[#52525b] hover:bg-slate-100 disabled:opacity-30" aria-label={`Move "${r.label}" down`}>↓</button>
            <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#52525b] hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove "${r.label}"`}>
              <Icon name="close" className="h-4 w-4" />
            </button>
          </li>
        ))}
        {!rows.length && <li className="px-3 py-3 text-sm text-muted">No items. This job won&apos;t have an equipment checklist.</li>}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={() => addAfter(rows.length - 1)} className="btn-text"><Icon name="plus" className="h-4 w-4" /> Add item</button>
        {defaults && <button type="button" onClick={() => setRows(withKeys(defaults))} className="btn-text text-muted">Reset to default list</button>}
        <span className="ml-auto text-xs text-muted">{clean.length} item{clean.length === 1 ? "" : "s"} · ↳ makes a sub-item</span>
      </div>
    </div>
  );
}
