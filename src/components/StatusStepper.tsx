import type { JobStatus } from "@prisma/client";
import { Pipeline } from "./Pipeline";

const STEPS = [
  { key: "QUOTE", label: "Quote", dot: "bg-slate-500" },
  { key: "SCHEDULED", label: "Scheduled", dot: "bg-blue-500" },
  { key: "IN_PROGRESS", label: "In Progress", dot: "bg-amber-400", dark: true },
  { key: "COMPLETED", label: "Completed", dot: "bg-emerald-500" },
];

/** Job status steps. With `action`, tapping a step moves the job to it. */
export function StatusStepper({ status, id, action }: { status: JobStatus; id?: string; action?: (fd: FormData) => Promise<void> }) {
  if (status === "CANCELED")
    return <div className="rounded-xl border border-rose-200 bg-rose-50 py-2 text-center text-sm font-semibold text-rose-700">Canceled</div>;
  return <Pipeline steps={STEPS} current={status} id={id} field="status" action={action} progress />;
}
