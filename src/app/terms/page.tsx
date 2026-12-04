import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { LegalPage } from "@/components/LegalPage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Terms & Conditions" };

export default async function Terms() {
  const st = await getSettings();
  const b = st.businessName || "Quickwash";
  const contact = <>{st.phone}{st.email ? <> or <a href={`mailto:${st.email}`} className="underline">{st.email}</a></> : null}</>;
  return (
    <LegalPage title="Terms & Conditions" updated="December 4, 2026">
      <p>These Terms &amp; Conditions apply when you book or receive mobile detailing services from {b}, use our booking page, or receive text messages from {b}.</p>

      <h2>Bookings and services</h2>
      <p>When you book, you agree to give us accurate contact, address and vehicle details and to make the vehicle available at the scheduled time. Prices are shown when you book; the final price may change if the vehicle&apos;s size or condition differs from what was booked, and we&apos;ll tell you before doing extra work. Payment is due when the service is complete unless we agree otherwise. Please contact us as early as possible to reschedule or cancel.</p>

      <h2>SMS Terms</h2>
      <ul>
        <li><b>Program:</b> {b} appointment text messages. By giving your mobile number when you book (online or by phone), you agree to receive texts from {b} about your appointments: booking confirmations, reminders, &quot;on our way&quot; notices, job-complete notices, invoice or payment links and review requests.</li>
        <li><b>Frequency:</b> Message frequency varies, usually 2 to 5 messages per appointment.</li>
        <li><b>Cost:</b> Message and data rates may apply.</li>
        <li><b>Opt out:</b> Reply STOP to any message to stop receiving texts. You&apos;ll get one confirmation text and no more messages after that. Reply START to sign up again.</li>
        <li><b>Help:</b> Reply HELP for help, or contact {b} at {contact}.</li>
        <li>Carriers are not liable for delayed or undelivered messages.</li>
        <li>Texts aren&apos;t required to use our service. If you opt out, we&apos;ll contact you by phone or email instead.</li>
        <li>Your information is handled according to our <a href="/privacy" className="underline">Privacy Policy</a>. We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes.</li>
      </ul>

      <h2>Liability</h2>
      <p>We take care with every vehicle. Please tell us about existing damage, aftermarket parts or special concerns before we start. Any concerns about the work should be raised within 48 hours of service so we can make it right.</p>

      <h2>Changes</h2>
      <p>We may update these terms from time to time. The latest version is always on this page.</p>

      <h2>Contact</h2>
      <p>{b} · {contact}{st.website ? <> · {st.website}</> : null}</p>
    </LegalPage>
  );
}
