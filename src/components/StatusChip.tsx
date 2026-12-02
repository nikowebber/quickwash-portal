import { STATUS_LABEL, STATUS_STYLE } from "@/lib/format";
import type { JobStatus } from "@prisma/client";

export function StatusChip({ status }: { status: JobStatus }) {
  return <span className={`chip ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}
