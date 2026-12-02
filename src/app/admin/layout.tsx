import { Suspense } from "react";
import { requireOwner } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { AdminShell } from "./AdminShell";
import { logout } from "../login/actions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [s, settings] = await Promise.all([requireOwner(), getSettings()]);
  return (
    <Suspense>
      <AdminShell name={s.name} business={settings.businessName} logout={logout}>{children}</AdminShell>
    </Suspense>
  );
}
