import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { PREF_SECTIONS } from "@/app/admin/preferences/sections";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "All pages | Quickwash", robots: { index: false, follow: false } };

type Page = { href: string; title: string; note?: string };
type Group = { title: string; desc: string; pages: Page[]; examples?: string[] };

// Every page in the portal. When a page is added under src/app, add it here too: `npm run build` fails if one is missing (scripts/check-pages.mjs).
const PUBLIC: Group = {
  title: "Public",
  desc: "Anyone can open these.",
  pages: [
    { href: "/book", title: "Book a wash", note: "Online booking form for customers (add ?embed=1 for the website version)" },
    { href: "/login", title: "Sign in", note: "Owner and crew login" },
    { href: "/forgot-password", title: "Forgot password", note: "Emails a link to choose a new password" },
    { href: "/privacy", title: "Privacy Policy" },
    { href: "/terms", title: "Terms & Conditions" },
    { href: "/sms-terms", title: "SMS Terms" },
    { href: "/sms-opt-in", title: "SMS Opt-In", note: "How customers agree to texts (for carrier review)" },
  ],
  examples: [
    "Invoice links: /i/… (each customer gets their own link)",
    "Appointment pages: /a/… (sent in the Job Scheduled and Job Reminder texts; customers confirm here)",
    "Employee invite links: /invite/… (new employees create their password here)",
    "Password reset links: /reset/…",
    "Calendar feed links: /api/calendar/… (each person's private Google Calendar subscription)",
  ],
};

const ADMIN: Group = {
  title: "Admin",
  desc: "Owner only.",
  pages: [
    { href: "/admin/calendar", title: "Calendar" },
    { href: "/admin", title: "Dashboard" },
    { href: "/admin/jobs", title: "Jobs" },
    { href: "/admin/jobs/new", title: "New job" },
    { href: "/admin/customers", title: "Customers" },
    { href: "/admin/customers/new", title: "New customer" },
    { href: "/admin/services", title: "Services" },
    { href: "/admin/team", title: "Team" },
    { href: "/admin/payments", title: "Payments" },
    { href: "/admin/payouts", title: "Payouts", note: "What each crew member is owed, mark payouts paid" },
    { href: "/admin/reports", title: "Reports", note: "Analytics tabs like Urable: jobs, customers, payments, products/services, employee commissions" },
    { href: "/admin/coupons", title: "Coupons" },
    { href: "/admin/search", title: "Search" },
    { href: "/admin/preferences", title: "Preferences" },
    ...PREF_SECTIONS.map((s) => ({ href: `/admin/preferences/${s.key}`, title: `Preferences: ${s.title}` })),
    { href: "/admin/integrations", title: "Integrations", note: "Square, Google Calendar link, push alerts, texts, email" },
    { href: "/admin/backups", title: "Backups & Imports", note: "Download everything, daily backups" },
    { href: "/admin/import", title: "Import from Urable", note: "Inside Backups & Imports" },
  ],
  examples: ["A job: /admin/jobs/…", "A job's inspection: /admin/jobs/…/inspections/…", "A customer: /admin/customers/…", "A service: /admin/services/…", "A team member: /admin/team/…", "One person's payouts: /admin/payouts/…"],
};

const CREW: Group = {
  title: "Crew",
  desc: "Crew members and the owner.",
  pages: [
    { href: "/worker", title: "Crew home", note: "Today's jobs for the signed-in crew member, plus their Google Calendar link" },
    { href: "/worker/earnings", title: "My earnings", note: "What the signed-in crew member has earned and is owed" },
  ],
  examples: ["A crew job: /worker/jobs/…", "A crew job's inspection: /worker/jobs/…/inspections/…"],
};

export default async function AllPages() {
  const s = await getSession();
  const groups = [PUBLIC, ...(s?.role === "OWNER" ? [ADMIN] : []), ...(s ? [CREW] : [])];

  return (
    <div className="theme-mono min-h-dvh bg-white">
      <main className="mx-auto max-w-2xl px-5 py-10 text-[15px] text-slate-700">
        <h1 className="text-2xl font-bold text-slate-900">All pages</h1>
        <p className="mt-1 text-sm text-slate-500">
          {s ? `Signed in as ${s.name}.` : <>Sign in to see the admin and crew pages. <Link href="/login" className="underline">Sign in</Link></>}
        </p>

        {groups.map((g) => (
          <section key={g.title} className="mt-8">
            <h2 className="font-semibold text-slate-900">{g.title}</h2>
            <p className="text-sm text-slate-500">{g.desc}</p>
            <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
              {g.pages.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} className="block px-4 py-3 transition hover:bg-slate-50">
                    <span className="block font-medium text-slate-900">{p.title}</span>
                    {p.note && <span className="block text-[13px] text-slate-500">{p.note}</span>}
                    <span className="block break-all font-mono text-[12px] text-slate-400">{p.href}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {g.examples && (
              <p className="mt-2 text-[13px] text-slate-500">Pages for one item open from the lists above: {g.examples.join(" · ")}</p>
            )}
          </section>
        ))}
      </main>
    </div>
  );
}
