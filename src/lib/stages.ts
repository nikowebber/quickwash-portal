export const STAGES = [
  { key: "LEAD", label: "Lead", cls: "bg-[#eb445a] text-white" },
  { key: "NEW", label: "New", cls: "bg-[#7ea7f5] text-white" },
  { key: "CONTACTED", label: "Contacted", cls: "bg-warn text-ink" },
  { key: "EXISTING", label: "Existing", cls: "bg-ok text-white" },
] as const;
export const stageOf = (k: string) => STAGES.find((s) => s.key === k) ?? STAGES[1];
