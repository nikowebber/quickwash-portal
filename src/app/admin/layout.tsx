import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { Badge, Logo } from "@/components/Logo";
import { AdminNav } from "./AdminNav";
import { logout } from "../login/actions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireOwner();
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 bg-navy text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4">
          <Link href="/admin" className="flex items-center gap-2 py-3"><Badge className="h-8 w-8" /><Logo light className="h-5" /></Link>
          <AdminNav />
          <div className="ml-auto hidden items-center gap-3 text-sm sm:flex">
            <Link href="/worker" className="text-white/70 hover:text-white">Worker view</Link>
            <span className="text-white/40">|</span>
            <span className="text-white/80">{s.name}</span>
            <form action={logout}><button className="text-white/70 hover:text-white">Log out</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 pb-24">{children}</main>
    </div>
  );
}
