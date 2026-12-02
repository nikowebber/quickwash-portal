import { fmtDate, fmtTime } from "./format";
import { firstName } from "./links";

type Ctx = { businessName: string; customerName: string; scheduledAt?: Date | null; total?: string; link?: string };

export const DEFAULT_TEMPLATES = {
  onMyWay: "Hi {first}, this is {business}! We're on our way to you now. See you soon!",
  reminder: "Hi {first}, reminder from {business}: your detail is scheduled for {date} at {time}. Reply here with any questions!",
  invoice: "Hi {first}, thanks for choosing {business}! Your total is {total}. You can view and pay here: {link}",
};

export function fill(template: string, c: Ctx) {
  return template
    .replaceAll("{first}", firstName(c.customerName))
    .replaceAll("{name}", c.customerName)
    .replaceAll("{business}", c.businessName)
    .replaceAll("{date}", fmtDate(c.scheduledAt ?? null))
    .replaceAll("{time}", fmtTime(c.scheduledAt ?? null))
    .replaceAll("{total}", c.total ?? "")
    .replaceAll("{link}", c.link ?? "");
}

type TemplateSettings = { onMyWay?: string | null; reminder?: string | null; invoice?: string | null };

/** The owner's saved text templates, falling back to the defaults for any left blank. */
export function templates(s: TemplateSettings) {
  return {
    onMyWay: s.onMyWay?.trim() || DEFAULT_TEMPLATES.onMyWay,
    reminder: s.reminder?.trim() || DEFAULT_TEMPLATES.reminder,
    invoice: s.invoice?.trim() || DEFAULT_TEMPLATES.invoice,
  };
}
