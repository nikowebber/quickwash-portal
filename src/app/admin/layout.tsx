import { requireOwner } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { AdminShell } from "./AdminShell";
import { logout } from "../login/actions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [s, settings] = await Promise.all([requireOwner(), getSettings()]);
  // Branding > Primary Color recolors the header and buttons.
  const brand = /^#[0-9a-f]{6}$/i.test(settings.primaryColor) ? settings.primaryColor : "#3a87de";
  return (
    <div style={{ ["--color-brand" as string]: brand, ["--color-brand-700" as string]: `color-mix(in srgb, ${brand} 82%, black)` }}>
      <AdminShell name={s.name} business={settings.businessName} logout={logout}>{children}</AdminShell>
    </div>
  );
}
