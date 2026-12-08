"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Badge, Logo } from "@/components/Logo";

type Item = { href: string; label: string; icon: string; match?: (p: string, status: string | null) => boolean };

const jobsMatch = (p: string, s: string | null) => p.startsWith("/admin/jobs") && s !== "QUOTE";
const quotesMatch = (p: string, s: string | null) => p === "/admin/jobs" && s === "QUOTE";

/* Sidebar groups (desktop) and the "More" sheet (phones). */
const GROUPS: { title?: string; items: Item[] }[] = [
  {
    items: [
      { href: "/admin", label: "Dashboard", icon: "dashboard", match: (p) => p === "/admin" },
      { href: "/admin/calendar", label: "Calendar", icon: "calendar" },
      { href: "/admin/jobs", label: "Jobs", icon: "jobs", match: jobsMatch },
      { href: "/admin/jobs?status=QUOTE", label: "Quotes", icon: "quotes", match: quotesMatch },
      { href: "/admin/customers", label: "Customers", icon: "customers" },
      { href: "/admin/payments", label: "Payments", icon: "money" },
      { href: "/admin/payouts", label: "Payouts", icon: "percent" },
      { href: "/admin/reports", label: "Reports", icon: "chart" },
    ],
  },
  {
    title: "Business",
    items: [
      { href: "/admin/services", label: "Products & services", icon: "services" },
      { href: "/admin/team", label: "Employees", icon: "team" },
      { href: "/admin/coupons", label: "Coupons", icon: "coupon" },
    ],
  },
  {
    title: "Settings",
    items: [
      { href: "/admin/preferences", label: "Preferences", icon: "sliders" },
      { href: "/admin/integrations", label: "Integrations", icon: "card" },
      { href: "/admin/backups", label: "Backups & Imports", icon: "doc", match: (p) => p.startsWith("/admin/backups") || p.startsWith("/admin/import") },
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.items);
const isActive = (it: Item, p: string, s: string | null) => (it.match ? it.match(p, s) : p.startsWith(it.href));

/* Phone tab bar: the four places used every day, plus More. */
const TABS: Item[] = [
  { href: "/admin/calendar", label: "Calendar", icon: "calendar" },
  { href: "/admin/jobs", label: "Jobs", icon: "jobs", match: (p, s) => p.startsWith("/admin/jobs") },
  { href: "/admin/customers", label: "Customers", icon: "customers" },
];

/* What "+ New" offers, with extra items for the page you're on. */
function newItems(p: string): Item[] {
  const base: Item[] = [{ href: "/admin/jobs/new", label: "Quote or job", icon: "jobs" }, { href: "/admin/customers/new", label: "Customer", icon: "customers" }];
  if (p.startsWith("/admin/services")) return [{ href: "/admin/services/new", label: "Product or service", icon: "services" }, { href: "/admin/services?newcat=1", label: "Service category", icon: "tag" }, ...base];
  if (p.startsWith("/admin/team")) return [{ href: "/admin/team/new", label: "Employee", icon: "user" }, ...base];
  if (p.startsWith("/admin/coupons")) return [{ href: "/admin/coupons?new=1", label: "Coupon", icon: "coupon" }, ...base];
  return base;
}

export function AdminShell({ name, business, logout, banner, children }: { name: string; business: string; logout: () => Promise<void>; banner?: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const status = useSearchParams().get("status");
  const router = useRouter();
  const [sheet, setSheet] = useState<"" | "more" | "new">("");
  const [newMenu, setNewMenu] = useState(false);
  useEffect(() => { setSheet(""); setNewMenu(false); }, [path, status]);

  const inDetail = (/^\/admin\/(jobs|customers|services|team)\/[^/]+$/.test(path) && !path.endsWith("/new")) || /^\/admin\/preferences\/.+/.test(path);
  const adds = newItems(path);
  const initial = name.trim().slice(0, 1).toUpperCase() || "?";

  const search = (
    <form onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get("q"); router.push(`/admin/search?q=${encodeURIComponent(String(q ?? ""))}`); }} className="relative w-full max-w-md">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input name="q" placeholder="Search customers, jobs, cars, phone…" className="h-9 w-full rounded-md border border-[#eaeaea] bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-[#8f8f8f] focus:border-[#a1a1a1] focus:ring-2 focus:ring-black/5" />
    </form>
  );

  return (
    <div className="min-h-dvh md:pl-60">
      {/* Desktop sidebar */}
      <aside className="pt-safe fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-[#eaeaea] bg-white text-ink md:flex">
        <Link href="/admin/calendar" className="flex h-14 items-center gap-2 border-b border-[#eaeaea] px-4"><Badge className="h-6 w-6" /><Logo className="h-[13px]" /></Link>
        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
          {GROUPS.map((g, gi) => (
            <div key={gi}>
              {g.title && <div className="px-2.5 pb-1 text-xs font-medium text-[#8f8f8f]">{g.title}</div>}
              {g.items.map((it) => {
                const on = isActive(it, path, status);
                return (
                  <Link key={it.href} href={it.href} className={`relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[14px] transition ${on ? "bg-black/[0.05] font-medium text-ink" : "text-[#6f6f6f] hover:bg-black/[0.04] hover:text-ink"}`}>
                    
                    <Icon name={it.icon} className={`h-4 w-4 ${on ? "text-ink" : ""}`} /> {it.label}
                  </Link>
                );
              })}
            </div>
          ))}
          <div className="space-y-0.5 border-t border-[#eaeaea] pt-3">
            <Link href="/worker" className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[14px] text-[#6f6f6f] hover:bg-black/[0.04] hover:text-ink"><Icon name="worker" className="h-4 w-4" /> Crew app</Link>
            <a href="/book" target="_blank" className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[14px] text-[#6f6f6f] hover:bg-black/[0.04] hover:text-ink"><Icon name="globe" className="h-4 w-4" /> Booking page</a>
          </div>
        </nav>
        <div className="pb-safe border-t border-[#eaeaea] p-2">
          <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold to-sky text-xs font-semibold text-navy">{initial}</div>
            <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-semibold">{name}</div><div className="truncate text-xs text-muted">{business}</div></div>
            <form action={logout}><button className="rounded-md p-2 text-muted hover:bg-black/[0.05] hover:text-ink" aria-label="Log out" title="Log out"><Icon name="logout" className="h-[18px] w-[18px]" /></button></form>
          </div>
        </div>
      </aside>

      {/* Desktop top bar: search and + New */}
      <header className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-[#eaeaea] bg-white/80 px-6 backdrop-blur md:flex">
        {search}
        <div className="relative ml-auto">
          <button onClick={() => setNewMenu((v) => !v)} className="btn-primary"><Icon name="plus" className="h-4 w-4" /> New</button>
          {newMenu && <Dropdown close={() => setNewMenu(false)} items={adds} />}
        </div>
      </header>

      {/* Phone top bar (detail pages have their own header) */}
      {!inDetail && (
        <header className="pt-safe sticky top-0 z-30 border-b border-[#eaeaea] bg-white/90 backdrop-blur md:hidden">
          <div className="flex h-14 items-center gap-2 px-4">
            <Link href="/admin/calendar" className="flex items-center gap-2"><Badge className="h-8 w-8" /><Logo className="h-4" /></Link>
            <Link href="/admin/search" className="ml-auto rounded-full p-2 text-ink hover:bg-slate-100" aria-label="Search"><Icon name="search" className="h-[22px] w-[22px]" /></Link>
          </div>
        </header>
      )}

      <main className={`mx-auto max-w-6xl px-3 pb-28 sm:px-4 md:px-6 md:pb-12 ${inDetail ? "pt-0 md:pt-0" : "pt-3 md:pt-6"}`}>{!inDetail && banner}{children}</main>

      {/* Phone tab bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[#eaeaea] bg-white/95 backdrop-blur md:hidden">
        <div className="grid h-16 grid-cols-5 items-center">
          {TABS.slice(0, 2).map((t) => <Tab key={t.href} it={t} on={isActive(t, path, status)} />)}
          <div className="flex justify-center">
            <button onClick={() => setSheet("new")} className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white shadow-md active:scale-95" aria-label="New"><Icon name="plus" className="h-6 w-6" /></button>
          </div>
          <Tab it={TABS[2]} on={isActive(TABS[2], path, status)} />
          <button onClick={() => setSheet("more")} className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${!TABS.some((t) => isActive(t, path, status)) ? "text-ink" : "text-[#8f8f8f]"}`}>
            <Icon name="grid" className="h-[22px] w-[22px]" /> More
          </button>
        </div>
      </nav>

      {/* Phone sheets */}
      <div className={`fixed inset-0 z-40 bg-slate-900/40 transition-opacity md:hidden ${sheet ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={() => setSheet("")} />
      <div className={`pb-safe fixed inset-x-0 bottom-0 z-50 rounded-t-2xl bg-white shadow-2xl transition-transform duration-200 md:hidden ${sheet ? "translate-y-0" : "translate-y-full"}`}>
        <div className="mx-auto mb-1 mt-2.5 h-1 w-10 rounded-full bg-slate-200" />
        {sheet === "new" && (
          <div className="px-4 pb-4 pt-2">
            <div className="px-1 pb-2 text-sm font-semibold text-muted">Create new</div>
            {adds.map((it) => (
              <Link key={it.href} href={it.href} className="flex items-center gap-3 rounded-xl px-2 py-3 text-[16px] font-medium text-ink active:bg-slate-50">
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#eaeaea] text-ink"><Icon name={it.icon} className="h-5 w-5" /></span>{it.label}
              </Link>
            ))}
          </div>
        )}
        {sheet === "more" && (
          <div className="max-h-[75dvh] overflow-y-auto px-4 pb-4 pt-2">
            <div className="grid grid-cols-3 gap-2">
              {[...ALL.filter((it) => !TABS.some((t) => t.href === it.href)), { href: "/worker", label: "Crew app", icon: "worker" }].map((it) => {
                const on = isActive(it, path, status);
                return (
                  <Link key={it.href} href={it.href} className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 text-center text-[13px] font-medium ${on ? "bg-black/[0.06] text-ink" : "border border-[#eaeaea] bg-white text-ink active:bg-slate-50"}`}>
                    <Icon name={it.icon} className="h-6 w-6" />{it.label}
                  </Link>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold to-sky text-sm font-semibold text-navy">{initial}</div>
              <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-semibold">{name}</div><div className="truncate text-xs text-muted">{business}</div></div>
              <a href="/book" target="_blank" className="btn-text px-2 py-1">Booking page</a>
              <form action={logout}><button className="btn-text px-2 py-1 text-rose-600">Log out</button></form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Tab({ it, on }: { it: Item; on: boolean }) {
  return (
    <Link href={it.href} className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${on ? "text-ink" : "text-[#8f8f8f]"}`}>
      <Icon name={it.icon} className="h-[22px] w-[22px]" /> {it.label}
    </Link>
  );
}

function Dropdown({ items, close }: { items: Item[]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.parentElement?.contains(e.target as Node)) close(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [close]);
  return (
    <div ref={ref} className="absolute right-0 top-12 z-50 w-60 overflow-hidden rounded-lg border border-[#eaeaea] bg-white p-1 shadow-lg">
      {items.map((it) => (
        <Link key={it.href} href={it.href} className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-ink hover:bg-black/[0.04]">
          <Icon name={it.icon} className="h-[18px] w-[18px] text-muted" /> {it.label}
        </Link>
      ))}
    </div>
  );
}
