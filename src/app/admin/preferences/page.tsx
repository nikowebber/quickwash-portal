import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PREF_SECTIONS } from "./sections";

export default function PreferencesPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-3 px-1 text-2xl font-bold text-ink">Preferences</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PREF_SECTIONS.map((s) => (
          <Link key={s.key} href={`/admin/preferences/${s.key}`} className="card p-4 transition hover:shadow-md">
            <div className="flex items-center gap-3 text-xl font-bold text-ink"><Icon name={s.icon} className="h-6 w-6 text-brand" /> {s.title}</div>
            <p className="mt-2 text-sm text-slate-600">{s.desc}</p>
          </Link>
        ))}
        <Link href="/admin/integrations" className="card p-4 transition hover:shadow-md">
          <div className="flex items-center gap-3 text-xl font-bold text-ink"><Icon name="card" className="h-6 w-6 text-brand" /> Integrations</div>
          <p className="mt-2 text-sm text-slate-600">Connect Square to take payments.</p>
        </Link>
      </div>
    </div>
  );
}
