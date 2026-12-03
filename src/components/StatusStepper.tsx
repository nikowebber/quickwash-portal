import type { JobStatus } from "@prisma/client";

const STEPS: { key: JobStatus; label: string; on: string }[] = [
  { key: "QUOTE", label: "Quote", on: "bg-muted text-white" },
  { key: "SCHEDULED", label: "Scheduled", on: "bg-brand text-white" },
  { key: "IN_PROGRESS", label: "In Progress", on: "bg-warn text-ink" },
  { key: "COMPLETED", label: "Completed", on: "bg-ok text-white" },
];

/** Urable's colored status arrows. With `action`, tapping a step moves the job to it. */
export function StatusStepper({ status, id, action }: { status: JobStatus; id?: string; action?: (fd: FormData) => Promise<void> }) {
  if (status === "CANCELED")
    return <div className="rounded-full bg-rose-500 py-1.5 text-center text-sm font-medium text-white">Canceled</div>;
  const idx = STEPS.findIndex((s) => s.key === status);
  return (
    <div className="flex">
      {STEPS.map((s, i) => {
        const cls = `relative -ml-1 flex-1 py-1.5 text-center text-[13px] font-medium first:ml-0 first:rounded-l-full last:rounded-r-full sm:text-sm ${s.on} ${i === idx ? "z-10 font-bold" : ""}`;
        const style = {
          clipPath: i === 0 ? "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)"
            : i < STEPS.length - 1 ? "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%, 10px 50%)"
            : "polygon(0 0, 100% 0, 100% 100%, 0 100%, 10px 50%)",
        };
        const label = <>{i === idx && "✓ "}{s.label}</>;
        if (!action || !id) return <div key={s.key} className={cls} style={style}>{label}</div>;
        return (
          <form key={s.key} action={action} className="contents">
            <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={s.key} />
            <button className={`${cls} hover:brightness-95`} style={style} aria-pressed={i === idx}>{label}</button>
          </form>
        );
      })}
    </div>
  );
}
