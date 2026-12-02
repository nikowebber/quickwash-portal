"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Badge, Logo } from "@/components/Logo";

const TABS = [
  { href: "/admin", label: "Today", icon: "today", match: (p: string) => p === "/admin" },
  { href: "/admin/calendar", label: "Calendar", icon: "calendar", match: (p: string) => p.startsWith("/admin/calendar") },
  { href: "/admin/jobs", label: "Jobs", icon: "jobs", match: (p: string, q: string | null) => p.startsWith("/admin/jobs") && q !== "QUOTE" },
  { href: "/admin/jobs?status=QUOTE", label: "Quotes", icon: "quotes", match: (p: string, q: string | null) => p === "/admin/jobs" && q === "QUOTE" },
  { href: "/admin/customers", label: "Customers", icon: "customers", match: (p: string) => p.startsWith("/admin/customers") },
];

const MENU = [
  { href: "/admin/team", label: "Employees", icon: "team" },
  { href: "/admin/services", label: "Products / Services", icon: "services" },
  { href: "/admin/integrations", label: "Integrations", icon: "card" },
  { href: "/admin/settings", label: "Settings", icon: "settings" },
];

const TITLES: [string, string][] = [
  ["/admin/calendar", "Calendar"],
  ["/admin/jobs/new", "New job"],
  ["/admin/jobs/", "Job"],
  ["/admin/jobs", "Jobs"],
  ["/admin/customers/new", "New customer"],
  ["/admin/customers/", "Customer"],
  ["/admin/customers", "Customers"],
  ["/admin/team", "Employees"],
  ["/admin/services", "Products / Services"],
  ["/admin/integrations", "Integrations"],
  ["/admin/settings", "Settings"],
];

export function AdminShell({ name, business, logout, children }: { name: string; business: string; logout: () => Promise<void>; children: React.ReactNode }) {
  const path = usePathname();
  const q = useSearchParams().get("status");
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path, q]);
  const title = path === "/admin" ? "Today" : q === "QUOTE" ? "Quotes" : TITLES.find(([p]) => path.startsWith(p))?.[1] ?? "";
  const inDetail = /^\/admin\/(jobs|customers)\/[^/]+$/.test(path) && !path.endsWith("/new");
  const showFab = !inDetail && !path.startsWith("/admin/jobs/new") && !/\/admin\/(settings|team|services|integrations)/.test(path);

  return (
    <div className="min-h-dvh">
      <header className="pt-safe sticky top-0 z-30 bg-brand text-white shadow-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-1 px-2 sm:px-4">
          {inDetail ? (
            <Link href={path.startsWith("/admin/jobs") ? "/admin/jobs" : "/admin/customers"} className="rounded-full p-2 hover:bg-white/15 md:hidden" aria-label="Back"><Icon name="back" className="h-6 w-6" /></Link>
          ) : (
            <button onClick={() => setOpen(true)} className="rounded-full p-2 hover:bg-white/15 md:hidden" aria-label="Menu"><Icon name="menu" className="h-6 w-6" /></button>
          )}
          <button onClick={() => setOpen(true)} className="hidden rounded-full p-2 hover:bg-white/15 md:block" aria-label="Menu"><Icon name="menu" className="h-6 w-6" /></button>
          <div className="ml-1 text-lg font-semibold md:hidden">{title}</div>
          <nav className="hidden h-full md:flex">
            {TABS.filter((t) => t.label !== "Today").map((t) => {
              const active = t.match(path, q);
              return (
                <Link key={t.href} href={t.href} className={`flex h-full items-center gap-2 border-b-2 px-4 text-sm font-medium uppercase tracking-wide ${active ? "border-white bg-white/10 text-white" : "border-transparent text-white/75 hover:text-white"}`}>
                  <Icon name={t.icon} className="h-5 w-5" /> {t.label}
                </Link>
              );
            })}
          </nav>
          <Link href="/admin" className="ml-auto hidden items-center gap-2 md:flex" aria-label="Today"><Logo light className="h-4" /></Link>
          <Link href="/admin/customers" className="ml-auto rounded-full p-2 hover:bg-white/15 md:ml-2" aria-label="Search customers"><Icon name="search" className="h-5 w-5" /></Link>
        </div>
      </header>

      {/* Drawer */}
      <div className={`fixed inset-0 z-40 bg-black/40 transition-opacity ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={() => setOpen(false)} />
      <aside className={`pt-safe fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl transition-transform ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-4 py-3">
          <Logo className="h-5" />
          <button onClick={() => setOpen(false)} className="rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Close menu"><Icon name="close" /></button>
        </div>
        <div className="mx-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
          <div className="flex items-center gap-3">
            <Badge className="h-10 w-10" />
            <div>
              <div className="text-xs text-slate-400">Business</div>
              <div className="font-semibold text-ink">{business}</div>
            </div>
          </div>
          <div className="mt-2 border-t border-slate-200 pt-2 text-sm"><span className="text-xs text-slate-400">Signed in as</span><br />{name}</div>
        </div>
        <nav className="mt-3 flex-1 overflow-y-auto">
          {[...TABS.slice(0, 1), ...MENU].map((m) => (
            <Link key={m.href} href={m.href} className={`flex items-center gap-4 px-5 py-3 text-[15px] hover:bg-slate-50 ${path === m.href ? "font-semibold text-brand" : "text-ink"}`}>
              <Icon name={m.icon} className="h-5 w-5 text-slate-400" /> {m.label}
            </Link>
          ))}
          <div className="mx-5 my-2 border-t border-slate-100" />
          <Link href="/worker" className="flex items-center gap-4 px-5 py-3 text-[15px] text-ink hover:bg-slate-50"><Icon name="worker" className="h-5 w-5 text-slate-400" /> Worker view</Link>
          <a href="/book" target="_blank" className="flex items-center gap-4 px-5 py-3 text-[15px] text-ink hover:bg-slate-50"><Icon name="globe" className="h-5 w-5 text-slate-400" /> Online booking page</a>
        </nav>
        <form action={logout} className="pb-safe border-t border-slate-100">
          <button className="flex w-full items-center gap-4 px-5 py-4 text-[15px] text-rose-600 hover:bg-rose-50"><Icon name="logout" className="h-5 w-5" /> Log out</button>
        </form>
      </aside>

      <main className="mx-auto max-w-7xl px-3 py-4 pb-36 sm:px-4 md:py-6 md:pb-24">{children}</main>

      {showFab && (
        <Link href="/admin/jobs/new" className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 items-center md:left-auto md:right-8 md:translate-x-0 gap-1.5 rounded-md bg-brand px-5 py-2.5 text-sm font-semibold uppercase tracking-wide text-white shadow-lg hover:bg-brand-700 md:bottom-6">
          <Icon name="plus" className="h-4 w-4" /> Add
        </Link>
      )}

      {/* Phone tab bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white md:hidden">
        {TABS.map((t) => {
          const active = t.match(path, q);
          return (
            <Link key={t.href} href={t.href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? "text-brand" : "text-slate-400"}`}>
              <Icon name={t.icon} className="h-6 w-6" />
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
