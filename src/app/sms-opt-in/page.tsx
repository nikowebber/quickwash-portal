import type { Metadata } from "next";
import { SMS_CONSENT_TEXT } from "@/lib/consent";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "SMS Opt-In | Quickwash" };

const BRAND = "Quickwash";

/**
 * Plain, no-JavaScript page for carrier / Twilio A2P 10DLC review showing exactly how customers opt in
 * to texts on the booking page (/book is a multi-step form that automated checkers can't get through).
 */
export default function SmsOptIn() {
  return (
    <div className="min-h-dvh bg-white">
      <main className="mx-auto max-w-2xl px-5 py-10 text-[15px] leading-relaxed text-slate-700">
        <h1 className="text-2xl font-bold text-slate-900">{BRAND} SMS Opt-In</h1>
        <p className="mt-2">Customers opt in to {BRAND} appointment text messages on our online booking form at <a href="/book" className="underline">portal.quickwashct.com/book</a>. After choosing a service, day and time, they enter their details. The mobile phone field has this consent notice directly underneath it:</p>

        <blockquote className="mt-4 rounded-lg border-l-4 border-slate-300 bg-slate-50 p-4 text-slate-800">
          {SMS_CONSENT_TEXT(BRAND)} <a href="/terms" className="underline">Terms</a> · <a href="/privacy" className="underline">Privacy</a>
        </blockquote>

        <h2 className="mt-8 font-semibold text-slate-900">The booking form (step 4, &quot;Your details&quot;)</h2>
        <p className="mt-2 text-sm text-slate-500">Copy of the form for reference. Submitting here does nothing; real bookings are made at <a href="/book" className="underline">/book</a>.</p>
        <form className="mt-3 grid max-w-md gap-3 rounded-xl border border-slate-200 p-4" action="/book" method="get">
          <label className="text-sm">Full name *<input name="name" disabled placeholder="Full name" className="input mt-1 w-full" /></label>
          <label className="text-sm">Mobile phone *<input name="phone" type="tel" disabled placeholder="Mobile phone" className="input mt-1 w-full" /></label>
          <p className="-mt-2 text-xs text-slate-500">{SMS_CONSENT_TEXT(BRAND)} <a href="/terms" className="underline">Terms</a> · <a href="/privacy" className="underline">Privacy</a></p>
          <label className="text-sm">Email<input name="email" type="email" disabled placeholder="Email" className="input mt-1 w-full" /></label>
          <label className="text-sm">Service address *<input name="address" disabled placeholder="Street, town" className="input mt-1 w-full" /></label>
          <button type="button" disabled className="btn-primary">Book it</button>
        </form>

        <h2 className="mt-8 font-semibold text-slate-900">Screenshot of the live booking form</h2>
        <img src="/sms-opt-in.png" width={398} height={600} alt="Quickwash booking form: Mobile phone field with the SMS consent notice underneath" className="mt-3 w-full max-w-sm rounded-xl border border-slate-200" />

        <h2 className="mt-8 font-semibold text-slate-900">Phone bookings</h2>
        <p className="mt-2">When a customer books by phone, we read them the same notice and they agree verbally before we save their mobile number.</p>

        <h2 className="mt-8 font-semibold text-slate-900">What happens next</h2>
        <p className="mt-2">After booking, the customer receives a confirmation text, for example: &quot;Hi Alex, Quickwash has scheduled your appointment for Sat, Dec 5 at 10:00 AM.&quot; Further messages are appointment reminders, on-the-way alerts, job-complete notices, invoice or payment links and review requests. Message frequency varies. Message and data rates may apply. Reply STOP to opt out at any time, or HELP for help.</p>
        <p className="mt-2">We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes.</p>

        <p className="mt-10 flex flex-wrap gap-4 text-sm">
          <a href="/privacy" className="underline">Privacy Policy</a>
          <a href="/terms" className="underline">Terms &amp; Conditions</a>
          <a href="/book" className="underline">Booking page</a>
        </p>
      </main>
    </div>
  );
}
