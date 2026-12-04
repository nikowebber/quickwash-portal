import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { Badge, Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "SMS Terms & Privacy" };

/** Public page carriers and customers can read: what texts we send, how to stop them, and how the number is used. */
export default async function SmsTerms() {
  const st = await getSettings();
  const b = st.businessName;
  return (
    <div className="min-h-dvh bg-white">
      <main className="mx-auto max-w-2xl px-5 py-10 text-[15px] leading-relaxed text-slate-700">
        <a href="/book" className="inline-flex items-center gap-3"><Badge className="h-10 w-10" /><Logo className="h-6" /></a>
        <h1 className="mt-8 text-2xl font-bold text-slate-900">SMS Terms &amp; Privacy</h1>
        <p className="mt-1 text-sm text-slate-500">{b} appointment text messages</p>

        <h2 className="mt-8 font-semibold text-slate-900">What you&apos;ll get</h2>
        <p className="mt-2">When you agree to texts (by giving your mobile number when you book at our booking page, or by telling us on the phone), {b} will text you about your appointments: booking confirmations, a reminder the day before, &quot;we&apos;re on our way&quot; notices, when your vehicle is done, invoice or payment links and, occasionally, a request to review your service. We may also reply to texts you send us. We don&apos;t send marketing texts.</p>

        <h2 className="mt-6 font-semibold text-slate-900">How often</h2>
        <p className="mt-2">Message frequency varies with your appointments, usually 2 to 5 messages per appointment. Message and data rates may apply.</p>

        <h2 className="mt-6 font-semibold text-slate-900">How to stop or get help</h2>
        <p className="mt-2">Reply <b>STOP</b> at any time to stop receiving texts; we&apos;ll send one message confirming you&apos;re unsubscribed. Reply <b>START</b> to sign up again. Reply <b>HELP</b> for help, or contact us at {st.phone}{st.email ? <> or <a href={`mailto:${st.email}`} className="underline">{st.email}</a></> : null}.</p>
        <p className="mt-2">Texts aren&apos;t required to use our service: you can opt out at any time and we&apos;ll keep in touch by phone or email instead. Carriers are not liable for delayed or undelivered messages.</p>

        <h2 className="mt-6 font-semibold text-slate-900">Privacy</h2>
        <p className="mt-2">We use your mobile number only to text you about your service with {b}. <b>We do not sell, rent or share your mobile number or your text-message opt-in and consent with any third parties or affiliates for marketing or promotional purposes.</b> Text messaging originator opt-in data and consent are not shared with any third parties, except the service providers we use to deliver the messages (such as our SMS provider), who may only use them to send our texts.</p>
        <p className="mt-2">We keep your name, phone number, address, vehicle and service history so we can schedule and complete your appointments, and we protect it with reasonable safeguards. To ask us to update or delete your information, contact us at {st.phone}{st.email ? ` or ${st.email}` : ""}.</p>

        <p className="mt-10 text-xs text-slate-400">{b}{st.website ? ` · ${st.website}` : ""}</p>
      </main>
    </div>
  );
}
