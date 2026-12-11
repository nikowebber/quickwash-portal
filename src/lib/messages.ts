import { fmtDate, fmtTime } from "./format";
import { firstName } from "./links";

type Ctx = { businessName: string; customerName: string; scheduledAt?: Date | null; total?: string; link?: string; review?: string; confirm?: string };

export const DEFAULT_TEMPLATES = {
  onMyWay: "Hi {first}, this is {business}! We're on our way to you now. See you soon!",
  reminder: "Hi {first}, reminder from {business}: your detail is scheduled for {date} at {time}. Please confirm your appointment here: {confirm}",
  invoice: "Hi {first}, thanks for choosing {business}! Your total is {total}. You can view and pay here: {link}",
  msgScheduled: "Hi {first}, {business} has scheduled your appointment for {date} at {time}. Please confirm here: {confirm}",
  msgCompleted: "Hi {first}, your vehicle is all done! Thanks for choosing {business}.",
  msgReview: "Hi {first}, thanks again for choosing {business}! Would you mind leaving us a quick review? {review}",
  msgCanceled: "Hi {first}, your appointment with {business} on {date} has been canceled. Reply here to reschedule.",
  msgReady: "Hi {first}, your vehicle is ready for pickup!",
  msgRequested: "Hi {first}, thanks for your booking request with {business} for {date} at {time}. We'll text you once it's approved.",
  msgDeclined: "Hi {first}, sorry, {business} can't make {date} at {time}. Reply here and we'll find another time.",
};
export type TemplateKey = keyof typeof DEFAULT_TEMPLATES;

export const PLACEHOLDERS = "{first}, {name}, {business}, {date}, {time}, {total}, {link}, {review}, {confirm}";

export function fill(template: string, c: Ctx) {
  return template
    .replaceAll("{first}", firstName(c.customerName))
    .replaceAll("{name}", c.customerName)
    .replaceAll("{business}", c.businessName)
    .replaceAll("{date}", fmtDate(c.scheduledAt ?? null))
    .replaceAll("{time}", fmtTime(c.scheduledAt ?? null))
    .replaceAll("{total}", c.total ?? "")
    .replaceAll("{link}", c.link ?? "")
    .replaceAll("{review}", c.review ?? "")
    .replaceAll("{confirm}", c.confirm ?? "");
}

type TemplateSettings = Partial<Record<TemplateKey, string | null>>;

/** The owner's saved text templates, falling back to the defaults for any left blank. */
export function templates(s: TemplateSettings) {
  const out = {} as Record<TemplateKey, string>;
  for (const k of Object.keys(DEFAULT_TEMPLATES) as TemplateKey[]) out[k] = s[k]?.trim() || DEFAULT_TEMPLATES[k];
  return out;
}
