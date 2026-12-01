"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin", "Today"],
  ["/admin/calendar", "Calendar"],
  ["/admin/jobs", "Jobs"],
  ["/admin/customers", "Customers"],
  ["/admin/services", "Services"],
  ["/admin/team", "Team"],
  ["/admin/settings", "Settings"],
] as const;

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="-mb-px flex flex-1 gap-1 overflow-x-auto text-sm font-medium sm:flex-none">
      {LINKS.map(([href, label]) => {
        const active = href === "/admin" ? path === "/admin" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`whitespace-nowrap border-b-2 px-3 py-4 uppercase tracking-wide ${
              active ? "border-gold text-white" : "border-transparent text-white/65 hover:text-white"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
