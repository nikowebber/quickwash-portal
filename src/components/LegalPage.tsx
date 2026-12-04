import { Badge, Logo } from "@/components/Logo";

/** Shared shell for the public Privacy Policy, Terms & Conditions and SMS terms pages. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-white">
      <main className="mx-auto max-w-2xl px-5 py-10 text-[15px] leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:font-semibold [&_h2]:text-slate-900 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        <a href="/book" className="inline-flex items-center gap-3"><Badge className="h-10 w-10" /><Logo className="h-6" /></a>
        <h1 className="mt-8 text-2xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500">Last updated {updated}</p>
        {children}
        <p className="mt-10 flex flex-wrap gap-4 text-xs text-slate-400">
          <a href="/privacy" className="underline">Privacy Policy</a>
          <a href="/terms" className="underline">Terms &amp; Conditions</a>
          <a href="/book" className="underline">Book a detail</a>
        </p>
      </main>
    </div>
  );
}
