"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Badge, Logo } from "@/components/Logo";

/* Top-level sections, like Urable's header tabs (and its "JOBS ▾" switcher on phones). */
const SECTIONS = [
  { href: "/admin/calendar", label: "Calendar", icon: "calendar", match: (p: string) => p.startsWith("/admin/calendar") },
  { href: "/admin/jobs", label: "Jobs", icon: "jobs", match: (p: string, q: string | null) => p.startsWith("/admin/jobs") && q !== "QUOTE" },
  { href: "/admin/jobs?status=QUOTE", label: "Quotes", icon: "quotes", match: (p: string, q: string | null) => p === "/admin/jobs" && q === "QUOTE" },
  { href: "/admin/customers", label: "Customers", icon: "customers", match: (p: string) => p.startsWith("/admin/customers") },
  { href: "/admin/payments", label: "Payments", icon: "money", match: (p: string) => p.startsWith("/admin/payments"), phoneOnly: true },
];

/* The side menu, in Urable's order. */
const MENU = [
  { href: "/admin", label: "Dashboard", icon: "dashboard" },
  { href: "/admin/team", label: "Employees", icon: "team" },
  { href: "/admin/services", label: "Products/Services", icon: "services" },
  { href: "/admin/payments", label: "Payments", icon: "money" },
  { href: "/admin/coupons", label: "Coupons", icon: "coupon" },
  { href: "/admin/integrations", label: "Integrations", icon: "card" },
  { href: "/admin/preferences", label: "Preferences", icon: "sliders" },
];

const ADD: { when: (p: string) => boolean; items: { href: string; label: string; icon: string }[] }[] = [
  { when: (p) => p.startsWith("/admin/services"), items: [{ href: "/admin/services/new", label: "Product/Service", icon: "services" }, { href: "/admin/services?newcat=1", label: "Category", icon: "tag" }] },
  { when: (p) => p.startsWith("/admin/team"), items: [{ href: "/admin/team/new", label: "Employee", icon: "user" }] },
  { when: (p) => p.startsWith("/admin/coupons"), items: [{ href: "/admin/coupons?new=1", label: "Coupon", icon: "coupon" }] },
  { when: (p) => /^\/admin(\/(calendar|jobs|customers|payments))?$/.test(p), items: [{ href: "/admin/jobs/new", label: "Quote/Job", icon: "jobs" }, { href: "/admin/customers/new", label: "Customer", icon: "customers" }] },
];

export function AdminShell({ name, business, logout, children }: { name: string; business: string; logout: () => Promise<void>; children: React.ReactNode }) {
  const path = usePathname();
  const q = useSearchParams().get("status");
  const [open, setOpen] = useState(false);
  const [switcher, setSwitcher] = useState(false);
  const [sheet, setSheet] = useState(false);
  useEffect(() => { setOpen(false); setSwitcher(false); setSheet(false); }, [path, q]);

  const inDetail = /^\/admin\/(jobs|customers|services|team)\/[^/]+$/.test(path) && !path.endsWith("/new") || /^\/admin\/preferences\/.+/.test(path);
  const current = SECTIONS.find((s) => s.match(path, q));
  const addItems = ADD.find((a) => a.when(path))?.items;
  const menuTitle = MENU.find((m) => m.href !== "/admin" && path.startsWith(m.href))?.label ?? (path.startsWith("/admin/jobs/new") ? "New Quote/Job" : path.startsWith("/admin/customers/new") ? "New Customer" : path === "/admin" ? "Dashboard" : "");

  const drawer = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-3 py-2 md:hidden">
        <button onClick={() => setOpen(false)} className="rounded-full p-2 text-ink hover:bg-slate-100" aria-label="Close menu"><Icon name="close" /></button>
        <Logo className="h-4" />
        <span className="w-9" />
      </div>
      <div className="hidden justify-center py-4 md:flex"><Logo className="h-5" /></div>
      <div className="mx-2 overflow-hidden rounded-lg ring-1 ring-slate-200">
        <Link href="/admin/preferences/branding" className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
          <Badge className="h-10 w-10" />
          <div className="min-w-0 flex-1"><div className="text-xs text-muted">Business</div><div className="truncate font-medium text-ink">{business}</div></div>
          <Icon name="chevron" className="h-4 w-4 text-muted" />
        </Link>
        <div className="flex items-center gap-3 border-t border-slate-200 px-3 py-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 font-bold text-brand">{name.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1"><div className="text-xs text-muted">Employee</div><div className="truncate font-medium text-ink">{name}</div></div>
        </div>
      </div>
      <nav className="mt-2 flex-1 overflow-y-auto">
        {MENU.map((m) => {
          const active = m.href === "/admin" ? path === "/admin" : path.startsWith(m.href);
          return (
            <Link key={m.href} href={m.href} className={`flex items-center gap-4 border-b border-slate-100 px-4 py-3 text-[15px] hover:bg-slate-50 ${active ? "bg-brand/5 font-medium text-brand" : "text-ink"}`}>
              <Icon name={m.icon} className={`h-5 w-5 ${active ? "text-brand" : "text-slate-500"}`} /> {m.label}
            </Link>
          );
        })}
        <Link href="/worker" className="flex items-center gap-4 border-b border-slate-100 px-4 py-3 text-[15px] text-ink hover:bg-slate-50"><Icon name="worker" className="h-5 w-5 text-slate-500" /> Crew app</Link>
        <a href="/book" target="_blank" className="flex items-center gap-4 border-b border-slate-100 px-4 py-3 text-[15px] text-ink hover:bg-slate-50"><Icon name="globe" className="h-5 w-5 text-slate-500" /> Online booking page</a>
      </nav>
      <form action={logout} className="pb-safe border-t border-slate-200">
        <button className="flex w-full items-center gap-4 px-4 py-3.5 text-[15px] text-ink hover:bg-slate-50"><Icon name="logout" className="h-5 w-5 text-slate-500" /> Log out</button>
      </form>
    </div>
  );

  return (
    <div className="min-h-dvh md:pl-60">
      {/* Pinned side menu on bigger screens, like Urable's split pane */}
      <aside className="pt-safe fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-slate-200 bg-white md:block">{drawer}</aside>

      {/* Phone drawer */}
      <div className={`fixed inset-0 z-40 bg-black/40 transition-opacity md:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={() => setOpen(false)} />
      <aside className={`pt-safe fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white shadow-xl transition-transform md:hidden ${open ? "translate-x-0" : "-translate-x-full"}`}>{drawer}</aside>

      <header className={`pt-safe sticky top-0 z-30 bg-brand text-white shadow-[0_2px_4px_rgba(0,0,0,0.15)] ${inDetail ? "hidden md:block" : ""}`}>
        <div className="flex h-14 items-center gap-1 px-2 md:px-3">
          <button onClick={() => setOpen(true)} className="rounded-full p-2 hover:bg-white/15 md:hidden" aria-label="Menu"><Icon name="menu" className="h-6 w-6" /></button>

          {/* Phone: section switcher */}
          <div className="relative md:hidden">
            {current ? (
              <button onClick={() => setSwitcher((v) => !v)} className="flex items-center gap-2 rounded px-2 py-1.5 text-[15px] font-medium uppercase tracking-wide hover:bg-white/10">
                <Icon name={current.icon} className="h-6 w-6" /> {current.label} <Icon name="caret" className="h-4 w-4" />
              </button>
            ) : <div className="px-2 text-lg font-medium">{menuTitle}</div>}
            {switcher && <SwitcherMenu path={path} q={q} close={() => setSwitcher(false)} />}
          </div>

          {/* Desktop: header tabs */}
          <nav className="hidden h-14 md:flex">
            {SECTIONS.filter((s) => !s.phoneOnly).map((s) => {
              const active = s.match(path, q);
              return (
                <Link key={s.href} href={s.href} className={`flex h-full items-center gap-2 border-b-2 px-4 text-sm font-medium uppercase tracking-wide ${active ? "border-white text-white" : "border-transparent text-white/70 hover:text-white"}`}>
                  <Icon name={s.icon} className="h-5 w-5" /> {s.label}
                </Link>
              );
            })}
          </nav>
          <Link href="/admin/customers?focus=1" className="ml-auto rounded-full p-2 hover:bg-white/15" aria-label="Search"><Icon name="search" className="h-6 w-6" /></Link>
          <Link href="/admin" className="rounded-full p-2 hover:bg-white/15" aria-label="Dashboard"><Icon name="bell" className="h-6 w-6" /></Link>
        </div>
      </header>

      <main className={`px-2 pb-28 sm:px-3 md:px-4 ${inDetail ? "pt-0" : "pt-2 md:pt-3"}`}>{children}</main>

      {addItems && (
        <>
          <button onClick={() => setSheet(true)} className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded bg-brand px-5 py-2.5 text-sm font-medium uppercase tracking-wide text-white shadow-[0_3px_6px_rgba(0,0,0,0.25)] hover:bg-brand-700 md:left-[calc(50%+7.5rem)]">
            <Icon name="plus" className="h-4 w-4" /> Add
          </button>
          <div className={`fixed inset-0 z-40 bg-black/30 transition-opacity ${sheet ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={() => setSheet(false)} />
          <div className={`pb-safe fixed inset-x-2 bottom-2 z-50 mx-auto max-w-md overflow-hidden rounded-xl bg-white shadow-2xl transition-transform md:left-60 ${sheet ? "translate-y-0" : "translate-y-[120%]"}`}>
            {addItems.map((it) => (
              <Link key={it.href} href={it.href} className="flex items-center justify-center gap-3 border-b border-slate-100 py-4 text-lg text-ink hover:bg-slate-50">
                <Icon name={it.icon} className="h-6 w-6" /> {it.label}
              </Link>
            ))}
            <button onClick={() => setSheet(false)} className="w-full py-4 text-lg font-medium text-brand hover:bg-slate-50">Cancel</button>
          </div>
        </>
      )}
    </div>
  );
}

function SwitcherMenu({ path, q, close }: { path: string; q: string | null; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [close]);
  return (
    <div ref={ref} className="absolute left-0 top-12 z-50 w-56 overflow-hidden rounded-md bg-white text-ink shadow-xl ring-1 ring-black/5">
      {SECTIONS.map((s) => (
        <Link key={s.href} href={s.href} className={`flex items-center gap-4 border-b border-slate-100 px-4 py-3 text-[15px] last:border-0 hover:bg-slate-50 ${s.match(path, q) ? "font-medium text-brand" : ""}`}>
          <Icon name={s.icon} className="h-5 w-5 text-slate-500" /> {s.label}
        </Link>
      ))}
    </div>
  );
}
