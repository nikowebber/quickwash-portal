import { format } from "date-fns";

export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 });

export const toCents = (v: FormDataEntryValue | null) => Math.round(parseFloat(String(v ?? "0").replace(/[$,]/g, "")) * 100) || 0;

// All scheduling is in the business's local time zone.
export const TZ = "America/New_York";

export const fmtDate = (d: Date | null | undefined, f = "EEE, MMM d") => (d ? format(toLocal(d), f) : "Unscheduled");
export const fmtTime = (d: Date | null | undefined) => (d ? format(toLocal(d), "h:mm a") : "");

/** Shift a UTC instant so date-fns (which formats in the server's zone) prints New York wall time. */
export function toLocal(d: Date) {
  return new Date(d.toLocaleString("en-US", { timeZone: TZ }));
}

/** Build a UTC Date from a New York wall-clock date ("2026-12-01") and minutes after midnight. */
export function fromLocal(date: string, minutes: number) {
  const [y, m, d] = date.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60));
  // offset between NY wall time and UTC at that instant
  const ny = new Date(guess.toLocaleString("en-US", { timeZone: TZ }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() + (utc.getTime() - ny.getTime()));
}

/** "2026-12-01" for the given instant in New York. */
export function localDay(d: Date = new Date()) {
  return d.toLocaleDateString("en-CA", { timeZone: TZ });
}

export const STATUS_LABEL = {
  QUOTE: "Quote",
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELED: "Canceled",
} as const;

export const STATUS_STYLE = {
  QUOTE: "bg-slate-200 text-slate-700",
  SCHEDULED: "bg-sky-100 text-sky-800",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  COMPLETED: "bg-emerald-100 text-emerald-800",
  CANCELED: "bg-rose-100 text-rose-700",
} as const;
