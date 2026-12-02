import type { JobStatus } from "@prisma/client";

const STEPS: { key: JobStatus; label: string; on: string }[] = [
  { key: "QUOTE", label: "Quote", on: "bg-slate-400" },
  { key: "SCHEDULED", label: "Scheduled", on: "bg-brand" },
  { key: "IN_PROGRESS", label: "In Progress", on: "bg-gold !text-ink" },
  { key: "COMPLETED", label: "Completed", on: "bg-ok" },
];

export function StatusStepper({ status }: { status: JobStatus }) {
  const idx = STEPS.findIndex((s) => s.key === status);
  if (status === "CANCELED")
    return <div className="rounded-md bg-rose-100 py-2 text-center text-sm font-semibold text-rose-700">Canceled</div>;
  return (
    <div className="flex gap-1">
      {STEPS.map((s, i) => (
        <div
          key={s.key}
          className={`flex-1 py-1.5 text-center text-xs font-semibold text-white first:rounded-l-md last:rounded-r-md ${
            i <= idx ? s.on : "bg-slate-200 !text-slate-400"
          }`}
          style={{ clipPath: i < STEPS.length - 1 ? "polygon(0 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 0 100%)" : undefined }}
        >
          {s.label}
        </div>
      ))}
    </div>
  );
}
