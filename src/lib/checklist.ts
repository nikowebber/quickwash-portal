/**
 * Equipment checklist helpers. The default list lives in Settings.defaultChecklist as plain text,
 * one item per line, with sub-items starting with "-" (like the wall sheet: the cords under "Extension cords").
 */
export type ChecklistLine = { id?: string; label: string; indent: number };

export function parseChecklist(text: string): ChecklistLine[] {
  return text
    .split("\n")
    .map((raw) => {
      const sub = /^\s*-\s*/.test(raw) || /^\s{2,}\S/.test(raw);
      return { label: raw.replace(/^\s*-?\s*/, "").trim().slice(0, 200), indent: sub ? 1 : 0 };
    })
    .filter((l) => l.label);
}

export function checklistText(lines: ChecklistLine[]): string {
  return lines.filter((l) => l.label.trim()).map((l) => `${l.indent ? "- " : ""}${l.label.trim()}`).join("\n");
}

/** Lines posted by the ChecklistEditor (JSON). Returns null when the form didn't send a list. */
export function postedChecklist(raw: FormDataEntryValue | null): ChecklistLine[] | null {
  if (raw == null) return null;
  try {
    const v = JSON.parse(String(raw));
    if (!Array.isArray(v)) return null;
    return v
      .map((x) => ({ id: typeof x?.id === "string" ? x.id : undefined, label: String(x?.label ?? "").trim().slice(0, 200), indent: x?.indent ? 1 : 0 }))
      .filter((x) => x.label);
  } catch {
    return null;
  }
}

/** Rows for prisma `checklist: { create: ... }`. A first line can't be a sub-item. */
export const checklistRows = (lines: ChecklistLine[]) =>
  lines.map((l, sort) => ({ label: l.label, indent: sort === 0 ? 0 : l.indent, sort }));

export const checklistLeft = (items: { done: boolean }[]) => items.filter((i) => !i.done).length;

export const checklistBlockMessage = (left: number) =>
  `The equipment checklist is required: check off ${left === 1 ? "the last item" : `the ${left} items left`} before completing this job.`;
