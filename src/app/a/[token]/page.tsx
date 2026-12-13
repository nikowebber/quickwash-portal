import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDate, fmtTime, money } from "@/lib/format";
import { adjustmentAmount, adjustmentLabel, jobTotals, vehicleLabel } from "@/lib/jobs";
import { mapsHref, smsHref, telHref, firstName } from "@/lib/links";
import { PAGE_DEFAULTS, fillPage } from "@/lib/appointment";
import { Badge, Logo } from "@/components/Logo";
import { Icon } from "@/components/Icon";
import { confirmAppointment } from "./actions";
import { ConfirmSubmit } from "./ConfirmSubmit";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your appointment", robots: { index: false, follow: false } };

/** The customer's appointment outline with a Confirm button. Public: the link's token is the only key. */
export default async function AppointmentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[\w-]{16,64}$/.test(token)) notFound();
  const job = await db.job.findUnique({
    where: { confirmToken: token },
    include: {
      customer: true,
      lineItems: { include: { vehicle: true }, orderBy: { sort: "asc" } },
      payments: true,
      adjustments: true,
      assignments: { include: { user: { select: { name: true } } } },
    },
  });
  if (!job) notFound();
  const [st, session] = await Promise.all([getSettings(), getSession()]);
  // Note the first time the customer opens it (not when the owner or crew peeks).
  if (!session && !job.confirmViewedAt) await db.job.update({ where: { id: job.id }, data: { confirmViewedAt: new Date() } });

  const ctx = { customerName: job.customer.name, businessName: st.businessName, phone: st.phone, scheduledAt: job.scheduledAt };
  const text = (v: string, fallback?: string) => fillPage(v.trim() || fallback || "", ctx);
  const t = jobTotals(job);
  const end = job.scheduledAt && !job.allDay ? new Date(job.scheduledAt.getTime() + job.durationMins * 60000) : null;
  const upcoming = Boolean(job.scheduledAt && job.scheduledAt.getTime() > Date.now() - 12 * 3600 * 1000);
  const canConfirm = st.confirmOn && job.status === "SCHEDULED" && !job.confirmedAt && upcoming;
  const vehicles = [...new Map(job.lineItems.filter((l) => l.vehicle).map((l) => [l.vehicleId, l.vehicle!])).values()];
  const crew = job.assignments.map((a) => firstName(a.user.name));
  const where = job.mobile ? job.address : st.address || job.address;

  const state =
    job.status === "CANCELED" ? { tone: "bg-rose-50 text-rose-700 border-rose-200", icon: "close", title: "This appointment was canceled", body: st.phone ? `Call or text ${st.phone} to book a new time.` : "" }
    : job.status === "REQUESTED" ? { tone: "bg-orange-50 text-orange-800 border-orange-200", icon: "calendar", title: "Request sent", body: "We'll text you once it's approved." }
    : job.status === "COMPLETED" ? { tone: "bg-slate-50 text-ink border-[var(--line-strong)]", icon: "check", title: "All done", body: `Thanks for choosing ${st.businessName}!` }
    : job.confirmedAt ? { tone: "bg-emerald-50 text-emerald-800 border-emerald-200", icon: "check", title: "Confirmed", body: text(st.confirmThanks, PAGE_DEFAULTS.confirmThanks) }
    : !job.scheduledAt ? { tone: "bg-slate-50 text-ink border-[var(--line-strong)]", icon: "calendar", title: "Not scheduled yet", body: "We'll text you once a time is set." }
    : null;

  return (
    <main className="theme-mono min-h-dvh bg-canvas px-4 py-8 font-sans text-ink sm:py-12">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <Badge className="h-9 w-9" />
          <Logo className="h-6" />
        </div>

        <section className="card overflow-hidden">
          <div className="px-5 pb-5 pt-6">
            <h1 className="page-title text-[22px]">{canConfirm ? text(st.confirmTitle, PAGE_DEFAULTS.confirmTitle) : "Your appointment"}</h1>
            {canConfirm && st.confirmIntro.trim() && <p className="mt-1.5 text-[15px] leading-relaxed text-[#52525b]">{text(st.confirmIntro)}</p>}
            {state && (
              <div role="status" className={`mt-4 flex items-start gap-3 rounded-md border px-3.5 py-3 ${state.tone}`}>
                <Icon name={state.icon} className="mt-0.5 h-5 w-5 shrink-0" />
                <div><div className="text-[15px] font-semibold">{state.title}</div>{state.body && <div className="text-sm opacity-90">{state.body}</div>}</div>
              </div>
            )}
          </div>

          <div className="band px-5 py-2">Appointment #{job.number}</div>
          <dl className="divide-y divide-[var(--line)]">
            <Row icon="calendar" label="When">
              {job.scheduledAt ? (
                <>
                  <div>{fmtDate(job.scheduledAt, "EEEE, MMMM d, yyyy")}</div>
                  <div className="text-[#52525b]">{job.allDay ? "Time to be confirmed" : `${fmtTime(job.scheduledAt)}${end ? ` – ${fmtTime(end)}` : ""}`}</div>
                </>
              ) : "Not scheduled yet"}
            </Row>
            {where && (
              <Row icon="pin" label={job.mobile ? "Where (we come to you)" : "Where (drop off at our shop)"}>
                <a href={mapsHref(where)} target="_blank" className="underline decoration-[#d4d4d8] underline-offset-4 hover:decoration-ink">{where}</a>
              </Row>
            )}
            {vehicles.length > 0 && (
              <Row icon="jobs" label={vehicles.length > 1 ? "Vehicles" : "Vehicle"}>
                {vehicles.map((v) => <div key={v.id}>{vehicleLabel(v)}{v.size === "LARGE" ? <span className="text-[#71717a]"> · Large SUV</span> : null}</div>)}
              </Row>
            )}
            {st.confirmShowCrew && crew.length > 0 && <Row icon="team" label="Your detailer">{crew.join(" & ")}</Row>}
            {st.confirmShowNotes && job.customerNotes && <Row icon="doc" label="Your notes"><span className="whitespace-pre-line">{job.customerNotes}</span></Row>}
          </dl>

          <div className="band px-5 py-2">Services</div>
          <ul className="divide-y divide-[var(--line)]">
            {job.lineItems.map((li) => (
              <li key={li.id} className="flex items-start justify-between gap-4 px-5 py-2.5 text-[15px]">
                <span className="font-medium text-[#09090b]">{li.name}{li.qty > 1 && <span className="font-normal text-[#71717a]"> × {li.qty}</span>}</span>
                {st.confirmShowPrices && <span className="tabular-nums text-[#3f3f46]">{money(li.qty * li.unitPrice)}</span>}
              </li>
            ))}
            {!job.lineItems.length && <li className="px-5 py-2.5 text-[15px] text-muted">We&apos;ll go over services with you.</li>}
          </ul>
          {st.confirmShowPrices && job.lineItems.length > 0 && (
            <div className="space-y-1 border-t border-[var(--line-strong)] bg-[#fafafa] px-5 py-3 text-[15px]">
              {(job.adjustments.length > 0 || job.discount > 0 || t.tax > 0) && <Money l="Subtotal" v={money(t.subtotal)} />}
              {job.adjustments.map((a) => { const amt = adjustmentAmount(a, t.subtotal); return <Money key={a.id} l={adjustmentLabel(a)} v={`${amt < 0 ? "−" : "+"}${money(Math.abs(amt))}`} />; })}
              {job.discount > 0 && <Money l="Discount" v={`−${money(job.discount)}`} />}
              {t.tax > 0 && <Money l="Tax" v={money(t.tax)} />}
              <Money l="Estimated total" v={money(t.total)} b />
              {t.paid > 0 && <Money l="Paid" v={`−${money(t.paid)}`} />}
            </div>
          )}

          {canConfirm && (
            <form action={confirmAppointment} className="border-t border-[var(--line-strong)] px-5 py-5">
              <input type="hidden" name="token" value={token} />
              <ConfirmSubmit label={text(st.confirmButton, PAGE_DEFAULTS.confirmButton)} />
            </form>
          )}
        </section>

        <section className="card mt-3 px-5 py-4">
          <div className="text-[15px] font-semibold text-[#09090b]">{st.businessName}</div>
          {st.confirmFooter.trim() && <p className="mt-0.5 text-sm text-[#52525b]">{text(st.confirmFooter)}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {st.phone && <a href={telHref(st.phone)} className="btn btn-ghost"><Icon name="phone" className="h-4 w-4" /> Call</a>}
            {st.phone && <a href={smsHref(st.phone)} className="btn btn-ghost"><Icon name="chat" className="h-4 w-4" /> Text</a>}
            {st.email && <a href={`mailto:${st.email}`} className="btn btn-ghost"><Icon name="send" className="h-4 w-4" /> Email</a>}
            {st.website && <a href={st.website.startsWith("http") ? st.website : `https://${st.website}`} target="_blank" className="btn btn-ghost"><Icon name="globe" className="h-4 w-4" /> Website</a>}
          </div>
          {st.phone && <p className="mt-3 text-sm text-[#71717a]">{st.phone}{st.email ? ` · ${st.email}` : ""}</p>}
        </section>

        <p className="mt-6 flex justify-center gap-4 text-xs text-[#a1a1aa]">
          <a href={st.privacyUrl || "/privacy"} className="underline">Privacy Policy</a>
          <a href={st.termsUrl || "/terms"} className="underline">Terms &amp; Conditions</a>
        </p>
      </div>
    </main>
  );
}

function Row({ icon, label, children }: { icon: "calendar" | "pin" | "jobs" | "team" | "doc"; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 px-5 py-3">
      <Icon name={icon} className="mt-0.5 h-5 w-5 shrink-0 text-[#a1a1aa]" />
      <div className="min-w-0">
        <dt className="kv-label">{label}</dt>
        <dd className="kv-value">{children}</dd>
      </div>
    </div>
  );
}

function Money({ l, v, b }: { l: string; v: string; b?: boolean }) {
  return <div className={`flex justify-between ${b ? "font-semibold text-[#09090b]" : "text-[#52525b]"}`}><span>{l}</span><span className="tabular-nums">{v}</span></div>;
}
