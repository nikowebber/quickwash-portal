import { fmtDate, fmtTime } from "./format";
import type { CheckItem } from "@/components/JobChecklist";

type Row = { id: string; label: string; indent: number; done: boolean; doneAt: Date | null; doneBy: { name: string } | null };

/** Checklist rows for JobChecklist, with Urable-style "Name · 12/8 9:14 AM" stamps on checked items. */
export const checkItems = (rows: Row[]): CheckItem[] =>
  rows.map((r) => ({
    id: r.id, label: r.label, indent: r.indent, done: r.done,
    stamp: r.done && r.doneAt ? [r.doneBy?.name.split(" ")[0], `${fmtDate(r.doneAt, "M/d")} ${fmtTime(r.doneAt)}`].filter(Boolean).join(" · ") : null,
  }));

export const checklistInclude = { orderBy: { sort: "asc" as const }, include: { doneBy: { select: { name: true } } } };
