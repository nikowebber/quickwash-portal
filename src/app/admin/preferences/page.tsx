import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PREF_SECTIONS } from "./sections";

export default function PreferencesPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="page-title px-1 pt-1">Preferences</h1>
      <div className="card divide-y divide-slate-100 overflow-hidden">
        {[...PREF_SECTIONS, { key: "", icon: "card", title: "Integrations", desc: "Connect Square to take card payments." }].map((s) => (
          <Link key={s.key || "integrations"} href={s.key ? `/admin/preferences/${s.key}` : "/admin/integrations"} className="flex items-center gap-4 px-4 py-3.5 transition hover:bg-slate-50">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand"><Icon name={s.icon} className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">{s.title}</span>
              <span className="block text-[13px] leading-snug text-muted">{s.desc}</span>
            </span>
            <Icon name="chevron" className="h-4 w-4 shrink-0 text-slate-300" />
          </Link>
        ))}
      </div>
    </div>
  );
}
