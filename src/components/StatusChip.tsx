import { STATUS_DOT, STATUS_LABEL, STATUS_STYLE } from "@/lib/format";
import type { JobStatus } from "@prisma/client";

export function StatusChip({ status }: { status: JobStatus }) {
  return <span className={`chip ${STATUS_STYLE[status]}`}><span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />{STATUS_LABEL[status]}</span>;
}
