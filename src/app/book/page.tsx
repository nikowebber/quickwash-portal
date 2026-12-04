import { getSettings } from "@/lib/settings";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { localDay } from "@/lib/format";
import { BookingFlow } from "./BookingFlow";
import { Badge, Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Book a detail" };

export default async function BookPage() {
  const [services, st] = await Promise.all([
    db.service.findMany({ where: { active: true, bookable: true }, orderBy: [{ category: { sort: "asc" } }, { sort: "asc" }] }),
    getSettings(),
  ]);
  return (
    <div className="min-h-dvh">
      <header className="relative overflow-hidden bg-navy pb-16 pt-8 text-white">
        <svg className="absolute bottom-0 left-0 w-full text-canvas" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden><path fill="currentColor" d="M0,40 C240,80 480,0 720,30 C960,60 1200,10 1440,40 L1440,80 L0,80 Z" /></svg>
        <div className="relative mx-auto max-w-3xl px-4">
          <a href="https://quickwashct.com" className="inline-flex items-center gap-3"><Badge className="h-12 w-12" /><Logo light className="h-7" /></a>
          <h1 className="mt-6 text-3xl font-extrabold sm:text-4xl">Your Driveway, <span className="text-gold">Our Service.</span></h1>
          <p className="mt-2 text-white/75">Mobile detailing in Greenwich, Stamford and Fairfield County. Book in under a minute.</p>
        </div>
      </header>
      <main className="relative z-10 mx-auto -mt-8 max-w-3xl px-4 pb-16">
        <BookingFlow
          services={services.map((s) => ({ id: s.id, name: s.name, description: s.description, priceStandard: s.priceStandard, priceLarge: s.priceLarge, isPackage: s.isPackage, durationMins: s.durationMins }))}
          today={localDay()}
          daysOut={st.bookingDaysOut}
          openDays={st.openDays.split(",").map(Number)}
          phone={st.phone}
          business={st.businessName}
        />
        <p className="mt-6 flex justify-center gap-4 text-xs text-slate-400"><a href="/privacy" className="underline">Privacy Policy</a><a href="/terms" className="underline">Terms &amp; Conditions</a></p>
      </main>
    </div>
  );
}
