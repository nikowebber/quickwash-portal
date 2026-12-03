export const STAGES = [
  { key: "LEAD", label: "Lead", cls: "bg-rose-50 text-rose-700", dot: "bg-rose-500" },
  { key: "NEW", label: "New", cls: "bg-sky-50 text-sky-700", dot: "bg-sky-500" },
  { key: "CONTACTED", label: "Contacted", cls: "bg-amber-50 text-amber-800", dot: "bg-amber-400" },
  { key: "EXISTING", label: "Existing", cls: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
] as const;
export const stageOf = (k: string) => STAGES.find((s) => s.key === k) ?? STAGES[1];
