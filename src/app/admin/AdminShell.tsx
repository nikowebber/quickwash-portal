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

export function AdminShell({ name, business, logout, children }: { name: string; business: string; logout: () => Promise<void>; children: React.ReactNode }) {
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
      <input name="q" placeholder="Search customers, jobs, cars, phone…" className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20" />
    </form>
  );

  return (
    <div className="min-h-dvh md:pl-64">
      {/* Desktop sidebar */}
      <aside className="pt-safe fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-navy text-white md:flex">
        <Link href="/admin/calendar" className="flex items-center gap-2.5 px-5 pb-5 pt-6"><Logo light className="h-[18px]" /></Link>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {GROUPS.map((g, gi) => (
            <div key={gi}>
              {g.title && <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/40">{g.title}</div>}
              {g.items.map((it) => {
                const on = isActive(it, path, status);
                return (
                  <Link key={it.href} href={it.href} className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] transition ${on ? "bg-white/10 font-semibold text-white" : "text-white/70 hover:bg-white/5 hover:text-white"}`}>
                    {on && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-gold" />}
                    <Icon name={it.icon} className={`h-[18px] w-[18px] ${on ? "text-gold" : ""}`} /> {it.label}
                  </Link>
                );
              })}
            </div>
          ))}
          <div className="space-y-0.5 border-t border-white/10 pt-4">
            <Link href="/worker" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] text-white/70 hover:bg-white/5 hover:text-white"><Icon name="worker" className="h-[18px] w-[18px]" /> Crew app</Link>
            <a href="/book" target="_blank" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] text-white/70 hover:bg-white/5 hover:text-white"><Icon name="globe" className="h-[18px] w-[18px]" /> Booking page</a>
          </div>
        </nav>
        <div className="pb-safe border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold font-bold text-navy">{initial}</div>
            <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-semibold">{name}</div><div className="truncate text-xs text-white/50">{business}</div></div>
            <form action={logout}><button className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Log out" title="Log out"><Icon name="logout" className="h-[18px] w-[18px]" /></button></form>
          </div>
        </div>
      </aside>

      {/* Desktop top bar: search and + New */}
      <header className="sticky top-0 z-30 hidden h-16 items-center gap-3 border-b border-slate-200/80 bg-white/90 px-6 backdrop-blur md:flex">
        {search}
        <div className="relative ml-auto">
          <button onClick={() => setNewMenu((v) => !v)} className="btn-primary h-10"><Icon name="plus" className="h-4 w-4" /> New</button>
          {newMenu && <Dropdown close={() => setNewMenu(false)} items={adds} />}
        </div>
      </header>

      {/* Phone top bar (detail pages have their own header) */}
      {!inDetail && (
        <header className="pt-safe sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur md:hidden">
          <div className="flex h-14 items-center gap-2 px-4">
            <Link href="/admin/calendar" className="flex items-center gap-2"><Badge className="h-8 w-8" /><Logo className="h-4" /></Link>
            <Link href="/admin/search" className="ml-auto rounded-full p-2 text-ink hover:bg-slate-100" aria-label="Search"><Icon name="search" className="h-[22px] w-[22px]" /></Link>
          </div>
        </header>
      )}

      <main className={`mx-auto max-w-6xl px-3 pb-28 sm:px-4 md:px-6 md:pb-12 ${inDetail ? "pt-0 md:pt-0" : "pt-3 md:pt-6"}`}>{children}</main>

      {/* Phone tab bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div className="grid h-16 grid-cols-5 items-center">
          {TABS.slice(0, 2).map((t) => <Tab key={t.href} it={t} on={isActive(t, path, status)} />)}
          <div className="flex justify-center">
            <button onClick={() => setSheet("new")} className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 active:scale-95" aria-label="New"><Icon name="plus" className="h-6 w-6" /></button>
          </div>
          <Tab it={TABS[2]} on={isActive(TABS[2], path, status)} />
          <button onClick={() => setSheet("more")} className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${!TABS.some((t) => isActive(t, path, status)) ? "text-brand" : "text-muted"}`}>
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
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 text-brand"><Icon name={it.icon} className="h-5 w-5" /></span>{it.label}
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
                  <Link key={it.href} href={it.href} className={`flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 text-center text-[13px] font-medium ${on ? "bg-brand/10 text-brand" : "bg-slate-50 text-ink active:bg-slate-100"}`}>
                    <Icon name={it.icon} className="h-6 w-6" />{it.label}
                  </Link>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy font-bold text-gold">{initial}</div>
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
    <Link href={it.href} className={`flex flex-col items-center gap-0.5 text-[11px] font-medium ${on ? "text-brand" : "text-muted"}`}>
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
    <div ref={ref} className="absolute right-0 top-12 z-50 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
      {items.map((it) => (
        <Link key={it.href} href={it.href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-slate-50">
          <Icon name={it.icon} className="h-[18px] w-[18px] text-muted" /> {it.label}
        </Link>
      ))}
    </div>
  );
}
