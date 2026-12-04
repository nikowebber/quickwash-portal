import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { LegalPage } from "@/components/LegalPage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacy Policy" };

export default async function Privacy() {
  const st = await getSettings();
  const b = st.businessName || "Quickwash";
  const contact = <>{st.phone}{st.email ? <> or <a href={`mailto:${st.email}`} className="underline">{st.email}</a></> : null}</>;
  return (
    <LegalPage title="Privacy Policy" updated="December 4, 2026">
      <p>This Privacy Policy explains how {b} (&quot;{b}&quot;, &quot;we&quot;, &quot;us&quot;), a mobile car detailing business, collects and uses your information when you book with us, use our booking page or receive text messages from us.</p>

      <h2>Information we collect</h2>
      <ul>
        <li>Contact details: your name, mobile phone number, email address and service address.</li>
        <li>Vehicle details: year, make, model, color and size.</li>
        <li>Appointment details: services booked, dates and times, notes you give us, and photos of your vehicle taken before and after service.</li>
        <li>Payment records: amounts paid and the last four digits and brand of your card. Card numbers are handled by our payment processor (Square); we don&apos;t store them.</li>
        <li>Text messages you send to us and records of the texts we send you.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To schedule, confirm and perform your detailing appointments.</li>
        <li>To send appointment texts: confirmations, reminders, &quot;on our way&quot; notices, job-complete notices, invoices or payment links and review requests.</li>
        <li>To answer your questions and keep a record of your service history.</li>
        <li>To take payment and send receipts.</li>
      </ul>

      <h2>Text messaging (SMS)</h2>
      <p>When you give us your mobile number to book, you agree to receive appointment text messages from {b}. Message frequency varies. Message and data rates may apply. Reply STOP to opt out at any time, or HELP for help.</p>
      <p><b>We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes.</b> Text messaging originator opt-in data and consent will not be shared with any third parties, except the service providers that deliver our messages on our behalf (such as our SMS provider), who may use it only to send our texts.</p>

      <h2>Sharing</h2>
      <p>We share information only with service providers that help us run the business (for example our booking software host, payment processor and SMS provider), only as needed to provide our services, or when required by law. We do not sell your personal information.</p>

      <h2>How long we keep it and how we protect it</h2>
      <p>We keep your information for as long as you&apos;re a customer and as needed for our records, and we protect it with reasonable security measures.</p>

      <h2>Your choices</h2>
      <p>You can reply STOP to any text to stop receiving texts. To see, correct or delete your information, contact {b} at {contact}.</p>

      <h2>Contact</h2>
      <p>{b} · {contact}{st.website ? <> · {st.website}</> : null}</p>
    </LegalPage>
  );
}
